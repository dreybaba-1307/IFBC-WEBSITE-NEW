import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { PageCTA } from "@/components/site/PageCTA";
import { PostBody } from "@/components/site/PostBody";
import { formatDate, summary } from "@/lib/blog";
import { publishedPosts } from "@/lib/posts";
import { getContent } from "@/lib/store";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

async function findPost(params: Params["params"]) {
  const { slug } = await params;
  return (await publishedPosts()).find((post) => post.slug === slug);
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const post = await findPost(params);
  if (!post) return { title: "Post not found" };
  const description = summary(post);
  return {
    title: post.title,
    description,
    alternates: { canonical: `/blog/${post.slug}` },
    openGraph: {
      type: "article",
      title: `${post.title} · Ifako First Baptist Church`,
      description,
      ...(post.cover ? { images: [{ url: post.cover }] } : {}),
    },
  };
}

export default async function PostPage({ params }: Params) {
  const post = await findPost(params);
  if (!post) notFound();
  const content = await getContent();
  const link = `https://www.ifbclagos.org/blog/${post.slug}`;

  return (
    <>
      <section className="relative flex min-h-[60vh] items-end overflow-hidden bg-ink pb-14 pt-40 text-ivory">
        {post.cover ? (
          <Image
            src={post.cover}
            alt=""
            fill
            priority
            sizes="100vw"
            className="img-warm object-cover opacity-55"
          />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/60 to-ink/20" />
        <div className="container-x relative z-10">
          <Link
            href="/blog"
            className="link-line inline-flex font-mono text-[0.6rem] uppercase tracking-[0.2em] text-ivory/70"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> All posts
          </Link>
          <h1 className="mt-6 max-w-4xl text-[clamp(2.4rem,5.6vw,5rem)] leading-[0.98]">
            {post.title}
          </h1>
          <p className="mt-5 font-mono text-[0.6rem] uppercase tracking-[0.2em] text-gold-soft">
            {formatDate(post.date)}
            {post.author ? ` · ${post.author}` : ""}
          </p>
        </div>
      </section>

      <article className="section bg-ivory">
        <div className="container-x">
          <div className="mx-auto max-w-2xl">
            <PostBody body={post.body} />
            <div className="mt-12 border-t border-ink/10 pt-6">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`${post.title}\n${link}`)}`}
                target="_blank"
                rel="noreferrer"
                className="link-line inline-flex text-[0.66rem] uppercase tracking-[0.16em] text-ink/70"
              >
                Share on WhatsApp <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      </article>

      <PageCTA content={content} />
    </>
  );
}
