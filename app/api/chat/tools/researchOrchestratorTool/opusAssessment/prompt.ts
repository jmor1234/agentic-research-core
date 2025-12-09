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
Assess the research landscape.

Determine: Do the document summaries below already answer the research objective, or do specific documents need full extraction?

If summaries suffice — no document assessments needed.
If extraction needed — assess each document: extract (needs full text) or skip (summary sufficient for this one).

For extractions: The extraction agent sees only the document and your extractionObjective. Write it self-contained. Its critical you are clear and specific and provide the full context needed to properly extract what matters most for the research objective.

Note: 'skip' documents still contribute to synthesis via their summaries.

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
