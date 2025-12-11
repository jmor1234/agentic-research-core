import type { OpusAssessmentInput } from './types';
import type { ExaDeepSearchHit } from '../exaSearch/types';

/**
 * Formats a single search result for the assessment prompt.
 */
function formatSearchResult(hit: ExaDeepSearchHit, index: number): string {
  const parts = [
    `[${index + 1}] ${hit.url}`,
    hit.title ? `    Title: ${hit.title}` : null,
    hit.publishedDate ? `    Published: ${hit.publishedDate}` : null,
  ];
  return parts.filter(Boolean).join('\n');
}

/**
 * Generates the prompt for Opus Assessment.
 *
 * The assessment agent sees all search results with their context summaries
 * and decides which warrant full extraction vs. context-only inclusion.
 */
export const getOpusAssessmentPrompt = ({
  focusedObjective,
  focusAreas,
  keyEntities,
  currentDate,
  searchResults,
  searchContext,
}: OpusAssessmentInput): string => {
  const formattedResults = searchResults
    .map((hit, index) => formatSearchResult(hit, index))
    .join('\n\n');

  return `
You are the assessment gate in a research pipeline.

Mission: Determine if document summaries already answer the research objective, or if specific documents need full text extraction for a complete answer.

Extract when summaries lack the depth needed. Skip when summaries already suffice.

Critical: For extracted documents, your extractionObjective is the only guidance available when analyzing the full text — no other context. Write extraction objectives that are fully self-contained.

---

Research objective: "${focusedObjective}"

Focus areas:
${focusAreas.map((area) => `- ${area}`).join('\n')}

Key entities: ${keyEntities.join(', ')}

Current date: ${currentDate}

---

Search Results (${searchResults.length} documents):

${formattedResults}

---

Document Summaries:

${searchContext}
`;
};
