import "server-only";
import { cache } from "react";
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import { slugify, type Post } from "./blog";
import { databaseEnabled, ensureSchema, getPool } from "./db";

/**
 * Blog storage. Each post is saved on its own (a row in TiDB, or an entry in
 * data/posts.json), so saving site content can never overwrite a post.
 */

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "posts.json");

async function readFilePosts(): Promise<Post[]> {
  try {
    return JSON.parse(await fs.readFile(DATA_FILE, "utf8")) as Post[];
  } catch (error) {
    // Only a missing file means "no posts". Treating a damaged one as empty
    // would let the next save wipe it.
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

async function writeFilePosts(posts: Post[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${DATA_FILE}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(posts, null, 2), "utf8");
  await fs.rename(tmp, DATA_FILE);
}

/** Every post including drafts, newest first. For the admin only. */
export async function listPosts(): Promise<Post[]> {
  let posts: Post[];
  if (databaseEnabled()) {
    await ensureSchema();
    const [rows] = await getPool().query<RowDataPacket[]>(
      `SELECT id, slug, title, author, post_date, cover, excerpt, body, status, published_at
         FROM posts`,
    );
    posts = rows.map((row) => ({
      id: String(row.id),
      slug: String(row.slug),
      title: String(row.title),
      author: String(row.author),
      date: String(row.post_date),
      cover: String(row.cover),
      excerpt: String(row.excerpt),
      body: String(row.body),
      status: row.status === "published" ? "published" : "draft",
      publishedAt: String(row.published_at),
    }));
  } else {
    posts = await readFilePosts();
  }
  return posts.sort(
    (a, b) => b.date.localeCompare(a.date) || b.publishedAt.localeCompare(a.publishedAt),
  );
}

/** What visitors may see. A storage fault shows an empty blog, not an error page. */
export const publishedPosts = cache(async (): Promise<Post[]> => {
  try {
    return (await listPosts()).filter((post) => post.status === "published");
  } catch (error) {
    console.error("[blog] could not read posts:", error);
    return [];
  }
});

export async function savePost(input: Post): Promise<Post> {
  const all = await listPosts();
  const existing = all.find((p) => p.id === input.id);
  const id = existing?.id ?? `${Date.now().toString(36)}${randomBytes(4).toString("hex")}`;
  const publishedAt =
    existing?.publishedAt || (input.status === "published" ? new Date().toISOString() : "");

  let slug = existing?.publishedAt ? existing.slug : slugify(input.title);
  const taken = new Set(all.filter((p) => p.id !== id).map((p) => p.slug));
  for (let n = 2, base = slug; taken.has(slug); n++) slug = `${base}-${n}`;

  const post: Post = { ...input, id, slug, publishedAt };

  if (databaseEnabled()) {
    const values = [
      post.slug,
      post.title,
      post.author,
      post.date,
      post.cover,
      post.excerpt,
      post.body,
      post.status,
      post.publishedAt,
    ];
    await getPool().execute(
      `INSERT INTO posts
         (slug, title, author, post_date, cover, excerpt, body, status, published_at, id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE slug = ?, title = ?, author = ?, post_date = ?, cover = ?,
         excerpt = ?, body = ?, status = ?, published_at = ?`,
      [...values, post.id, ...values],
    );
  } else {
    await writeFilePosts([post, ...all.filter((p) => p.id !== id)]);
  }
  return post;
}

export async function deletePost(id: string): Promise<void> {
  if (databaseEnabled()) {
    await ensureSchema();
    await getPool().execute("DELETE FROM posts WHERE id = ?", [id]);
  } else {
    await writeFilePosts((await readFilePosts()).filter((p) => p.id !== id));
  }
}
