/**
 * Exa Search API Configuration
 *
 * Centralizes the hardcoded parameters sent to the Exa API.
 * Dynamic parameters (mainQuery, additionalQueries, filters) come from
 * the query generation agent and are passed via ExaDeepSearchConfig.
 */

/**
 * Deep Search SDK options.
 *
 * These are the fixed parameters for Exa's searchAndContents API:
 * - type: 'deep' enables multi-query search with intelligent ranking
 * - numResults: Fixed at 10 results per search
 * - context: Enables query-aware extractive summaries (response-level, not per-hit)
 * - text: Disabled at search time; full text fetched selectively in Phase 4
 */
export const EXA_DEEP_SEARCH_OPTIONS = {
  type: 'deep',
  numResults: 10,
  context: true,
  text: false,
} as const;

/**
 * Rate limiting configuration.
 *
 * Shared across all Exa API calls (search + getContents).
 * 80ms interval = ~12.5 QPS, providing 17% safety margin below Exa's 15 QPS limit.
 */
export const EXA_RATE_LIMIT = {
  intervalMs: 80,
} as const;
