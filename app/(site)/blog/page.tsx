import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PageHero } from "@/components/ui";
import { PageCTA } from "@/components/site/PageCTA";
import { formatDate, summary } from "@/lib/blog";
import { publishedPosts } from "@/lib/posts";
import { getContent } from "@/lib/store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Blog",
  description: "News, reflections and stories from Ifako First Baptist Church.",
  alternates: { canonical: "/blog" },
};

export default async function BlogPage() {
  const [content, posts] = await Promise.all([getContent(), publishedPosts()]);

  return (
    <>
      <PageHero
        eyebrow="Blog · From the church family"
        title={
          <>
            Words for
            <br />
            the <span className="italic text-gold-soft">journey.</span>
          </>
        }
        copy="News, reflections and stories from Ifako First Baptist Church."
        image="/images/bible-study.jpg"
      />

      <section className="section bg-ivory">
        <div className="container-x">
          {posts.length === 0 ? (
            <p className="py-10 text-center font-display text-2xl italic text-muted">
              No posts yet. Please check back soon.
            </p>
          ) : (
            <ul className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
              {posts.map((post) => (
                <li key={post.id}>
                  <Link
                    href={`/blog/${post.slug}`}
                    className="group flex h-full flex-col border border-ink/10 bg-paper"
                  >
                    {post.cover ? (
                      <div className="relative aspect-[4/3] overflow-hidden bg-bone">
                        <Image
                          src={post.cover}
                          alt=""
                          fill
                          sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
                          className="object-cover transition-transform duration-[1200ms] group-hover:scale-105"
                        />
                      </div>
                    ) : null}
                    <div className="flex flex-1 flex-col p-6">
                      <p className="font-mono text-[0.56rem] uppercase tracking-[0.18em] text-muted">
                        {formatDate(post.date)}
                        {post.author ? ` · ${post.author}` : ""}
                      </p>
                      <h2 className="mt-3 font-display text-2xl leading-tight group-hover:text-clay">
                        {post.title}
                      </h2>
                      <p className="mt-3 text-[0.9rem] leading-relaxed text-muted">{summary(post)}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <PageCTA content={content} />
    </>
  );
}
