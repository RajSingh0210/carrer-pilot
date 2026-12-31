import { isValidElement, type ReactNode } from "react";
import Markdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import { CodeBlock } from "@/components/code-block";
import { cn } from "@/lib/utils";

/** A fence such as ```ts gives its code element the class "language-ts". */
const languageOf = (className = ""): string | undefined => /language-(\S+)/.exec(className)?.[1];

const COMPONENTS: Components = {
  // Headings inside an answer sit below the page's own, and all look the same.
  h1: ({ children }) => <h3 className="pt-2 font-semibold">{children}</h3>,
  h2: ({ children }) => <h3 className="pt-2 font-semibold">{children}</h3>,
  h3: ({ children }) => <h3 className="pt-2 font-semibold">{children}</h3>,
  h4: ({ children }) => <h4 className="pt-2 font-semibold">{children}</h4>,
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="text-highlight underline">
      {children}
    </a>
  ),
  ul: ({ children }) => <ul className="grid list-disc gap-1.5 pl-5">{children}</ul>,
  ol: ({ children, start }) => (
    <ol start={start} className="grid list-decimal gap-1.5 pl-5">
      {children}
    </ol>
  ),
  // Takes the place of the code element inside, so `code` below only sees inline code.
  pre: ({ children }) =>
    isValidElement<{ className?: string; children?: ReactNode }>(children) ? (
      <CodeBlock language={languageOf(children.props.className)}>{children.props.children}</CodeBlock>
    ) : (
      <CodeBlock>{children}</CodeBlock>
    ),
  code: ({ children }) => <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[0.88em] break-words">{children}</code>,
  blockquote: ({ children }) => <blockquote className="border-l-2 border-input pl-4 text-muted-foreground">{children}</blockquote>,
  table: ({ children }) => (
    <div role="region" aria-label="Table" tabIndex={0} className="overflow-x-auto">
      <table className="text-left text-sm [&_td]:border-t [&_td]:py-2 [&_td]:pr-4 [&_th]:py-2 [&_th]:pr-4">{children}</table>
    </div>
  ),
};

/** AI output. Raw HTML stays text, unsafe links are removed, and images are not loaded. */
export const AiMarkdown = ({ text, className }: { text: string; className?: string }) => (
  <div className={cn("grid min-w-0 gap-3 leading-relaxed [&>*]:min-w-0", className)}>
    <Markdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]} disallowedElements={["img"]} components={COMPONENTS}>
      {text}
    </Markdown>
  </div>
);
