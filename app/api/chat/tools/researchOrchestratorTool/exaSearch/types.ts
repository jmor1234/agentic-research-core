import { EXA_CATEGORIES, ExaCategory as OriginalExaCategory } from "../constants";

export type ExaCategory = OriginalExaCategory;
export { EXA_CATEGORIES };

export interface ExaSearchConfig {
  query: string;
  type: 'auto';
  numResults: number;
  category?: ExaCategory;
  startPublishedDate?: string; // YYYY-MM-DD
  endPublishedDate?: string;   // YYYY-MM-DD
  includeText?: string;        // Term that MUST appear (up to 5 words)
  excludeText?: string;        // Term that MUST NOT appear (up to 5 words)
}

export interface ExaSearchHit {
  url: string;
  title?: string | null;
  publishedDate?: string;
  author?: string;
  exaScore?: number;
}

export interface SingleExaQueryOutcome {
  focusedObjective: string;
  originalQuery: string;
  queryType: 'auto';
  configUsed: ExaSearchConfig;
  success: boolean;
  results?: ExaSearchHit[];
  error?: { message: string; name?: string; details?: unknown };
}


