import { z } from 'zod';

/**
 * Schema for document assessment.
 *
 * Each document gets an action decision:
 * - extract: Fetch full text and run targeted extraction
 * - skip: Use context-only in synthesis (still included, just not deeply analyzed)
 */
const documentAssessmentSchema = z.object({
  url: z.string().describe('The URL being assessed.'),

  action: z.enum(['extract', 'skip']).describe(
    'Whether to fetch full text and extract detailed information from this document.'
  ),

  extractionObjective: z.string().optional().describe(
    'Specific focus for extraction. What information to pull from this document.'
  ),

  crawlOptions: z.object({
    liveCrawl: z.boolean().optional().describe(
      'Whether to fetch fresh content instead of cached.'
    ),
    subpages: z.number().min(0).max(10).optional().describe(
      'Number of subpages to explore from this URL.'
    ),
    subpageTargets: z.array(z.string()).optional().describe(
      'Keywords to target when exploring subpages.'
    ),
  }).optional().describe(
    'Crawl configuration for deeper exploration of this source.'
  ),
});

/**
 * Schema for the complete assessment output.
 */
export const opusAssessmentOutputSchema = z.object({
  assessmentRationale: z.string().describe(
    'Brief explanation of the assessment strategy and key decisions.'
  ),

  documentAssessments: z.array(documentAssessmentSchema).describe(
    'Assessment decisions for each document in the search results.'
  ),
});