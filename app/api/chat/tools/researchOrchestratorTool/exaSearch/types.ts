import { EXA_CATEGORIES, ExaCategory as OriginalExaCategory } from "../constants";

export type ExaCategory = OriginalExaCategory;
export { EXA_CATEGORIES };

// ============================================================================
// Deep Search Types (type: 'deep')
// ============================================================================

/**
 * Configuration for Exa Deep Search.
 *
 * Deep Search uses a multi-query approach with intelligent result count:
 * - mainQuery: Primary semantic description of the ideal document
 * - additionalQueries: Up to 5 complementary queries exploring different angles
 * - numResults: 'dynamic' lets Exa determine relevant count automatically
 */
export interface ExaDeepSearchConfig {
  mainQuery: string;
  additionalQueries?: string[];  // max 5 per Exa limit
  category?: ExaCategory;
  startPublishedDate?: string;
  endPublishedDate?: string;
  includeText?: string;
  excludeText?: string;
  userLocation?: string;  // default 'US'
}

/**
 * A single result from Exa Deep Search.
 */
export interface ExaDeepSearchHit {
  url: string;
  title?: string | null;
  publishedDate?: string;
  author?: string;
  exaScore?: number;
}

/**
 * Response from Exa Deep Search.
 *
 * Context is a single string containing query-aware summaries for ALL results,
 * not per-result. Format: "Title: X\nURL: ...\nSummary: ...\n\nTitle: Y\n..."
 */
export interface ExaDeepSearchResponse {
  results: ExaDeepSearchHit[];
  context: string;
}
