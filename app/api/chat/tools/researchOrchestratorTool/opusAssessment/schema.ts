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
    "'extract' for full text analysis. 'skip' to rely on summary (still included in synthesis)."
  ),

  extractionObjective: z.string().optional().describe(
    'Self-contained extraction focus. The extraction agent sees only this and the document — include all necessary context.'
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
 * Schema for context sufficiency evaluation.
 */
const contextSufficiencySchema = z.object({
  sufficient: z.boolean().describe(
    'True only when context summaries comprehensively answer the objective without extraction.'
  ),
  rationale: z.string().describe(
    'Brief explanation.'
  ),
});

/**
 * Schema for the complete assessment output.
 */
export const opusAssessmentOutputSchema = z.object({
  contextSufficiency: contextSufficiencySchema,

  assessmentRationale: z.string().describe(
    'Brief explanation of the overall assessment strategy.'
  ),

  documentAssessments: z.array(documentAssessmentSchema).describe(
    'Per-document decisions. Empty when context is sufficient.'
  ),
});