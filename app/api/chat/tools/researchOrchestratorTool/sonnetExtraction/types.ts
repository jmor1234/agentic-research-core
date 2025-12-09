/**
 * Input for the Sonnet Extraction agent.
 *
 * Receives a single document with its full text and extraction objective.
 */
export interface SonnetExtractionInput {
  url: string;
  title: string | null;
  fullText: string;
  extractionObjective: string;
  focusedObjective: string;  // Broader research context
  currentDate: string;
}

/**
 * A single finding extracted from a document.
 */
export interface ExtractionFinding {
  insight: string;
  evidence: string;
  relevance: string;
}

/**
 * Output from the Sonnet Extraction agent.
 */
export interface SonnetExtractionOutput {
  findings: ExtractionFinding[];
  summary: string;
}
