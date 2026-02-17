// app/api/chat/tools/researchOrchestratorTool/queryGeneration/agent.ts

import { generateObject } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import { getLogger } from '@/app/api/chat/lib/traceLogger';
import { QueryGenerationPromptInput } from './types';
import { queryGenerationOutputSchema, QueryGenerationOutput } from './schema';
import { getQueryGenerationPrompt } from './prompt';
import { withRetry } from '@/app/api/chat/lib/llmRetry';
import { getPhaseTimeoutMs } from '@/app/api/chat/lib/retryConfig';

const TOOL_NAME = 'queryGenerationTool';

export async function generateQueriesForObjective(
  input: QueryGenerationPromptInput
): Promise<QueryGenerationOutput> {
  const logger = getLogger();
  logger?.logToolCallStart(TOOL_NAME, {
    focusedObjective: input.focusedObjective,
  });

  let error: unknown = null;
  let queryResult: QueryGenerationOutput | null = null;

  try {
    const currentDate =
      input.currentDate ||
      new Date().toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });

    const inputWithDefaults: QueryGenerationPromptInput = {
      ...input,
      currentDate,
    };

    console.log(`
### Executing ${TOOL_NAME} ###
Focused Objective: ${input.focusedObjective}
Focus Areas: ${input.focusAreas.length} areas defined
`);

    const { object: result, usage } = await withRetry(
      (signal) =>
        generateObject({
          model: anthropic('claude-sonnet-4-5-20250929'),
          schema: queryGenerationOutputSchema,
          prompt: getQueryGenerationPrompt(inputWithDefaults),
          abortSignal: signal,
        }),
      { phase: 'queryGen', timeoutMs: getPhaseTimeoutMs('queryGen') }
    );

    queryResult = result as QueryGenerationOutput;
    const totalQueries = 1 + queryResult.additionalQueries.length;
    logger?.logToolInternalStep(TOOL_NAME, 'GENERATE_QUERIES_SUCCESS', {
      queryCount: totalQueries,
      usage,
    });

    const filters = [
      queryResult.includeText ? `+${queryResult.includeText}` : null,
      queryResult.excludeText ? `-${queryResult.excludeText}` : null,
    ].filter(Boolean).join(' ');

    console.log(`   [${TOOL_NAME}] Generated ${totalQueries} queries for Deep Search. 📊 Tokens: ${usage.inputTokens?.toLocaleString?.() ?? 'n/a'} in / ${usage.outputTokens?.toLocaleString?.() ?? 'n/a'} out`);
    console.log(`     Main: "${queryResult.mainQuery.substring(0, 80)}..."${filters ? ` [${filters}]` : ''}`);
    queryResult.additionalQueries.forEach((q, index) => {
      console.log(`     +${index + 1}. "${q.substring(0, 80)}..."`);
    });
  } catch (e) {
    error = e;
    logger?.logToolInternalStep(TOOL_NAME, 'GENERATE_QUERIES_ERROR', {
      error:
        e instanceof Error
          ? { message: e.message, name: e.name, stack: e.stack?.substring(0, 200) }
          : String(e),
    });
    throw new Error(
      `Query generation failed: ${e instanceof Error ? e.message : String(e)}`
    );
  } finally {
    logger?.logToolCallEnd(TOOL_NAME, queryResult, error);
  }

  console.log(`### ${TOOL_NAME} Execution Finished ###\n`);
  return queryResult as QueryGenerationOutput;
}


