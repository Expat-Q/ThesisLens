"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";

function normalizeLatexDelimiters(text: string): string {
  return text
    .replace(/\f(?=[a-zA-Z])/g, "\\f")
    .replace(/\u0008(?=[a-zA-Z])/g, "\\b")
    .replace(/\r(?=[a-zA-Z])/g, "\\r")
    .replace(/\t(?=(?:ext|imes|heta|au|an|o|riangle|frac))/g, "\\t")
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, inner) => `\n$$\n${inner.trim()}\n$$\n`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, inner) => `$${inner.trim()}$`)
    .replace(/\$\$([\s\S]*?)\$\$/g, (_, inner) => `\n$$\n${inner.trim()}\n$$\n`);
}

export function MarkdownMath({ content }: { content: string }) {
  const normalized = normalizeLatexDelimiters(content);
  return (
    <div className="prose prose-sm max-w-none text-slate-700 prose-headings:text-slate-900 prose-p:my-2.5 prose-p:leading-7 prose-code:rounded prose-code:bg-slate-100 prose-code:px-1 prose-code:py-0.5 prose-code:text-slate-800 [&_.katex-display]:my-3 [&_.katex-display]:overflow-x-auto [&_.katex-display]:py-1">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
}
