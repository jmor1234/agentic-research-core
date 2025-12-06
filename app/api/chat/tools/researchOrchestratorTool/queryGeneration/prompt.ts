import { QueryGenerationPromptInput } from './types';

export const getQueryGenerationPrompt = ({
  focusedObjective,
  focusAreas,
  keyEntities,
  currentDate,
}: QueryGenerationPromptInput): string => {
  return `
Generate search queries for Exa's semantic search API.

The key insight: Exa matches queries against document meaning, not keywords. Describe the ideal document you want to find — what it would contain, argue, or demonstrate. Use the full expressiveness available.

Precision filters (includeText/excludeText) are optional. Use them when:
- A specific term is critical and semantic matching alone might miss it
- You need to filter out a common noise pattern

Most queries won't need filters. The semantic description does the heavy lifting.

Note: Category filtering and date constraints are handled separately. Do not include them in queries.

---

Research objective: "${focusedObjective}"

Focus areas:
${focusAreas.map((area) => `- ${area}`).join('\n')}

Key entities: ${keyEntities.join(', ')}

Current date: ${currentDate}
`;
};
