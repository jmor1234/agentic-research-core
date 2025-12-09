import { z } from 'zod';

/**
 * Schema for extraction findings.
 *
 * Each finding includes:
 * - insight: The key information extracted
 * - evidence: Supporting quote or data from the document
 * - relevance: How this relates to the extraction objective
 */
const findingSchema = z.object({
  insight: z.string().describe('Key information extracted.'),
  evidence: z.string().describe('Supporting quote or data from the document.'),
  relevance: z.string().describe('How this relates to the extraction objective.'),
});

/**
 * Schema for the complete extraction output.
 */
export const extractionOutputSchema = z.object({
  findings: z.array(findingSchema).describe(
    'Key findings extracted from the document.'
  ),

  summary: z.string().describe(
    'Brief synthesis of extracted information.'
  ),
});