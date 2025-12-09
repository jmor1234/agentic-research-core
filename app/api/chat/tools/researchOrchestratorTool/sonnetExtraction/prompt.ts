import type { SonnetExtractionInput } from './types';

/**
 * Maximum characters of full text to include in prompt.
 * Prevents context overflow for very long documents.
 */
const MAX_FULLTEXT_CHARS = 400000;

/**
 * Generates the prompt for Sonnet Extraction.
 *
 * The extraction agent receives:
 * - A specific extraction objective (from Opus Assessment)
 * - The broader research context
 * - Full document text
 *
 * It extracts evidence-grounded findings relevant to the objective.
 */
export const getSonnetExtractionPrompt = ({
  url,
  title,
  fullText,
  extractionObjective,
  focusedObjective,
  currentDate,
}: SonnetExtractionInput): string => {
  // Truncate very long documents to prevent context overflow
  const truncatedText = fullText.length > MAX_FULLTEXT_CHARS
    ? fullText.substring(0, MAX_FULLTEXT_CHARS) + '\n\n[... truncated ...]'
    : fullText;

  return `
Extract information per the specified objective.

Focus on evidence-grounded findings. Quote relevant passages.

Your primary goal is to extract information that is most relevant to the extraction objective and research context, make sure to get what actually matters without being too verbose.



---

Extraction objective: "${extractionObjective}"

Research context: "${focusedObjective}"

Current date: ${currentDate}

---

Source: ${url}${title ? ` (${title})` : ''}

Document content:

${truncatedText}
`;
};
