// app/api/export-pdf/lib/markdownProcessor.ts

/**
 * Extract h1 heading from markdown and convert to filename
 * 
 * Examples:
 * - "# Apryse Intelligence Report" → "apryse-intelligence-report.pdf"
 * - "# Market Analysis: Q4 2024" → "market-analysis-q4-2024.pdf"
 * - No h1 → "research-report-2025-11-04.pdf" (timestamped fallback)
 */

function sanitizeFilename(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')           // Spaces → hyphens
    .replace(/[^a-z0-9-]/g, '')     // Remove special chars (ASCII only)
    .replace(/-+/g, '-')            // Collapse multiple hyphens
    .replace(/^-|-$/g, '')          // Trim leading/trailing hyphens
    .slice(0, 100);                 // Reasonable length limit
}

export function extractH1ForFilename(markdown: string): string {
  // Extract first h1 heading
  const h1Match = markdown.match(/^#\s+(.+?)$/m);
  
  if (h1Match && h1Match[1]) {
    const h1Text = h1Match[1].trim();
    const sanitized = sanitizeFilename(h1Text);
    
    if (sanitized) {
      return `${sanitized}.pdf`;
    }
  }
  
  // Fallback: timestamp-based filename
  const timestamp = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
  return `research-report-${timestamp}.pdf`;
}


