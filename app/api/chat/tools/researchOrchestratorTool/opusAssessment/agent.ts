import { generateObject } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import { getLogger } from '@/app/api/chat/lib/traceLogger';
import { withRetry } from '@/app/api/chat/lib/llmRetry';
import { getPhaseTimeoutMs } from '@/app/api/chat/lib/retryConfig';
import type { OpusAssessmentInput, OpusAssessmentOutput } from './types';
import { opusAssessmentOutputSchema } from './schema';
import { getOpusAssessmentPrompt } from './prompt';

const TOOL_NAME = 'opusAssessmentAgent';

/**
 * Opus Assessment Agent.
 *
 * Uses Claude Opus to assess the research landscape and determine
 * which documents warrant full extraction vs. context-only inclusion.
 *
 * Key responsibilities:
 * - Evaluate redundancy across sources
 * - Identify high-value documents for extraction
 * - Determine extraction objectives for each document
 * - Configure crawl options for deep exploration when needed
 */
export async function assessDocuments(
  input: OpusAssessmentInput
): Promise<OpusAssessmentOutput> {
  const logger = getLogger();
  logger?.logToolCallStart(TOOL_NAME, {
    focusedObjective: input.focusedObjective,
    documentCount: input.searchResults.length,
  });

  let error: unknown = null;
  let assessmentResult: OpusAssessmentOutput | null = null;

  try {
    console.log(`
### Executing ${TOOL_NAME} ###
Focused Objective: ${input.focusedObjective}
Documents to assess: ${input.searchResults.length}
`);

    const { object: result, usage } = await withRetry(
      (signal) =>
        generateObject({
          model: anthropic('claude-sonnet-4-5-20250929'),
          schema: opusAssessmentOutputSchema,
          prompt: getOpusAssessmentPrompt(input),
          abortSignal: signal,
        }),
      { phase: 'assessment', timeoutMs: getPhaseTimeoutMs('assessment') }
    );

    assessmentResult = result as OpusAssessmentOutput;

    const extractCount = assessmentResult.documentAssessments.filter(
      (d) => d.action === 'extract'
    ).length;
    const skipCount = assessmentResult.documentAssessments.filter(
      (d) => d.action === 'skip'
    ).length;

    logger?.logToolInternalStep(TOOL_NAME, 'ASSESSMENT_SUCCESS', {
      totalDocuments: assessmentResult.documentAssessments.length,
      extractCount,
      skipCount,
      usage,
    });

    console.log(`   [${TOOL_NAME}] Assessment complete: ${extractCount} extract, ${skipCount} skip. 📊 Tokens: ${usage.inputTokens?.toLocaleString?.() ?? 'n/a'} in / ${usage.outputTokens?.toLocaleString?.() ?? 'n/a'} out`);
    console.log(`   Rationale: ${assessmentResult.assessmentRationale.substring(0, 150)}...`);
  } catch (e) {
    error = e;
    logger?.logToolInternalStep(TOOL_NAME, 'ASSESSMENT_ERROR', {
      error:
        e instanceof Error
          ? { message: e.message, name: e.name, stack: e.stack?.substring(0, 200) }
          : String(e),
    });
    throw new Error(
      `Assessment failed: ${e instanceof Error ? e.message : String(e)}`
    );
  } finally {
    logger?.logToolCallEnd(TOOL_NAME, assessmentResult, error);
  }

  console.log(`### ${TOOL_NAME} Execution Finished ###\n`);
  return assessmentResult as OpusAssessmentOutput;
}
