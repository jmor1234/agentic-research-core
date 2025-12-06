import { z } from 'zod';

const querySchema = z.object({
  query: z.string().describe(
    'Rich semantic description of the ideal document to find. Describe what the document would contain, argue, or demonstrate.'
  ),
  includeText: z.string().optional().describe(
    'Specific term that MUST appear in results. Use for jargon, proper nouns, or technical terms. Maximum 5 words.'
  ),
  excludeText: z.string().optional().describe(
    'Term that MUST NOT appear in results. Use to filter noise. Maximum 5 words.'
  ),
});

export const queryGenerationOutputSchema = z.object({
  queryStrategyRationale: z.string().describe(
    'Brief explanation of the query strategy for this research objective.'
  ),
  queries: z.array(querySchema).describe(
    'Search queries that comprehensively cover the research objective.'
  ),
});

export type QueryGenerationOutput = z.infer<typeof queryGenerationOutputSchema>;
