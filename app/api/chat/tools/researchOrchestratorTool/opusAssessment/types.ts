import type { ExaDeepSearchHit } from '../exaSearch/types';

/**
 * Input for the Opus Assessment agent.
 *
 * Receives Deep Search results and the combined context string.
 * Decides which documents warrant full extraction.
 */
export interface OpusAssessmentInput {
  focusedObjective: string;
  focusAreas: string[];
  keyEntities: string[];
  currentDate: string;
  searchResults: ExaDeepSearchHit[];
  searchContext: string;  // Combined summaries for all results
}

/**
 * Assessment decision for a single document.
 */
export interface DocumentAssessment {
  url: string;
  action: 'extract' | 'skip';
  extractionObjective?: string;
  crawlOptions?: {
    liveCrawl?: boolean;
    subpages?: number;
    subpageTargets?: string[];
  };
}

/**
 * Context sufficiency evaluation.
 */
export interface ContextSufficiency {
  sufficient: boolean;
  rationale: string;
}

/**
 * Output from the Opus Assessment agent.
 */
export interface OpusAssessmentOutput {
  contextSufficiency: ContextSufficiency;
  assessmentRationale: string;
  documentAssessments: DocumentAssessment[];
}
