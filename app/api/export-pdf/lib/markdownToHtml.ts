// app/api/export-pdf/lib/markdownToHtml.ts

import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";

/**
 * Convert markdown to HTML string using the unified pipeline
 *
 * Uses the same plugins as the frontend rendering to ensure
 * consistent rendering between screen and PDF output.
 */
export async function markdownToHtml(markdown: string): Promise<string> {
  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype, {
      allowDangerousHtml: false,
    })
    .use(rehypeStringify)
    .process(markdown);
  return String(file);
}


