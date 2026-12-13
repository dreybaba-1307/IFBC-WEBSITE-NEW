import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { deletePost, listPosts, savePost } from "@/lib/posts";

const unauthorized = () => NextResponse.json({ error: "Unauthorized" }, { status: 401 });
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function GET() {
  if (!(await isAuthenticated())) return unauthorized();
  try {
    return NextResponse.json({ posts: await listPosts() }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[posts]", error);
    return fail("Could not load posts.", 500);
  }
}

export async function PUT(request: Request) {
  if (!(await isAuthenticated())) return unauthorized();
  try {
    const body = (await request.json().catch(() => null)) ?? {};
    const text = (value: unknown, max: number) =>
      typeof value === "string" ? value.trim().slice(0, max) : "";

    const post = {
      id: text(body.id, 40),
      slug: "",
      title: text(body.title, 200),
      author: text(body.author, 120),
      date: text(body.date, 10),
      cover: text(body.cover, 500),
      excerpt: text(body.excerpt, 500),
      body: text(body.body, 100_000),
      status: body.status === "published" ? ("published" as const) : ("draft" as const),
      publishedAt: "",
    };

    if (!post.title) return fail("Give the post a title first.", 400);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(post.date)) return fail("Choose a date.", 400);
    if (post.status === "published" && !post.body) {
      return fail("Write something before publishing.", 400);
    }

    return NextResponse.json({ post: await savePost(post) });
  } catch (error) {
    console.error("[posts]", error);
    return fail("Could not save the post.", 500);
  }
}

export async function DELETE(request: Request) {
  if (!(await isAuthenticated())) return unauthorized();
  try {
    const { id } = await request.json();
    if (typeof id !== "string" || !id) return fail("Missing post id.", 400);
    await deletePost(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[posts]", error);
    return fail("Could not delete the post.", 500);
  }
}
