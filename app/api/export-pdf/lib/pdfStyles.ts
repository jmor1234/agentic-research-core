// app/api/export-pdf/lib/pdfStyles.ts

/**
 * PDF-optimized styles adapted from Prism report styles
 *
 * Key differences from Prism:
 * - No cover/divider page styles (removed @page cover-divider, .cover-page, .divider-page)
 * - No logo/brand image handling
 * - Single page type with consistent margins
 * - Retains Prism colors: red headings (#FF0C01), orange tables (#F37521)
 */

export const PDF_STYLES = `
  /* CSS Reset */
  * {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
  }

  /* Page setup - single type, consistent margins */
  @page {
    margin: 0.75in;
    size: letter;
  }

  /* Body typography */
  body {
    font-family: Georgia, 'Times New Roman', serif;
    font-size: 11pt;
    line-height: 1.6;
    color: #1a1a1a;
    background: white;
  }

  /* Title (H1) - RED, centered */
  h1 {
    margin-top: 0;
    margin-bottom: 0.5rem;
    font-size: 22pt;
    font-weight: 600;
    color: #FF0C01;
    text-align: center;
    page-break-after: avoid;
  }

  /* Major sections (H2) - BLACK, centered */
  h2 {
    margin-top: 2rem;
    margin-bottom: 0.75rem;
    font-size: 20pt;
    font-weight: 600;
    color: #1a1a1a;
    text-align: center;
    page-break-after: avoid;
  }

  /* First H2 should not have excessive top margin */
  h1 + h2 {
    margin-top: 0.75rem;
  }

  /* Subsections (H3) - RED */
  h3 {
    margin-top: 1.5rem;
    margin-bottom: 0.5rem;
    font-size: 16pt;
    font-weight: 600;
    color: #FF0C01;
    page-break-after: avoid;
  }

  /* Sub-subsections (H4) - BLACK */
  h4 {
    margin-top: 1rem;
    margin-bottom: 0.5rem;
    font-size: 13pt;
    font-weight: 600;
    color: #1a1a1a;
    page-break-after: avoid;
  }

  /* H5, H6 - BLACK */
  h5 {
    margin-top: 0.75rem;
    margin-bottom: 0.5rem;
    font-size: 12pt;
    font-weight: 600;
    color: #1a1a1a;
    page-break-after: avoid;
  }

  h6 {
    margin-top: 0.75rem;
    margin-bottom: 0.5rem;
    font-size: 11pt;
    font-weight: 600;
    color: #1a1a1a;
    page-break-after: avoid;
  }

  /* Paragraphs */
  p {
    margin-top: 0.5rem;
    margin-bottom: 0.5rem;
    text-align: justify;
  }

  /* Strong emphasis */
  strong {
    font-weight: 600;
    color: #1a1a1a;
  }

  /* Emphasis */
  em {
    font-style: italic;
  }

  /* Links - clickable, subtle for print */
  a {
    color: #2563eb;
    text-decoration: underline;
    text-decoration-color: #93c5fd;
    word-wrap: break-word;
    overflow-wrap: break-word;
  }

  /* Horizontal rules */
  hr {
    margin-top: 1.5rem;
    margin-bottom: 1.5rem;
    border: none;
    border-top: 1px solid #d1d5db;
  }

  /* Blockquotes */
  blockquote {
    margin: 1rem 0;
    padding-left: 1rem;
    border-left: 4px solid #9ca3af;
    color: #4b5563;
    font-style: italic;
  }

  /* Unordered lists */
  ul {
    margin-top: 0.5rem;
    margin-bottom: 0.5rem;
    margin-left: 1.5rem;
    list-style-type: disc;
    list-style-position: outside;
  }

  /* Ordered lists */
  ol {
    margin-top: 0.5rem;
    margin-bottom: 0.5rem;
    margin-left: 1.5rem;
    list-style-type: decimal;
    list-style-position: outside;
  }

  /* List items */
  li {
    margin-top: 0.25rem;
    margin-bottom: 0.25rem;
    padding-left: 0.25rem;
  }

  /* Nested lists */
  ul ul,
  ol ul {
    margin-left: 1rem;
    list-style-type: circle;
  }

  ul ul ul,
  ol ul ul {
    list-style-type: square;
  }

  /* Inline code */
  code {
    font-family: 'Courier New', monospace;
    font-size: 10pt;
    background-color: #f3f4f6;
    padding: 0.125rem 0.375rem;
    border-radius: 0.25rem;
  }

  /* Code blocks */
  pre {
    margin: 1rem 0;
    padding: 0.75rem;
    background-color: #f9fafb;
    border: 1px solid #e5e7eb;
    border-radius: 0.375rem;
    overflow-x: auto;
    page-break-inside: avoid;
  }

  pre code {
    background: none;
    padding: 0;
    font-size: 9pt;
    line-height: 1.5;
  }

  /* Tables - ORANGE BORDERS (Prism brand) */
  table {
    width: 100%;
    margin: 1rem 0;
    border-collapse: collapse;
    border: 2px solid #F37521;
    page-break-inside: avoid;
  }

  thead {
    background-color: #f3f4f6;
  }

  th {
    padding: 0.5rem 0.75rem;
    text-align: left;
    font-weight: 600;
    font-size: 10pt;
    color: #1a1a1a;
    border: 1px solid #F37521;
    white-space: nowrap;
  }

  tbody {
    background-color: #fafafa;
  }

  tr {
    border-bottom: 1px solid #F37521;
  }

  td {
    padding: 0.5rem 0.75rem;
    font-size: 10pt;
    border: 1px solid #F37521;
    vertical-align: top;
  }

  tbody tr:nth-child(even) {
    background-color: #f9fafb;
  }

  table p {
    margin: 0;
    text-align: left;
  }

  /* Keep table + following paragraph together */
  table + p {
    margin-top: 0.5rem;
    page-break-before: avoid;
  }

  /* Keep hr separators from orphaning */
  p + hr {
    page-break-before: avoid;
  }

  /* Prevent orphaned headings */
  h1, h2, h3, h4, h5, h6 {
    page-break-inside: avoid;
  }

  /* Keep heading + first paragraph together */
  h1 + p,
  h2 + p,
  h3 + p,
  h4 + p,
  h5 + p,
  h6 + p {
    page-break-before: avoid;
  }

  /* Avoid widows and orphans */
  p {
    orphans: 3;
    widows: 3;
  }
`;


