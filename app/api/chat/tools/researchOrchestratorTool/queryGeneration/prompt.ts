// app/api/chat/tools/researchOrchestratorTool/queryGeneration/prompt.ts

import { QueryGenerationPromptInput } from './types';

/**
 * Generates the prompt for Exa Deep Search query generation.
 *
 * Deep Search matches meaning, not keywords. The prompt guides the model
 * to describe ideal documents rather than craft keyword queries.
 */
export const getQueryGenerationPrompt = ({
  focusedObjective,
  focusAreas,
  keyEntities,
  currentDate,
}: QueryGenerationPromptInput): string => {
  return `
Generate queries for Exa's semantic Deep Search.

Exa matches meaning, not keywords. Describe ideal documents—what they contain, argue, or demonstrate.

Category and date filtering handled separately.

---

Research objective: "${focusedObjective}"

Focus areas:
${focusAreas.map((area) => `- ${area}`).join('\n')}

Key entities: ${keyEntities.join(', ')}

Current date: ${currentDate}
`;
};
