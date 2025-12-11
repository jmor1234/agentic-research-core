import type { FinalSynthesisAgentInput, SynthesisDocument } from './types';

/**
 * Formats an extracted document for the synthesis prompt.
 */
function formatExtractedDocument(doc: SynthesisDocument, idx: number): string {
  const findings = doc.extraction?.findings || [];
  const findingsText = findings.length > 0
    ? `Findings:\n${findings
        .map((f) => `- ${f.insight}\n  Evidence: ${f.evidence}\n  Relevance: ${f.relevance}`)
        .join('\n')}`
    : '';

  return `---
[Extracted] Source ${idx + 1}: ${doc.url}${doc.title ? ` (${doc.title})` : ''}
Summary: ${doc.extraction?.summary || 'N/A'}
${findingsText}
---`;
}

/**
 * Generates the prompt for Final Synthesis.
 *
 * Handles two distinct cases:
 * 1. Context-only: Assessment determined summaries are sufficient (early termination)
 * 2. Full extraction: Deep findings available alongside context summaries
 *
 * The framing adjusts to match the actual input shape.
 */
export const getFinalSynthesisPrompt = (
  input: FinalSynthesisAgentInput
): string => {
  const { documents, researchPlan, currentDate, searchContext } = input;

  const extractedDocs = documents.filter((d) => d.extraction);
  const isContextOnly = extractedDocs.length === 0;

  const planSection = `
### Research Objective
"${researchPlan.focusedObjective}"

Focus areas:
${researchPlan.focusAreas.map((a) => `- ${a}`).join('\n')}

Key entities: ${researchPlan.keyEntities.join(', ')}`;

  const guidelines = `
Guidelines:
- Lead with the answer, then supporting synthesis
- Inline citations [Title](URL) immediately after claims
- Prefer authoritative and recent sources when conflicts arise
- State uncertainty if evidence insufficient; suggest what research might resolve it
- Minimal waste — every sentence should advance understanding`;

  // Context-only path: assessment determined summaries are sufficient
  if (isContextOnly) {
    return `
Synthesize research findings into a coherent response.

You have document summaries generated during search. The assessment phase determined these summaries contain sufficient information to answer the research objective without requiring deeper document extraction.

---

Current date: ${currentDate}
${planSection}

---

### Document Summaries

${searchContext}

---
${guidelines}
`;
  }

  // Full path: extracted documents + context summaries
  const extractedSection = `
### Extracted Documents (${extractedDocs.length})
${extractedDocs.map((doc, idx) => formatExtractedDocument(doc, idx)).join('\n')}`;

  return `
Synthesize research findings into a coherent response.

You have two types of source material:
- **Extracted documents**: Deep findings with evidence — high-signal sources that underwent targeted extraction.
- **Document summaries**: Query-aware summaries for all discovered documents — landscape awareness.

Prioritize extracted findings as primary evidence. Reference document summaries for broader perspective.

---

Current date: ${currentDate}
${planSection}
${extractedSection}

---

### Document Summaries

${searchContext}

---
${guidelines}
`;
};
