import { getLogger } from "@/app/api/chat/lib/traceLogger";
import { ResearchPlan } from "../researchStrategy/schema";
import { defaultExaSearchOptions, CONCURRENT_EXA_CALLS_LIMIT, DELAY_BETWEEN_CONCURRENT_BATCHES_MS } from "./constants";
import { searchExa } from "./exaClient";
import { ExaSearchConfig, SingleExaQueryOutcome, ExaSearchHit, ExaCategory } from "./types";

// Simple delay utility for batch spacing to respect rate limits
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Internal task representation for each Exa search query.
 * Captures everything needed to execute one search: the query, its type, and contextual filters.
 */
interface ExaExecutionTask {
  focusedObjective: string;
  originalQuery: string;
  queryType: 'auto'; // Exa's intelligent routing handles search method selection
  recommendedCategory?: ExaCategory; // Exa's domain filtering (e.g., "research paper", "company")
  timeContext?: ResearchPlan['timeContext']; // Temporal constraints (recency/date ranges)
  includeText?: string; // Exact text that MUST appear in results (up to 5 words)
  excludeText?: string; // Exact text that MUST NOT appear in results (up to 5 words)
}

/**
 * Orchestrates parallel Exa searches across multiple queries.
 *
 * Core responsibilities:
 * - Execute all queries with controlled concurrency
 * - Apply category and time filters from research plan
 * - Pass per-query precision filters (includeText/excludeText) to Exa
 * - Batch queries to respect rate limits while maximizing throughput
 * - Gracefully handle individual query failures
 *
 * Why batching: Exa has rate limits (~15 QPS); we batch to stay well below while keeping latency low.
 */
export async function orchestrateInitialExaSearch({
  generatedQueries,
  researchPlan,
}: {
  generatedQueries: { queries: Array<{ query: string; includeText?: string; excludeText?: string }> };
  researchPlan: ResearchPlan;
}): Promise<SingleExaQueryOutcome[]> {
  const logger = getLogger();
  const allQueryOutcomes: SingleExaQueryOutcome[] = [];
  const phaseName = 'ExaInitialSearchPhase';

  logger?.logToolInternalStep('ResearchOrchestrator', `START_${phaseName.toUpperCase()}`, {
    researchMainObjective: researchPlan.focusedObjective,
    queriesCount: generatedQueries.queries.length,
    concurrencyLimit: CONCURRENT_EXA_CALLS_LIMIT,
  });
  console.log(`\n🔄 [ResearchOrchestrator] Starting ${phaseName} for research objective. Concurrency: ${CONCURRENT_EXA_CALLS_LIMIT} calls per batch.`);

  // Build task list from queries with shared context
  const allTasksToExecute: ExaExecutionTask[] = [];
  const taskBase = {
    focusedObjective: researchPlan.focusedObjective,
    recommendedCategory: researchPlan.recommendedCategories?.[0],
    timeContext: researchPlan.timeContext,
  };

  // Transform queries into executable tasks
  generatedQueries.queries.forEach((q) =>
    allTasksToExecute.push({
      ...taskBase,
      originalQuery: q.query,
      queryType: 'auto',
      includeText: q.includeText,
      excludeText: q.excludeText,
    })
  );
  console.log(`  ➡️ Total queries to execute: ${allTasksToExecute.length}`);

  // Execute queries in controlled batches to respect rate limits
  // Pattern: Process chunk → wait → next chunk (ensures we never exceed API rate limits)
  for (let i = 0; i < allTasksToExecute.length; i += CONCURRENT_EXA_CALLS_LIMIT) {
    const chunk = allTasksToExecute.slice(i, i + CONCURRENT_EXA_CALLS_LIMIT);
    console.log(`    🌀 [${phaseName}] Processing chunk ${Math.floor(i / CONCURRENT_EXA_CALLS_LIMIT) + 1} of ${Math.ceil(allTasksToExecute.length / CONCURRENT_EXA_CALLS_LIMIT)}. Chunk size: ${chunk.length}`);
    
    // Execute all queries in this chunk in parallel (Promise.all waits for all)
    const promisesInChunk = chunk.map(async (task) => {
      // Build Exa API config from task parameters
      const currentExaConfig: ExaSearchConfig = {
        query: task.originalQuery,
        type: task.queryType,
        numResults: defaultExaSearchOptions.numResults,
        category: task.recommendedCategory, // Domain filter (e.g., "research paper")
        startPublishedDate: task.timeContext?.startDate, // Temporal constraints
        endPublishedDate: task.timeContext?.endDate,
        includeText: task.includeText, // Exact text filtering
        excludeText: task.excludeText, // Exact text exclusion
      };

      logger?.logToolInternalStep('ResearchOrchestrator', 'PREPARE_EXA_CALL', {
        focusedObjective: task.focusedObjective,
        query: task.originalQuery,
        queryType: task.queryType,
        config: currentExaConfig,
      });
      console.log(`      🚀 [${phaseName}] Preparing query: "${task.originalQuery.substring(0, 80)}..."`);

      try {
        const results: ExaSearchHit[] = await searchExa(currentExaConfig);
        logger?.logToolInternalStep('ResearchOrchestrator', 'EXA_API_CALL_SUCCESS', {
          focusedObjective: task.focusedObjective,
          query: task.originalQuery,
          queryType: task.queryType,
          resultsCount: results.length,
        });
        console.log(`      ✅ [${phaseName}] SUCCESS: ${results.length} results for "${task.originalQuery.substring(0, 60)}..."`);

        // Return success outcome with results
        return {
          focusedObjective: task.focusedObjective,
          originalQuery: task.originalQuery,
          queryType: task.queryType,
          configUsed: currentExaConfig,
          success: true,
          results,
        } satisfies SingleExaQueryOutcome;
      } catch (error: unknown) {
        // Graceful degradation: individual query failure doesn't crash the batch
        // We return a failure outcome and continue processing other queries
        const e = error instanceof Error ? error : new Error(String(error));
        logger?.logToolInternalStep('ResearchOrchestrator', 'EXA_API_CALL_ERROR', {
          focusedObjective: task.focusedObjective,
          query: task.originalQuery,
          queryType: task.queryType,
          error: { message: e.message, name: e.name, stack: e.stack?.substring(0, 200) },
        });
        console.error(`      ❌ [${phaseName}] ERROR for "${task.originalQuery.substring(0, 60)}...":`, e.message);
        
        // Return failure outcome (still a valid outcome, just with success: false)
        return {
          focusedObjective: task.focusedObjective,
          originalQuery: task.originalQuery,
          queryType: task.queryType,
          configUsed: currentExaConfig,
          success: false,
          error: { message: e.message, name: e.name, details: error },
        } satisfies SingleExaQueryOutcome;
      }
    });

    // Wait for entire batch to complete before moving to next batch
    const chunkOutcomes = await Promise.all(promisesInChunk);
    allQueryOutcomes.push(...chunkOutcomes);

    // Inter-batch delay: prevent rate limit violations between batches
    if (i + CONCURRENT_EXA_CALLS_LIMIT < allTasksToExecute.length) {
      console.log(`    ⏱️ [${phaseName}] Batch of ${chunk.length} calls processed. Waiting ${DELAY_BETWEEN_CONCURRENT_BATCHES_MS}ms before next batch...`);
      await delay(DELAY_BETWEEN_CONCURRENT_BATCHES_MS);
    }
  }

  logger?.logToolInternalStep('ResearchOrchestrator', `END_${phaseName.toUpperCase()}`, {
    totalQueriesAttempted: allQueryOutcomes.length,
    successfulQueries: allQueryOutcomes.filter((o) => o.success).length,
    totalBatches: Math.ceil(allTasksToExecute.length / CONCURRENT_EXA_CALLS_LIMIT),
  });
  console.log(`\n🏁 [ResearchOrchestrator] ${phaseName} completed. Processed ${allTasksToExecute.length} queries in ${Math.ceil(allTasksToExecute.length / CONCURRENT_EXA_CALLS_LIMIT)} batches.`);

  // Return all outcomes (success + failure) for downstream processing
  // Orchestrator will filter successful results and extract URLs for next phase
  return allQueryOutcomes;
}


