// app/api/chat/tools/researchOrchestratorTool/queryGeneration/schema.ts


import { z } from 'zod';

/**
 * Query Generation Schema for Exa Deep Search.
 *
 * Deep Search uses a main query + additional queries approach:
 * - mainQuery: Primary semantic description of the ideal document
 * - additionalQueries: Up to 5 complementary queries exploring different angles
 * - includeText/excludeText: Global filters applied to all results
 */
export const queryGenerationOutputSchema = z.object({
  queryStrategyRationale: z.string().describe(
    'Brief explanation of the query strategy for this research objective.'
  ),

  mainQuery: z.string().describe(
    'The primary query capturing the core research objective. A rich semantic description of the ideal document to find.'
  ),

  additionalQueries: z.array(z.string()).max(5).describe(
    'Complementary queries exploring different angles, aspects, or phrasings of the objective. Maximum 5.'
  ),

  includeText: z.string().optional().describe(
    'Term that MUST appear in all results. For critical jargon, proper nouns, or technical terms. Maximum 5 words.'
  ),

  excludeText: z.string().optional().describe(
    'Term that MUST NOT appear in results. For filtering noise. Maximum 5 words.'
  ),
});

export type QueryGenerationOutput = z.infer<typeof queryGenerationOutputSchema>;
