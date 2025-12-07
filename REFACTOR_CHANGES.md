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

## Phase 2: Architecture Overhaul (Deep Search + Opus Assessment)

### The Core Insight

The current pipeline has structural inefficiencies:
- **SQA + Content Analysis both read full text** — Two LLM calls, same input, related judgment
- **Per-document processing in isolation** — No cross-document awareness
- **Small models at critical decision points** — Gemini Flash-Lite makes judgment calls where signal can be lost

### The New Architecture

**Old Pipeline:**
```
Query Gen (Opus) → N × Exa auto search → Dedup → Full Text Fetch → SQA → Content Analysis → Consolidation → Synthesis
```

**New Pipeline:**
```
Query Gen (Opus) → 1 × Exa Deep Search → Opus Assessment → Selective Full Text + Sonnet Extraction → Opus Synthesis
```

**Key Principles:**
1. **Smart model sees everything** — Opus reads all context summaries, makes strategic decisions
2. **Selective investment** — Only fetch full text for docs worth deep extraction
3. **Per-doc objectives** — Opus creates specific extraction focus for each doc
4. **Simpler pipeline** — Fewer stages, cleaner flow, mirrors human research workflow

---

## Pending Changes: Query Generation for Deep Search

### Schema Changes

**File:** `queryGeneration/schema.ts`

**Before:**
```typescript
{
  queryStrategyRationale: string,
  queries: [
    { query: string, includeText?: string, excludeText?: string }
  ]
}
```

**After:**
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

---

### Prompt Changes

**File:** `queryGeneration/prompt.ts`

**New prompt:**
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
- **Deep Search paradigm** — Main query + variations, not flat list

---

## Pending Changes: Exa Client Deep Search Support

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

---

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

## Pending Changes: New Pipeline Stages

### Opus Assessment Phase (NEW)

**Purpose:** Opus reads all context summaries, makes strategic decisions about each document.

**Input:**
- All Deep Search results with context summaries
- Original research objective + focus areas + key entities

**Output per document:**
```typescript
{
  url: string;
  action: 'extract' | 'skip';
  extractionObjective?: string;  // Specific focus for Sonnet extraction
}
```

**Why this matters:**
- Opus sees the **whole landscape** — can compare docs, spot redundancy
- Creates **per-doc extraction objectives** — not generic "extract findings" but specific focus
- **Cross-document awareness** enables strategic resource allocation

---

### Selective Extraction Phase (NEW)

**Purpose:** For docs Opus marks as "extract", fetch full text and run Sonnet extraction with specific objective.

**Flow:**
1. Fetch full text for selected docs via existing `fetchFullTextContents()`
2. Sonnet sub-agent per doc with Opus's extraction objective
3. Return focused extractions

**Why Sonnet:**
- Fast, capable extraction
- Opus already determined what to focus on
- Fresh context per doc (tool container pattern)

---

### Opus Synthesis Phase (UPDATED)

**Input:**
- Extractions from Sonnet sub-agents
- Context summaries from docs that didn't need full extraction
- Original research objective

**Output:**
- Final markdown report with citations

---

## Stages to Deprecate

| Stage | Current Location | Replaced By |
|-------|-----------------|-------------|
| SQA Agent | `signalQualityAssessment/` | Opus Assessment on context |
| Content Analysis Agent | `contentAnalysis/` | Sonnet extraction with per-doc objectives |
| Consolidation Agent | `researchConsolidation/` | Opus handles in synthesis |
| Multiple Auto Searches | `exaSearch/executor.ts` | Single Deep Search call |
| Manual URL Dedup | `researchOrchestrator.ts` | Deep Search handles internally |

---

## Implementation Checklist

### Phase 1: Completed
- [x] Query generation model upgrade (Haiku → Opus)
- [x] Search type simplified to `auto`
- [x] Removed deprecated `useAutoprompt`
- [x] Added `includeText`/`excludeText` support
- [x] Explicit content opt-out in search
- [x] Query generation schema/prompt for auto search

### Phase 2: Pending
- [ ] Update query generation schema for Deep Search (mainQuery + additionalQueries)
- [ ] Update query generation prompt for Deep Search
- [ ] Add `ExaDeepSearchConfig` and `ExaDeepSearchHit` types
- [ ] Implement `searchDeep()` function in Exa client
- [ ] Create Opus Assessment agent (schema, prompt, agent)
- [ ] Create Sonnet Extraction agent (schema, prompt, agent)
- [ ] Update orchestrator to use new pipeline flow
- [ ] Update synthesis to receive new input format
- [ ] Deprecate old SQA, Content Analysis, Consolidation agents
- [ ] Test end-to-end pipeline

---

## Architecture Comparison

### Before (Current)
```
Per objective:
├── Query Gen (Opus) → N queries
├── N × Exa auto search ($0.005 each)
├── Dedup (our code)
├── Full Text Fetch (all URLs)
├── Y × SQA (Gemini) — reads full text
├── Y × Content Analysis (Gemini) — reads full text again
├── Y × Consolidation (Gemini) — compresses
└── Synthesis (Haiku)

Issues:
- Multiple API calls
- Full text fetched for all docs
- 3 Gemini calls per doc (SQA + Analysis + Consolidation)
- No cross-document awareness
- Small models at critical decision points
```

### After (New)
```
Per objective:
├── Query Gen (Opus) → mainQuery + additionalQueries
├── 1 × Exa Deep Search ($0.015-0.075)
│   └── Returns: ranked results with context summaries
├── Opus Assessment — reads all contexts, outputs per-doc decisions
├── Selective: Fetch full text only for "extract" docs
├── Sonnet Extraction — per doc with specific objective from Opus
└── Opus Synthesis

Benefits:
- Single API call with query expansion + dedup built-in
- Context summaries for efficient assessment
- Smart model sees whole landscape
- Per-doc extraction objectives
- Full text only where needed
- Simpler pipeline, fewer failure points
```

---

## Summary

**Core architectural shift:** Let Opus direct the research process strategically, rather than processing documents mechanically through fixed stages.

**Key insight:** Deep Search provides query-aware context summaries that enable efficient assessment. Opus can read all contexts, make cross-document comparisons, and create specific extraction objectives. This mirrors how a skilled researcher works — skim everything, go deep on what matters.

**Next step:** Implement the pending changes, starting with query generation updates for Deep Search.
