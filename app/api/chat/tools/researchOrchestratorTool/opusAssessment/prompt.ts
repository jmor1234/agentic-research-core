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
Assess the research landscape and determine extraction strategy.

You have context summaries for all discovered documents. Decide which warrant full extraction and what specific information to focus on.

Consider:
- Redundancy across sources (don't extract multiple documents covering the same ground)
- Depth of coverage needed (authoritative sources may warrant extraction even if context seems sufficient)
- Whether subpage exploration would add value (documentation sites, multi-part articles)

For 'skip' documents: They are still included in synthesis with context-only. Skip means "don't fetch full text", not "exclude".

For 'extract' documents: The extractionObjective you write is the sole guidance for a separate extraction agent that only sees that objective and the document text. Write specific, self-contained objectives that can guide focused extraction without additional context.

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
