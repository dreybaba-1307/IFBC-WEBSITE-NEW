import Markdown from "react-markdown";
import remarkBreaks from "remark-breaks";

/** Renders a post body. Raw HTML in the text is never interpreted. */
export function PostBody({ body }: { body: string }) {
  return (
    <div className="break-words text-[1.02rem] leading-[1.8] text-ink/85 [&>*+*]:mt-5">
      <Markdown
        remarkPlugins={[remarkBreaks]}
        components={{
          h1: ({ children }) => <h2 className="pt-4 text-3xl leading-tight">{children}</h2>,
          h2: ({ children }) => <h2 className="pt-4 text-3xl leading-tight">{children}</h2>,
          h3: ({ children }) => <h3 className="pt-2 text-2xl leading-tight">{children}</h3>,
          ul: ({ children }) => <ul className="list-disc space-y-2 pl-6">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal space-y-2 pl-6">{children}</ol>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-gold pl-5 italic">{children}</blockquote>
          ),
          a: ({ children, href }) => (
            <a href={href} className="text-clay underline underline-offset-4">
              {children}
            </a>
          ),
          img: ({ src, alt }) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={typeof src === "string" ? src : undefined}
              alt={alt ?? ""}
              loading="lazy"
              className="h-auto w-full"
            />
          ),
        }}
      >
        {body}
      </Markdown>
    </div>
  );
}
