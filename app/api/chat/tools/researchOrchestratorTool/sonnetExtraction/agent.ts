import { generateObject } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import { getLogger } from '@/app/api/chat/lib/traceLogger';
import { withRetry } from '@/app/api/chat/lib/llmRetry';
import { getPhaseTimeoutMs } from '@/app/api/chat/lib/retryConfig';
import type { SonnetExtractionInput, SonnetExtractionOutput } from './types';
import { extractionOutputSchema } from './schema';
import { getSonnetExtractionPrompt } from './prompt';

const TOOL_NAME = 'sonnetExtractionAgent';

/** Token usage from a single extraction */
interface ExtractionUsage {
  inputTokens: number;
  outputTokens: number;
}

/** Result from extractDocument including usage */
interface ExtractionResultWithUsage {
  result: SonnetExtractionOutput;
  usage: ExtractionUsage;
}

/**
 * Sonnet Extraction Agent.
 *
 * Uses Claude Sonnet to extract targeted information from a document
 * based on the extraction objective provided by Opus Assessment.
 *
 * Key characteristics:
 * - Evidence-grounded: Quotes relevant passages
 * - Focused: Uses specific extraction objective, not broad analysis
 * - Efficient: Sonnet is fast enough for parallel extraction
 */
async function extractDocumentInternal(
  input: SonnetExtractionInput
): Promise<ExtractionResultWithUsage> {
  const logger = getLogger();
  logger?.logToolCallStart(TOOL_NAME, {
    url: input.url,
    extractionObjective: input.extractionObjective,
    textLength: input.fullText.length,
  });

  let extractionResult: SonnetExtractionOutput | null = null;

  try {
    const { object: result, usage } = await withRetry(
      (signal) =>
        generateObject({
          model: anthropic('claude-haiku-4-5-20251001'),
          schema: extractionOutputSchema,
          prompt: getSonnetExtractionPrompt(input),
          abortSignal: signal,
        }),
      { phase: 'extraction', timeoutMs: getPhaseTimeoutMs('extraction') }
    );

    extractionResult = result as SonnetExtractionOutput;

    const extractionUsage: ExtractionUsage = {
      inputTokens: usage.inputTokens ?? 0,
      outputTokens: usage.outputTokens ?? 0,
    };

    // Console: per-call token usage
    let domain = '';
    try { domain = new URL(input.url).hostname.replace(/^www\./, ''); } catch { /* ignore */ }
    console.log(`   [${TOOL_NAME}] [${domain}] ${extractionResult.findings.length} findings. 📊 Tokens: ${extractionUsage.inputTokens.toLocaleString()} in / ${extractionUsage.outputTokens.toLocaleString()} out`);

    logger?.logToolInternalStep(TOOL_NAME, 'EXTRACTION_SUCCESS', {
      url: input.url,
      findingsCount: extractionResult.findings.length,
      usage: extractionUsage,
    });

    logger?.logToolCallEnd(TOOL_NAME, extractionResult, null);

    return { result: extractionResult, usage: extractionUsage };
  } catch (e) {
    logger?.logToolInternalStep(TOOL_NAME, 'EXTRACTION_ERROR', {
      url: input.url,
      error:
        e instanceof Error
          ? { message: e.message, name: e.name, stack: e.stack?.substring(0, 200) }
          : String(e),
    });
    logger?.logToolCallEnd(TOOL_NAME, null, e);
    throw new Error(
      `Extraction failed for ${input.url}: ${e instanceof Error ? e.message : String(e)}`
    );
  }
}

/**
 * Batch extraction with concurrency limit.
 *
 * Runs up to `concurrencyLimit` extractions in parallel.
 * Failed extractions return null (graceful degradation).
 *
 * @param inputs Array of extraction inputs
 * @param concurrencyLimit Maximum parallel extractions (default: 50)
 * @returns Array of results with aggregate token usage
 */
export async function extractDocumentsBatch(
  inputs: SonnetExtractionInput[],
  concurrencyLimit = 50
): Promise<Array<{ input: SonnetExtractionInput; result: SonnetExtractionOutput | null }>> {
  const results: Array<{ input: SonnetExtractionInput; result: SonnetExtractionOutput | null }> = [];
  const logger = getLogger();

  // Aggregate token tracking
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let successfulExtractions = 0;
  let failedExtractions = 0;

  // Process in chunks of concurrencyLimit
  for (let i = 0; i < inputs.length; i += concurrencyLimit) {
    const chunk = inputs.slice(i, i + concurrencyLimit);

    logger?.logToolInternalStep(TOOL_NAME, 'EXTRACTION_BATCH_START', {
      batchIndex: Math.floor(i / concurrencyLimit),
      batchSize: chunk.length,
      totalProcessed: i,
      totalRemaining: inputs.length - i,
    });

    const chunkPromises = chunk.map(async (input) => {
      try {
        const { result, usage } = await extractDocumentInternal(input);
        totalInputTokens += usage.inputTokens;
        totalOutputTokens += usage.outputTokens;
        successfulExtractions++;
        return { input, result };
      } catch {
        // Graceful degradation: failed extractions return null
        failedExtractions++;
        return { input, result: null };
      }
    });

    const chunkResults = await Promise.all(chunkPromises);
    results.push(...chunkResults);

    const successCount = chunkResults.filter((r) => r.result !== null).length;
    console.log(`   [${TOOL_NAME}] Batch ${Math.floor(i / concurrencyLimit) + 1}: ${successCount}/${chunk.length} successful`);
  }

  // Log aggregate usage
  console.log(`   [${TOOL_NAME}] Aggregate: ${successfulExtractions}/${inputs.length} successful. 📊 Tokens: ${totalInputTokens.toLocaleString()} in / ${totalOutputTokens.toLocaleString()} out`);

  logger?.logToolInternalStep(TOOL_NAME, 'EXTRACTION_BATCH_COMPLETE', {
    totalDocuments: inputs.length,
    successfulExtractions,
    failedExtractions,
    aggregateUsage: {
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
    },
  });

  return results;
}
