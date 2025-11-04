// app/api/export-pdf/route.ts

import { markdownToHtml } from "./lib/markdownToHtml";
import { generatePdf } from "./lib/generatePdf";
import { extractH1ForFilename } from "./lib/markdownProcessor";

/**
 * PDF Export API Endpoint
 *
 * Converts markdown content to professionally formatted PDF
 *
 * Flow:
 * 1. Receive markdown from frontend
 * 2. Extract h1 for filename
 * 3. Convert markdown → HTML
 * 4. Generate PDF with print-optimized CSS
 * 5. Return PDF as downloadable file
 *
 * Request: POST { markdown: string }
 * Response: application/pdf with Content-Disposition header
 */

export const maxDuration = 60; // 60 seconds - PDF generation timeout

/**
 * Strips everything before the first H1 heading
 * This ensures the PDF starts with the actual report title
 */
function stripContentBeforeFirstH1(markdown: string): string {
  // Find the first H1 heading (line starting with # followed by space)
  const h1Match = markdown.match(/^#\s+.+$/m);
  
  if (h1Match && h1Match.index !== undefined) {
    // Return everything from the first H1 onwards
    return markdown.slice(h1Match.index);
  }
  
  // If no H1 found, return original markdown (fallback)
  return markdown;
}

export async function POST(req: Request) {
  try {
    // 1. Parse and validate request
    const body = (await req.json()) as { markdown: string };
    const { markdown } = body;

    if (!markdown || typeof markdown !== "string") {
      return new Response(
        JSON.stringify({ error: "markdown is required and must be a string" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    console.log(`[PDF Export] Starting export (${markdown.length} chars)`);

    // 2. Strip content before first H1 (introductory text, etc.)
    const cleanedMarkdown = stripContentBeforeFirstH1(markdown);
    console.log(`[PDF Export] Cleaned markdown (${cleanedMarkdown.length} chars, removed ${markdown.length - cleanedMarkdown.length} chars before first H1)`);

    // 3. Extract h1 for filename
    const filename = extractH1ForFilename(cleanedMarkdown);
    console.log(`[PDF Export] Filename: ${filename}`);

    // 4. Convert markdown to HTML
    console.log("[PDF Export] Converting markdown to HTML...");
    const htmlContent = await markdownToHtml(cleanedMarkdown);
    console.log(`[PDF Export] HTML generated (${htmlContent.length} chars)`);

    // 5. Generate PDF
    console.log("[PDF Export] Generating PDF...");
    const pdfBuffer = await generatePdf(htmlContent);

    // 6. Return PDF as downloadable file
    console.log(`[PDF Export] Export complete: ${filename} (${pdfBuffer.length} bytes)\n`);
    const buffer = Buffer.from(pdfBuffer);
    const pdfBlob = new Blob([buffer], { type: "application/pdf" });

    return new Response(pdfBlob, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": pdfBuffer.length.toString(),
      },
    });
  } catch (error) {
    console.error("[PDF Export] Error:", error);
    return new Response(
      JSON.stringify({
        error:
          error instanceof Error
            ? error.message
            : "Unknown error during PDF generation",
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}


