import { generateText } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import { getLogger } from '@/app/api/chat/lib/traceLogger';
import type { FinalSynthesisAgentInput, FinalSynthesisAgentOutput } from './types';
import { getFinalSynthesisPrompt } from './prompt';
import { withRetry } from '@/app/api/chat/lib/llmRetry';
import { getPhaseTimeoutMs } from '@/app/api/chat/lib/retryConfig';

const TOOL_NAME = 'finalSynthesisAgent';
const LLM_MODEL_NAME = 'claude-sonnet-4-5-20250929';

/**
 * Final Synthesis Agent.
 *
 * Uses Claude Sonnet to synthesize research findings into a coherent response.
 *
 * Handles heterogeneous input:
 * - Extracted documents: Full findings with evidence
 * - Context-only documents: Landscape awareness from Deep Search
 */
export async function generateFinalReport(
  input: FinalSynthesisAgentInput
): Promise<FinalSynthesisAgentOutput> {
  const logger = getLogger();
  let llmOutput: FinalSynthesisAgentOutput | null = null;
  let llmError: unknown = null;
  const startedAt = Date.now();

  const extractedCount = input.documents.filter((d) => d.extraction).length;
  const contextOnlyCount = input.documents.length - extractedCount;

  logger?.logToolCallStart(TOOL_NAME, {
    mainResearchObjective: input.researchPlan.focusedObjective.substring(0, 150),
    documentCount: input.documents.length,
    extractedCount,
    contextOnlyCount,
  });

  try {
    console.log(`
### Executing ${TOOL_NAME} ###
Objective: ${input.researchPlan.focusedObjective.substring(0, 100)}...
Documents: ${input.documents.length} (${extractedCount} extracted, ${contextOnlyCount} context-only)
`);

    const { text, usage } = await withRetry(
      (signal) =>
        generateText({
          model: anthropic(LLM_MODEL_NAME),
          prompt: getFinalSynthesisPrompt(input),
          abortSignal: signal,
        }),
      { phase: 'finalSynthesis', timeoutMs: getPhaseTimeoutMs('finalSynthesis') }
    );
    llmOutput = { finalDocument: text };

    logger?.logToolInternalStep(TOOL_NAME, 'LLM_CALL_SUCCESS', {
      usage,
      outputSummary: {
        finalDocumentLength: llmOutput.finalDocument.length,
      },
    });

    console.log(`   [${TOOL_NAME}] Synthesis complete. 📊 Tokens: ${usage.inputTokens?.toLocaleString?.() ?? 'n/a'} in / ${usage.outputTokens?.toLocaleString?.() ?? 'n/a'} out`);
  } catch (error) {
    llmError = error;
    logger?.logToolInternalStep(TOOL_NAME, 'LLM_CALL_ERROR', {
      error: error instanceof Error ? { message: error.message, name: error.name } : String(error),
    });

    // Log non-timeout errors to console
    try {
      const message = error instanceof Error ? error.message : String(error);
      const name = error instanceof Error ? error.name : 'Error';
      const isTimeout = name === 'AbortError' || /timeout|abort|etimedout|operation was aborted/i.test(message);
      if (!isTimeout) {
        console.error(`[${TOOL_NAME}] Non-timeout error:`, error);
      }
    } catch { /* ignore logging errors */ }

    throw new Error(
      `[${TOOL_NAME}] Final synthesis failed: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  } finally {
    const durationMs = Date.now() - startedAt;
    logger?.logToolInternalStep(TOOL_NAME, 'LLM_CALL_DURATION', { duration_ms: durationMs });
    console.log(`   [${TOOL_NAME}] Duration: ${durationMs} ms`);
  }

  logger?.logToolCallEnd(TOOL_NAME, llmOutput, llmError);
  console.log(`### ${TOOL_NAME} Execution Finished ###\n`);
  return llmOutput as FinalSynthesisAgentOutput;
}
