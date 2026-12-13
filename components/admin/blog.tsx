"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2, Trash2 } from "lucide-react";
import { formatDate, type Post } from "@/lib/blog";
import { PostBody } from "@/components/site/PostBody";
import { uploadPhoto } from "./albums";
import { Area, Field } from "./fields";

const button =
  "inline-flex items-center gap-2 rounded-full border border-ivory/15 px-4 py-2 font-mono text-[0.55rem] uppercase tracking-[0.14em] text-ivory/70 transition-colors hover:border-gold hover:text-gold disabled:pointer-events-none disabled:opacity-50";

async function api(method: string, body?: unknown) {
  const res = await fetch("/api/admin/posts", {
    method,
    cache: "no-store",
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const json = await res.json().catch(() => ({}));
  if (res.status === 401) {
    throw new Error("Your session expired. Sign in again in a new tab, then retry.");
  }
  if (!res.ok) throw new Error(json.error || "Something went wrong.");
  return json;
}

function blankPost(): Post {
  const now = new Date();
  const date = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  return {
    id: "",
    slug: "",
    title: "",
    author: "",
    date,
    cover: "",
    excerpt: "",
    body: "",
    status: "draft",
    publishedAt: "",
  };
}

/**
 * Stays mounted while other sections are open (just hidden), so a half-written
 * post is not lost by looking elsewhere in the dashboard.
 */
export function BlogManager({ hidden }: { hidden: boolean }) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [post, setPost] = useState<Post | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<"" | "save" | "upload">("");
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const [preview, setPreview] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);

  const report = (err: unknown) =>
    setNotice({ error: true, text: err instanceof Error ? err.message : "Something went wrong." });

  async function load() {
    setNotice(null);
    try {
      setPosts((await api("GET")).posts);
    } catch (err) {
      report(err);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);

  function open(next: Post | null) {
    setPost(next);
    setDirty(false);
    setPreview(false);
    setNotice(null);
  }

  function change(patch: Partial<Post>) {
    setPost((p) => (p ? { ...p, ...patch } : p));
    setDirty(true);
  }

  async function save(status: Post["status"]) {
    if (!post) return;
    setBusy("save");
    setNotice(null);
    try {
      const { post: saved } = await api("PUT", { ...post, status });
      setPost(saved);
      setDirty(false);
      setPosts((all) =>
        [saved, ...(all ?? []).filter((p) => p.id !== saved.id)].sort((a, b) =>
          b.date.localeCompare(a.date),
        ),
      );
      setNotice({
        error: false,
        text:
          status === "published"
            ? "Published. It is live on the blog."
            : "Draft saved. Visitors cannot see it.",
      });
    } catch (err) {
      report(err);
    } finally {
      setBusy("");
    }
  }

  async function remove(target: Post) {
    if (!window.confirm(`Delete "${target.title}"? This cannot be undone.`)) return;
    setBusy("save");
    try {
      await api("DELETE", { id: target.id });
      setPosts((all) => (all ?? []).filter((p) => p.id !== target.id));
      open(null);
    } catch (err) {
      report(err);
    } finally {
      setBusy("");
    }
  }

  async function upload(file: File, use: (url: string) => void) {
    setBusy("upload");
    setNotice(null);
    try {
      use(await uploadPhoto(file));
    } catch (err) {
      report(err);
    } finally {
      setBusy("");
    }
  }

  /** Wraps the selected text (or a placeholder) in Markdown at the cursor. */
  function insert(before: string, placeholder: string, after = "") {
    const box = bodyRef.current;
    if (!box) return;
    const { selectionStart: start, selectionEnd: end, value } = box;
    const selected = value.slice(start, end) || placeholder;
    change({ body: value.slice(0, start) + before + selected + after + value.slice(end) });
    requestAnimationFrame(() => {
      box.focus();
      box.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  }

  function insertPhoto(file: File) {
    const at = bodyRef.current?.selectionStart;
    void upload(file, (url) => {
      setPost((p) => {
        if (!p) return p;
        const i = at ?? p.body.length;
        return { ...p, body: `${p.body.slice(0, i)}\n\n![](${url})\n\n${p.body.slice(i)}` };
      });
      setDirty(true);
    });
  }

  const picker = (label: string, onFile: (file: File) => void) => (
    <label
      className={`${button} cursor-pointer focus-within:border-gold ${busy ? "pointer-events-none opacity-50" : ""}`}
    >
      {label}
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        disabled={busy !== ""}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onFile(file);
        }}
      />
    </label>
  );

  return (
    <div hidden={hidden} className="space-y-6">
      <div>
        <h2 className="font-display text-4xl text-ivory">Blog</h2>
        <p className="mt-2 text-[0.82rem] text-ivory/40">
          Each post is saved with its own buttons. Drafts stay hidden until you publish them.
        </p>
      </div>

      {notice ? (
        <p
          role="status"
          className={`rounded-lg border px-4 py-3 text-[0.78rem] ${notice.error ? "border-clay/40 text-clay" : "border-gold/40 text-gold-soft"}`}
        >
          {notice.text}
        </p>
      ) : null}

      {!post ? (
        <>
          <div className="flex gap-3">
            <button type="button" className={button} onClick={() => open(blankPost())} disabled={!posts}>
              + New post
            </button>
            {!posts ? (
              <button type="button" className={button} onClick={load}>
                {notice?.error ? "Try loading again" : "Loading posts"}
              </button>
            ) : null}
          </div>
          {posts && posts.length === 0 ? (
            <p className="rounded-lg border border-dashed border-ivory/10 px-4 py-8 text-center text-[0.75rem] text-ivory/30">
              No posts yet.
            </p>
          ) : null}
          <ul className="space-y-2">
            {(posts ?? []).map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => open(item)}
                  className="admin-card flex w-full items-center justify-between gap-4 rounded-xl p-4 text-left hover:border-gold/40"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[0.9rem] text-ivory/85">{item.title}</span>
                    <span className="mt-1 block text-[0.65rem] text-ivory/35">{formatDate(item.date)}</span>
                  </span>
                  <span
                    className={`shrink-0 font-mono text-[0.52rem] uppercase tracking-[0.14em] ${item.status === "published" ? "text-gold-soft" : "text-ivory/35"}`}
                  >
                    {item.status}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="space-y-5">
          <button
            type="button"
            className={button}
            disabled={busy !== ""}
            onClick={() => {
              if (!dirty || window.confirm("Leave without saving your changes?")) open(null);
            }}
          >
            <ArrowLeft className="h-3 w-3" /> All posts
          </button>

          {/* Locked while saving or uploading, so typing is never overwritten. */}
          <fieldset disabled={busy !== ""} className="space-y-5">
            <Field label="Title" value={post.title} onChange={(v) => change({ title: v })} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Author" value={post.author} onChange={(v) => change({ author: v })} />
              <label className="block">
                <span className="admin-label">Date</span>
                <input
                  type="date"
                  className="admin-input [color-scheme:dark]"
                  value={post.date}
                  onChange={(e) => change({ date: e.target.value })}
                />
              </label>
            </div>

            <div>
              <span className="admin-label">Cover photo</span>
              {post.cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={post.cover} alt="" className="mb-3 h-40 rounded-lg object-cover" />
              ) : null}
              <div className="flex gap-3">
                {picker(post.cover ? "Change photo" : "Upload photo", (file) =>
                  void upload(file, (cover) => change({ cover })),
                )}
                {post.cover ? (
                  <button type="button" className={button} onClick={() => change({ cover: "" })}>
                    Remove
                  </button>
                ) : null}
              </div>
            </div>

            <Area
              label="Short summary (optional)"
              value={post.excerpt}
              onChange={(v) => change({ excerpt: v })}
              rows={2}
              hint="Shown in the blog list. Left empty, the first lines of the post are used."
            />

            <div>
              <span className="admin-label">Post</span>
              <div className="mb-2 flex flex-wrap gap-2">
                {preview ? null : (
                  <>
                    <button type="button" className={button} onClick={() => insert("\n## ", "Heading", "\n")}>
                      Heading
                    </button>
                    <button type="button" className={button} onClick={() => insert("**", "bold text", "**")}>
                      Bold
                    </button>
                    <button type="button" className={button} onClick={() => insert("\n- ", "List item")}>
                      List
                    </button>
                    <button
                      type="button"
                      className={button}
                      onClick={() => insert("[", "link text", "](https://)")}
                    >
                      Link
                    </button>
                    {picker("Add photo", insertPhoto)}
                  </>
                )}
                <button type="button" className={`${button} ml-auto`} onClick={() => setPreview((v) => !v)}>
                  {preview ? "Back to writing" : "Preview"}
                </button>
              </div>
              {preview ? (
                <div className="rounded-lg bg-ivory p-6">
                  <PostBody body={post.body || "Nothing written yet."} />
                </div>
              ) : (
                <textarea
                  ref={bodyRef}
                  aria-label="Post text"
                  className="admin-input resize-y leading-relaxed"
                  rows={16}
                  value={post.body}
                  onChange={(e) => change({ body: e.target.value })}
                />
              )}
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center gap-3 border-t border-ivory/10 pt-5">
            <button
              type="button"
              className="btn btn-gold !px-5 !py-2.5 !text-[0.58rem] disabled:opacity-60"
              disabled={busy !== ""}
              onClick={() => save("published")}
            >
              {post.status === "published" ? "Update post" : "Publish"}
            </button>
            <button type="button" className={button} disabled={busy !== ""} onClick={() => save("draft")}>
              {post.status === "published" ? "Unpublish" : "Save draft"}
            </button>
            {busy ? (
              <span className="flex items-center gap-2 text-[0.7rem] text-ivory/40">
                <Loader2 className="h-3 w-3 animate-spin" />
                {busy === "upload" ? "Uploading photo" : "Saving"}
              </span>
            ) : null}
            {post.status === "published" && !dirty ? (
              <a href={`/blog/${post.slug}`} target="_blank" className="text-[0.7rem] text-gold-soft underline">
                View on site
              </a>
            ) : null}
            {post.id ? (
              <button
                type="button"
                className="ml-auto inline-flex items-center gap-1 text-[0.65rem] text-ivory/30 hover:text-clay"
                disabled={busy !== ""}
                onClick={() => remove(post)}
              >
                <Trash2 className="h-3 w-3" /> Delete post
              </button>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
