# Research Pipeline Refactor — Confirmed Changes

This document tracks all changes made to the research pipeline and the rationale behind each.

---

## Completed Changes

### 1. Query Generation Model Upgrade

**File:** `queryGeneration/agent.ts`

**Change:** `claude-haiku-4-5-20251001` → `claude-opus-4-5-20251101`

**Why:**

Query quality is the highest-leverage point in the entire pipeline. Bad queries → bad results → no downstream processing can fix it.

Opus can:
- Think strategically about what semantic relationships to search for
- Describe the ideal document in rich detail
- Reason about what will surface relevant information

Haiku lacks this reasoning depth.

---

### 2. Search Type Simplified to `auto` Only

**Files:** `exaSearch/types.ts`, `exaSearch/exaClient.ts`, `exaSearch/executor.ts`

**Change:** `type: 'keyword' | 'neural'` → `type: 'auto'`

**Why:**

- `keyword` is deprecated
- `auto` uses Exa's reranker to intelligently route queries to the best search method
- Removes a decision point we don't need to make
- All queries now use `'auto'` — Exa handles the routing

**Code changes:**
```typescript
// Before
type: 'keyword' | 'neural'

// After
type: 'auto'
```

---

### 3. Removed `useAutoprompt` (Deprecated)

**Files:** `exaSearch/exaClient.ts`, `exaSearch/executor.ts`

**Change:** Removed `useAutoprompt` parameter entirely

**Why:**

From Exa docs (Oct 2025):
> "The use_autoprompt field has been deprecated and removed from all API responses across the entire platform. This field is no longer needed with current search improvements."

**Code changes:**
- Removed from `ExaSDKSearchOptions` interface
- Removed from `searchExa()` function signature
- Removed autoprompt logic from executor

---

### 4. Added `includeText` / `excludeText` Support

**Files:** `exaSearch/types.ts`, `exaSearch/exaClient.ts`, `exaSearch/executor.ts`

**Change:** Added optional precision filtering parameters

**Why:**

Exa allows layering exact text matching on top of semantic search:
- `includeText`: Term that MUST appear in results (up to 5 words)
- `excludeText`: Term that MUST NOT appear in results (up to 5 words)

This enables the layered approach:
1. **Semantic base** — Rich query describes ideal document
2. **Precision filter** — Exact terms for jargon, proper nouns, noise filtering

**Code changes:**
```typescript
// ExaSearchConfig now includes:
includeText?: string;
excludeText?: string;

// searchExa() passes these to Exa SDK
if (config.includeText) sdkOptions.includeText = config.includeText;
if (config.excludeText) sdkOptions.excludeText = config.excludeText;
```

**Note:** These fields are wired through the types but not yet populated by query generation. That requires the prompt/schema rewrite (pending).

---

### 5. Explicit Content Opt-Out in Search

**File:** `exaSearch/exaClient.ts`

**Change:** Added `text: false` to search options

**Why:**

From Exa docs (Oct 2025):
> "Search operations in the SDKs now include page contents by default... You can opt out if you need faster searches without content."

Our pipeline:
1. **Search** → URLs only (fast, no content)
2. **Deduplicate** → Remove duplicate URLs
3. **getContents** → Fetch text for unique URLs only

Without `text: false`, we'd fetch content for duplicates we'll discard — wasted bandwidth and cost.

**Code changes:**
```typescript
const sdkOptions: ExaSDKSearchOptions = {
  numResults: config.numResults,
  type: config.type,
  text: false,  // Opt out — fetch content after dedup
};
```

The subsequent `fetchFullTextContents()` call explicitly uses `{ text: true }`.

---

### 6. Query Generation Schema Rewrite

**File:** `queryGeneration/schema.ts`

**Change:** Two separate string arrays → unified query objects with filters

**Before:**
```typescript
{
  queryStrategyRationale: string,
  keywordQueries: string[],
  neuralQueries: string[]
}
```

**After:**
```typescript
{
  queryStrategyRationale: string,
  queries: [
    {
      query: string,
      includeText?: string,
      excludeText?: string
    }
  ]
}
```

**Why:**

1. **Unified structure** — No artificial keyword/neural split (Exa's `auto` handles routing)
2. **Per-query filters** — Each query can carry its own precision filters
3. **Schema as contract** — Descriptions carry semantic meaning; Opus reads these to understand what to generate

**Schema descriptions convey intent:**
- `query`: "Rich semantic description of the ideal document to find"
- `includeText`: "Specific term that MUST appear... for jargon, proper nouns, technical terms"
- `excludeText`: "Term that MUST NOT appear... to filter noise"

---

### 7. Query Generation Prompt Rewrite

**File:** `queryGeneration/prompt.ts`

**Change:** Prescriptive keyword/neural instructions → concise semantic paradigm guidance

**Why:**

**Separation of concerns:**
- **Prompt = global intent** (what to generate)
- **Schema = contract** (exact shape and semantic meaning)

The prompt should NOT repeat schema field descriptions. It should convey:
1. The paradigm shift: describe ideal documents, not keywords
2. What's handled elsewhere (categories, dates)
3. The input context
4. Strategic filter guidance (when to use includeText/excludeText)

**Filter guidance added:**
```
Precision filters (includeText/excludeText) are optional. Use them when:
- A specific term is critical and semantic matching alone might miss it
- You need to filter out a common noise pattern

Most queries won't need filters. The semantic description does the heavy lifting.
```

This sets the right expectation: filters are precision tools, not defaults. The schema describes *what* they are; the prompt hints at *when* to use them.

**Principles applied:**
- Trust Opus to decide quantity and coverage
- Don't micromanage — provide clear intent, let the model operate autonomously
- Concise over verbose

---

### 8. Executor Update for New Query Structure

**File:** `exaSearch/executor.ts`

**Change:** Handle new query structure, pass filters to Exa

**Before:**
```typescript
generatedQueries: { keywordQueries: string[]; neuralQueries: string[] }
```

**After:**
```typescript
generatedQueries: { queries: Array<{ query: string; includeText?: string; excludeText?: string }> }
```

**Why:**

- Single iteration over unified query array
- Each query's `includeText`/`excludeText` flows through to `ExaSearchConfig`
- Cleaner logging (no keyword/neural distinction)

---

## Implementation Checklist

- [x] Update query generation agent from Haiku to Opus
- [x] Simplify search type to `auto` only
- [x] Remove deprecated `useAutoprompt`
- [x] Add `includeText`/`excludeText` to types and client
- [x] Add `text: false` to search (opt out of default content)
- [x] Rewrite query generation schema for new structure
- [x] Rewrite query generation prompt for semantic approach
- [x] Update executor to handle new query structure
- [ ] Test and validate query quality improvement
- [ ] Enhance SQA (Signal Quality Assessment)
- [ ] Enhance Content Analysis

---

## Next Steps (Pick Up Here)

### Step 1: Test Query Generation Changes

**Goal:** Validate that Opus generates rich semantic queries with appropriate filter usage.

**How:**
1. Run the app locally
2. Execute a research query (e.g., "Research the impact of transformer architecture on drug discovery")
3. Check console output for generated queries

**What to look for:**
- Queries are rich descriptions (not keyword-style)
- Filters used sparingly and strategically
- Pipeline executes without errors

### Step 2: Evaluate Result Quality

**Questions to answer:**
- Did we find relevant information?
- Are the URLs high-signal?
- Any obvious gaps or missed content?

### Step 3: Enhance SQA (Signal Quality Assessment)

**Current state:** Gemini 2.5 Flash-Lite makes binary high-signal/low-signal decisions on full text.

**Problem:** False negatives are unrecoverable. Small model may drop relevant content.

**Files:**
- `signalQualityAssessment/agent.ts`
- `signalQualityAssessment/prompt.ts`

**Approach:** TBD based on testing — likely model upgrade and/or prompt refinement.

### Step 4: Enhance Content Analysis

**Current state:** Gemini 2.5 Flash-Lite extracts findings + evidence from high-signal documents.

**Problem:** Requires real judgment about what matters. Small model may miss nuance.

**Files:**
- `contentAnalysis/agent.ts`
- `contentAnalysis/prompt.ts`

**Approach:** TBD based on testing — likely model upgrade and/or prompt refinement.

### Step 5: Assess Research Consolidation

**Current state:** Gemini 2.5 Flash-Lite removes redundancy across documents, extracts unique contributions.

**Problem:** Deciding what's redundant vs. what's a unique contribution requires judgment.

**Files:**
- `researchConsolidation/agent.ts`
- `researchConsolidation/prompt.ts`

**Assess:** Is signal being lost here? Are unique insights being merged away?

### Step 6: Assess Final Synthesis

**Current state:** Claude Haiku 4.5 generates final markdown report with inline citations.

**Problem:** Synthesis quality depends on model's ability to weave findings coherently.

**Files:**
- `finalSynthesis/agent.ts`
- `finalSynthesis/prompt.ts`

**Assess:** Is the final report coherent? Are citations accurate? Any gaps?

### Step 7: Assess Final Synthesis Reducer

**Current state:** Map-reduce pattern for large document sets (>15 docs).

**Files:**
- `finalSynthesisReducer/agent.ts`

**Assess:** How does quality hold up when reducer kicks in? Any signal loss in merging?

---

## Pipeline Stage Summary

| Stage | Current Model | Risk Level |
|-------|--------------|------------|
| Query Generation | Opus 4.5 | ✅ Upgraded |
| SQA | Gemini Flash-Lite | ⚠️ High (false negatives unrecoverable) |
| Content Analysis | Gemini Flash-Lite | ⚠️ High (judgment required) |
| Consolidation | Gemini Flash-Lite | ⚠️ Medium (redundancy decisions) |
| Final Synthesis | Haiku 4.5 | 🔍 Assess |
| Synthesis Reducer | Haiku 4.5 | 🔍 Assess |

---

## Summary of Current State

**Completed:** Query generation refactor (Opus + semantic paradigm + precision filters)

**Ready to test:** Run a research query to validate changes

**Next phase:** SQA and Content Analysis enhancements
