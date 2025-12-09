import type { ExtractionFinding } from '../sonnetExtraction/types';

/**
 * A document for synthesis.
 *
 * May have extraction results (for docs that were fully extracted).
 */
export interface SynthesisDocument {
  url: string;
  title: string | null;
  extraction?: {
    findings: ExtractionFinding[];
    summary: string;
  };
}

/**
 * Research plan context for synthesis.
 */
export interface SynthesisResearchPlan {
  focusedObjective: string;
  focusAreas: string[];
  keyEntities: string[];
}

/**
 * Input for the Final Synthesis agent.
 */
export interface FinalSynthesisAgentInput {
  documents: SynthesisDocument[];
  researchPlan: SynthesisResearchPlan;
  currentDate: string;
  searchContext: string;  // Combined summaries for all results from Deep Search
}

/**
 * Output from the Final Synthesis agent.
 */
export interface FinalSynthesisAgentOutput {
  finalDocument: string;
}
