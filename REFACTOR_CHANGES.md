# Research Pipeline Refactor — Confirmed Changes

This document tracks all changes made to the research pipeline and the rationale behind each.

---

## Phase 1: Completed Changes (Query Generation + Auto Search)

### 1. Query Generation Model Upgrade

**File:** `queryGeneration/agent.ts`

**Change:** `claude-haiku-4-5-20251001` → `claude-opus-4-5-20251101`

**Why:** Query quality is the highest-leverage point. Opus can think strategically about semantic relationships and describe ideal documents with depth Haiku lacks.

---

### 2. Search Type Simplified to `auto` Only

**Files:** `exaSearch/types.ts`, `exaSearch/exaClient.ts`, `exaSearch/executor.ts`

**Change:** `type: 'keyword' | 'neural'` → `type: 'auto'`

**Why:** `keyword` is deprecated. `auto` uses Exa's reranker to intelligently route queries.

---

### 3. Removed `useAutoprompt` (Deprecated)

**Files:** `exaSearch/exaClient.ts`, `exaSearch/executor.ts`

**Why:** Deprecated and removed from Exa platform as of Oct 2025.

---

### 4. Added `includeText` / `excludeText` Support

**Files:** `exaSearch/types.ts`, `exaSearch/exaClient.ts`, `exaSearch/executor.ts`

**Why:** Enables layering exact text matching on top of semantic search for precision filtering.

---

### 5. Explicit Content Opt-Out in Search

**File:** `exaSearch/exaClient.ts`

**Change:** Added `text: false` to search options to avoid fetching content for duplicates.

---

### 6-8. Query Generation Schema/Prompt/Executor Updates

Updated to unified query structure with per-query filters, semantic paradigm prompt, and executor handling.

---

## Phase 2: Architecture Overhaul

### The Core Insight

The current pipeline has structural inefficiencies:
- **SQA + Content Analysis both read full text** — Two LLM calls, same input, related judgment
- **Per-document processing in isolation** — No cross-document awareness
- **Small models at critical decision points** — Gemini Flash-Lite makes judgment calls where signal can be lost
- **Two-tool workflow at primary agent level** — Primary agent must orchestrate breadth (executeResearchPlanTool) then depth (targetedExtractionTool) separately

### The New Architecture

**Old Pipeline:**
```
Primary Agent decides:
├── executeResearchPlanTool (breadth)
│   └── Query Gen → N × auto search → Dedup → Full Text Fetch → SQA → Analysis → Consolidation → Synthesis
└── targetedExtractionTool (depth) — called separately when needed
    └── Primary agent decides crawl options
```

**New Pipeline:**
```
Primary Agent calls:
└── executeResearchPlanTool (breadth + depth unified)
    └── Query Gen → Deep Search → Opus Assessment → Selective Extraction (with crawl) → Opus Synthesis
```

**Key Principles:**
1. **Smart model sees everything** — Opus reads all context summaries, makes strategic decisions
2. **Selective investment** — Only fetch full text for docs worth deep extraction
3. **Per-doc objectives + crawl decisions** — Opus creates specific extraction focus and crawl strategy for each doc
4. **Simpler primary agent** — One tool handles comprehensive research; no separate depth tool
5. **Simpler pipeline** — Fewer stages, cleaner flow, mirrors human research workflow

---

## Primary Agent Changes

### Tool Consolidation

**Before:** Primary agent has 3 tools
- `executeResearchPlanTool` — breadth research
- `targetedExtractionTool` — depth extraction (primary agent decides crawl options)
- `thinkTool` — reasoning

**After:** Primary agent has 2 tools
- `executeResearchPlanTool` — comprehensive research (breadth + selective depth internally)
- `thinkTool` — reasoning

### targetedExtractionTool Deprecation

**Why:** Its functionality is absorbed into the research pipeline via Opus Assessment + Sonnet Extraction. The crawl intelligence that was previously at the primary agent level now moves inside the pipeline where Opus Assessment has full context of all search results.

**Files to remove/deprecate:**
- `tools/targetedExtractionTool/` — entire directory

### System Prompt Refactor

**File:** `app/api/chat/systemPrompt.ts`

**Current issues:**
- ~30 lines describing targetedExtractionTool usage
- Breadth→depth workflow guidance that's now obsolete
- QA notes about using targetedExtraction to verify citations

**New approach:**
- Remove all targetedExtractionTool content
- Simplify to: one research tool that handles comprehensive research
- Keep: first principles philosophy, objective crafting guidance, citation expectations
- Trust the model — don't micromanage

**Key removals:**
- All targetedExtractionTool documentation
- The breadth→depth workflow explanation
- Guidance on when to use targetedExtraction for depth
- QA notes about verifying citations with targetedExtraction

**Key preservations:**
- First principles thinking philosophy
- Parallel vs sequential objective guidance
- Citation formatting expectations
- Concise response guidelines

---

## Prompt/Schema Design Principles

**Separation of concerns:**
- **Prompt = global intent** — what to generate, context, philosophy
- **Schema (+ descriptions) = contract** — exact shape and semantic meaning

**Rules:**
- Prompts don't repeat schema details
- Schema descriptions carry structural semantics
- Trust the model's intelligence — don't micromanage
- Concise, well-structured prompts enable autonomous operation

---

## Query Generation for Deep Search

### Schema Changes

**File:** `queryGeneration/schema.ts`

```typescript
import { z } from 'zod';

export const queryGenerationOutputSchema = z.object({
  queryStrategyRationale: z.string().describe(
    'Brief explanation of the query strategy for this research objective.'
  ),

  mainQuery: z.string().describe(
    'The primary query capturing the core research objective. A rich semantic description of the ideal document to find.'
  ),

  additionalQueries: z.array(z.string()).max(5).describe(
    'Complementary queries exploring different angles, aspects, or phrasings of the objective.'
  ),

  includeText: z.string().optional().describe(
    'Term that MUST appear in all results. For critical jargon, proper nouns, or technical terms. Maximum 5 words.'
  ),

  excludeText: z.string().optional().describe(
    'Term that MUST NOT appear in results. For filtering noise. Maximum 5 words.'
  ),
});

export type QueryGenerationOutput = z.infer<typeof queryGenerationOutputSchema>;
```

**Why:**
- **mainQuery + additionalQueries** — Deep Search expects one primary query + up to 5 variations
- **Global filters** — `includeText`/`excludeText` apply to entire search, not per-query
- **No numResults** — Exa's `dynamic` setting determines relevant result count automatically

### Prompt Changes

**File:** `queryGeneration/prompt.ts`

```typescript
import { QueryGenerationPromptInput } from './types';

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
```

**Why:**
- **Concise** — Trust Opus to reason; don't micromanage
- **No schema overlap** — Prompt provides intent + context; schema provides structure + semantics

---

## Exa Client Deep Search Support

### New Types

**File:** `exaSearch/types.ts`

```typescript
export interface ExaDeepSearchConfig {
  mainQuery: string;
  additionalQueries?: string[];  // max 5, Exa limit
  type: 'deep';
  category?: ExaCategory;
  startPublishedDate?: string;
  endPublishedDate?: string;
  includeText?: string;
  excludeText?: string;
  userLocation?: string;  // default 'US'
}

export interface ExaDeepSearchHit {
  url: string;
  title?: string | null;
  publishedDate?: string;
  author?: string;
  exaScore?: number;
  context?: string;   // Query-aware summary from Deep Search
}
```

### New Function: `searchDeep()`

**File:** `exaSearch/exaClient.ts`

```typescript
export async function searchDeep(
  config: ExaDeepSearchConfig
): Promise<ExaDeepSearchHit[]> {
  const logger = getLogger();
  const toolName = 'ExaDeepSearchClient';

  logger?.logToolInternalStep(toolName, 'EXA_DEEP_SEARCH_START', {
    mainQuery: config.mainQuery,
    additionalQueries: config.additionalQueries,
  });

  try {
    const response = await exaRateLimiter.execute(() =>
      exa.searchAndContents(config.mainQuery, {
        type: 'deep',
        numResults: 'dynamic',           // Let Exa determine relevant count
        additionalQueries: config.additionalQueries,
        context: true,                   // Full query-aware summaries, no limit
        text: false,                     // Don't fetch full text initially
        userLocation: config.userLocation || 'US',
        ...(config.category && { category: config.category }),
        ...(config.startPublishedDate && { startPublishedDate: config.startPublishedDate }),
        ...(config.endPublishedDate && { endPublishedDate: config.endPublishedDate }),
        ...(config.includeText && { includeText: config.includeText }),
        ...(config.excludeText && { excludeText: config.excludeText }),
      })
    );

    logger?.logToolInternalStep(toolName, 'EXA_DEEP_SEARCH_SUCCESS', {
      resultsCount: response.results?.length || 0,
    });

    return (response.results || []).map((hit) => ({
      url: hit.url,
      title: hit.title,
      publishedDate: hit.publishedDate,
      author: hit.author,
      exaScore: hit.score,
      context: hit.context,
    }));

  } catch (error: unknown) {
    logger?.logToolInternalStep(toolName, 'EXA_DEEP_SEARCH_ERROR', {
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}
```

**Key Configuration:**
- `numResults: 'dynamic'` — Exa determines how many results are relevant
- `context: true` — Full query-aware summaries, no character limit
- `text: false` — Fetch full text selectively after Opus assessment
- `userLocation: 'US'` — Default geographic bias

---

## Opus Assessment Agent (NEW)

**Purpose:** The intelligence center. Reads all context summaries, makes strategic per-document decisions.

**Location:** `researchOrchestratorTool/opusAssessment/`

### Input

```typescript
interface OpusAssessmentInput {
  deepSearchResults: ExaDeepSearchHit[];  // All results with context summaries
  focusedObjective: string;
  focusAreas: string[];
  keyEntities: string[];
  currentDate: string;
}
```

### Output Schema

```typescript
const documentAssessmentSchema = z.object({
  url: z.string(),
  action: z.enum(['extract', 'skip']).describe(
    'Whether to fetch full text and extract detailed information from this document.'
  ),
  extractionObjective: z.string().optional().describe(
    'Specific focus for extraction. What information to pull from this document.'
  ),
  crawlOptions: z.object({
    subpages: z.number().min(0).max(10).optional().describe(
      'Number of subpages to explore from this URL.'
    ),
    subpageTargets: z.array(z.string()).optional().describe(
      'Keywords to target when exploring subpages.'
    ),
  }).optional().describe(
    'Crawl configuration for deeper exploration of this source.'
  ),
});

const opusAssessmentOutputSchema = z.object({
  assessmentRationale: z.string().describe(
    'Brief explanation of the assessment strategy and key decisions.'
  ),
  documentAssessments: z.array(documentAssessmentSchema),
});
```

### Prompt

```typescript
export const getOpusAssessmentPrompt = ({
  focusedObjective,
  focusAreas,
  keyEntities,
  currentDate,
}: OpusAssessmentPromptInput): string => {
  return `
Assess the research landscape and determine extraction strategy.

You have context summaries for all discovered documents. Decide which warrant full extraction and what specific information to focus on.

Consider: redundancy across sources, depth of coverage needed, whether subpage exploration would add value.

---

Research objective: "${focusedObjective}"

Focus areas:
${focusAreas.map((area) => `- ${area}`).join('\n')}

Key entities: ${keyEntities.join(', ')}

Current date: ${currentDate}
`;
};
```

**Why this design:**
- **Prompt = intent** — Assess landscape, decide strategy
- **Schema = contract** — Exact output structure with semantic descriptions
- **No overlap** — Prompt doesn't describe output fields; schema handles that
- **Crawl intelligence** — Opus decides per-doc whether to crawl and what to target

---

## Sonnet Extraction Agent (NEW)

**Purpose:** Extract specific information from documents marked for extraction by Opus Assessment.

**Location:** `researchOrchestratorTool/sonnetExtraction/`

**Absorbs:** `targetedExtractionTool/extraction/` logic

### Input

```typescript
interface SonnetExtractionInput {
  url: string;
  fullText: string;
  extractionObjective: string;  // From Opus Assessment
  focusedObjective: string;     // Research context
  currentDate: string;
}
```

### Output Schema

```typescript
const extractionOutputSchema = z.object({
  findings: z.array(z.object({
    insight: z.string().describe('Key information extracted.'),
    evidence: z.string().describe('Supporting quote or data from the document.'),
    relevance: z.string().describe('How this relates to the extraction objective.'),
  })),
  summary: z.string().describe('Brief synthesis of extracted information.'),
});
```

### Prompt

```typescript
export const getSonnetExtractionPrompt = ({
  extractionObjective,
  focusedObjective,
  currentDate,
}: SonnetExtractionPromptInput): string => {
  return `
Extract information per the specified objective.

Focus on evidence-grounded findings. Quote relevant passages.

---

Extraction objective: "${extractionObjective}"

Research context: "${focusedObjective}"

Current date: ${currentDate}
`;
};
```

**Why Sonnet:**
- Fast, capable extraction
- Opus already determined what to focus on
- Fresh context per doc (tool container pattern)

**Crawl support:**
- Uses existing `fetchFullTextContentsWithOptions()` with crawl options from Opus Assessment
- Inherits liveCrawl, subpages, subpageTargets capabilities from targetedExtractionTool

---

## Stages to Deprecate

| Stage | Current Location | Replaced By |
|-------|-----------------|-------------|
| SQA Agent | `signalQualityAssessment/` | Opus Assessment on context |
| Content Analysis Agent | `contentAnalysis/` | Sonnet Extraction with per-doc objectives |
| Consolidation Agent | `researchConsolidation/` | Opus handles in synthesis |
| Multiple Auto Searches | `exaSearch/executor.ts` | Single Deep Search call |
| Manual URL Dedup | `researchOrchestrator.ts` | Deep Search handles internally |
| targetedExtractionTool | `tools/targetedExtractionTool/` | Sonnet Extraction inside pipeline |

---

## Implementation Checklist

### Phase 1: Completed ✓
- [x] Query generation model upgrade (Haiku → Opus)
- [x] Search type simplified to `auto`
- [x] Removed deprecated `useAutoprompt`
- [x] Added `includeText`/`excludeText` support
- [x] Explicit content opt-out in search
- [x] Query generation schema/prompt for auto search

### Phase 2: Pending

**Query Generation:**
- [ ] Update schema for Deep Search (mainQuery + additionalQueries)
- [ ] Update prompt for Deep Search

**Exa Client:**
- [ ] Add `ExaDeepSearchConfig` and `ExaDeepSearchHit` types
- [ ] Implement `searchDeep()` function

**Opus Assessment Agent (NEW):**
- [ ] Create `opusAssessment/types.ts`
- [ ] Create `opusAssessment/schema.ts`
- [ ] Create `opusAssessment/prompt.ts`
- [ ] Create `opusAssessment/agent.ts`

**Sonnet Extraction Agent (NEW):**
- [ ] Create `sonnetExtraction/types.ts`
- [ ] Create `sonnetExtraction/schema.ts`
- [ ] Create `sonnetExtraction/prompt.ts`
- [ ] Create `sonnetExtraction/agent.ts`
- [ ] Integrate crawl options from Opus Assessment

**Orchestrator:**
- [ ] Update to new pipeline flow
- [ ] Remove SQA, Content Analysis, Consolidation stages
- [ ] Add Deep Search stage
- [ ] Add Opus Assessment stage
- [ ] Add Selective Extraction stage

**Final Synthesis:**
- [ ] Update input format (extractions + context summaries)

**Primary Agent:**
- [ ] Remove targetedExtractionTool from `route.ts`
- [ ] Refactor `systemPrompt.ts` for new architecture
- [ ] Update `directory-structure.md`

**Cleanup:**
- [ ] Deprecate `signalQualityAssessment/`
- [ ] Deprecate `contentAnalysis/`
- [ ] Deprecate `researchConsolidation/`
- [ ] Deprecate `targetedExtractionTool/`

**Testing:**
- [ ] End-to-end pipeline test

---

## Architecture Comparison

### Before (Current)
```
Primary Agent:
├── thinkTool
├── executeResearchPlanTool
│   └── Per objective:
│       ├── Query Gen (Opus) → N queries
│       ├── N × Exa auto search
│       ├── Dedup (our code)
│       ├── Full Text Fetch (all URLs)
│       ├── Y × SQA (Gemini) — reads full text
│       ├── Y × Content Analysis (Gemini) — reads full text again
│       ├── Y × Consolidation (Gemini) — compresses
│       └── Synthesis (Haiku)
└── targetedExtractionTool (separate depth calls)
    └── Primary agent decides crawl options

Issues:
- Two-tool workflow for breadth vs depth
- Multiple Exa API calls per objective
- Full text fetched for all docs before assessment
- 3 Gemini calls per doc (SQA + Analysis + Consolidation)
- No cross-document awareness
- Small models at critical decision points
- Crawl decisions at wrong level (primary agent lacks full context)
```

### After (New)
```
Primary Agent:
├── thinkTool
└── executeResearchPlanTool (comprehensive)
    └── Per objective:
        ├── Query Gen (Opus) → mainQuery + additionalQueries
        ├── 1 × Exa Deep Search
        │   └── Returns: ranked results with context summaries
        ├── Opus Assessment — reads all contexts, decides per-doc:
        │   └── action, extractionObjective, crawlOptions
        ├── Selective: Fetch full text only for "extract" docs
        ├── Sonnet Extraction — per doc with Opus's objective + crawl
        └── Opus Synthesis

Benefits:
- Single tool handles breadth + depth
- Single Exa call with query expansion + dedup built-in
- Context summaries for efficient assessment
- Smart model sees whole landscape
- Per-doc extraction objectives
- Crawl decisions with full context awareness
- Full text only where needed
- Simpler pipeline, fewer failure points
- Simpler primary agent responsibilities
```

---

## Summary

**Core architectural shift:**
1. Let Opus direct the research process strategically, rather than processing documents mechanically through fixed stages.
2. Consolidate breadth and depth into one tool, moving crawl intelligence inside the pipeline where it has full context.

**Key insight:** Deep Search provides query-aware context summaries that enable efficient assessment. Opus can read all contexts, make cross-document comparisons, create specific extraction objectives, and decide crawl strategies. This mirrors how a skilled researcher works — skim everything, go deep on what matters.

**Primary agent simplification:** From orchestrating two tools (breadth + depth) to crafting good objectives for one comprehensive research tool.

**Next step:** Implement pending changes, starting with query generation updates for Deep Search.
