/** Blog post types and helpers, safe to import from both server and client. */

export type Post = {
  id: string;
  slug: string;
  title: string;
  author: string;
  /** YYYY-MM-DD */
  date: string;
  cover: string;
  excerpt: string;
  /** Markdown */
  body: string;
  status: "draft" | "published";
  /** Set on first publish. From then on the slug never changes. */
  publishedAt: string;
};

export function slugify(title: string): string {
  return (
    title
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 80)
      .replace(/^-+|-+$/g, "") || "post"
  );
}

/** The written summary, or the opening of the body when none was given. */
export function summary(post: Post, max = 180): string {
  if (post.excerpt.trim()) return post.excerpt.trim();
  const text = post.body
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(#{1,6}|[-*>]|\d+\.)\s+/gm, "")
    .replace(/[*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max).replace(/\s+\S*$/, "")}…`;
}

export function formatDate(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
