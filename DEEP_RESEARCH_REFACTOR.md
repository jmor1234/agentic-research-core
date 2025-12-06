# Deep Agentic Research System — Refactor Plan

> **Prerequisites**: Read `AGENTIC_FIRST_PRINCIPLES.md` in this directory first. It covers the foundational principles (context is finite, agent loop, tool design, state persistence, verification, simplicity) that inform every decision in this document.

---

## The Goal

Build the most effective **deep agentic research** system possible.

**What deep agentic research means:**
- Extended, iterative, reasoning-integrated research
- 20-100+ queries per research session
- 10-30+ minutes of active research per objective
- Dynamically adjusting hypotheses as new information surfaces
- Mission-critical for science, business, and complex problem-solving

This is NOT simple fact lookup or documentation retrieval. This is an agent that researches like a skilled human researcher — exploring, filtering, analyzing, synthesizing, iterating.

---

## The Technology Stack

### Primary Agent: Opus 4.5

The most capable reasoning model available. Required for:
- Strategic decomposition of research problems
- Maintaining coherence across extended research arcs
- Dynamic judgment about what matters and what to explore next

### Web Layer: Exa API

**Why Exa specifically:**

Exa is fundamentally different from traditional search APIs (Brave, Google, etc.).

Traditional search = **keyword matching**. The index matches terms in your query to terms in documents.

Exa = **embedding-based semantic search**. Documents are preprocessed into neural embeddings that capture meaning — arguments, relationships, concepts — not just words.

**What this enables:**
- Complex semantic queries that keyword search can't handle
- "Find me research that argues X leads to Y" actually works
- Negation, nuance, and conceptual relationships are understood

**Key Exa features we use:**
- `neural` search type — semantic/embedding-based retrieval
- `keyword` search type — traditional term matching (still useful for precise terms)
- `deep` search type — **NEW** (Nov 2025), critical for our refactor
- Full text retrieval in markdown format
- Rate-limited batched content fetching

---

## The Critical Insight: Tool Containers

**The context rot problem:**

The primary agent (Opus) accumulates context with each iteration. Over a long research session, this context can "rot" — filling with intermediate results, prior searches, and noise that degrades reasoning quality.

**The solution:**

Each tool call is a **fresh context container**. The tool:
1. Receives input (objective, parameters)
2. Does work (potentially extensive)
3. Returns result (compressed, relevant)
4. Context is cleared

**The implication:**

The bottleneck for context rot is the primary agent, NOT the tools. Tools can afford to:
- Do more internal work
- Use intelligent models without iterative degradation
- Process large amounts of information internally
- Return only what matters

This is why we can put Opus INSIDE a tool — it gets fresh context per call, doesn't accumulate rot.

---

## Current Architecture (What Exists)

### Primary Agent Flow
```
User query
    ↓
Primary Opus → decomposes into research objectives
    ↓
Calls executeResearchPlanTool (can run N objectives in parallel)
    ↓
Receives synthesized reports
    ↓
Primary Opus as final QA → verifies quality, responds to user
```

### Research Orchestrator Pipeline (8 stages per objective)

```
Stage 1: Query Generation (Claude Haiku 4.5)
├── Input: Objective, focus areas, key entities
├── Output: Keyword queries + Neural queries
└── Note: Generates both types for comprehensive coverage

Stage 2: Exa Search (API calls)
├── Executes each query with appropriate type (keyword/neural)
├── Rate-limited at 12.5 QPS (80ms spacing)
└── Returns 50-100 search hits (URLs + metadata)

Stage 3: URL Deduplication (deterministic)
├── Canonicalizes URLs (lowercase, remove tracking params)
├── Deduplicates to unique URLs
└── Output: 20-30 unique URLs

Stage 4: Full Text Fetch (Exa API)
├── Batch retrieves full markdown content
├── Single API call for all URLs
└── Output: Full document text per URL

Stage 5: Signal Quality Assessment (Gemini 2.5 Flash-Lite)
├── CRITICAL: Judges on FULL TEXT, not snippets
├── Binary decision: high-signal / low-signal
├── Drops 70-80% of documents as irrelevant
└── This is the gate — false negatives are unrecoverable

Stage 6: Content Analysis (Gemini 2.5 Flash-Lite)
├── Extracts structured findings + evidence
├── Only runs on documents that passed SQA
├── Parallel execution, batched
└── Output: Findings per document

Stage 7: Research Consolidation (Gemini 2.5 Flash-Lite)
├── Removes redundancy across documents
├── Extracts unique contributions only
└── Output: Compressed essential findings

Stage 8: Final Synthesis (Claude Haiku 4.5)
├── Generates markdown report with inline citations
├── Map-reduce for large document sets (>15 docs)
└── Output: Final report returned to primary agent
```

**Compression ratio**: 50-100 URLs → 1 coherent report (50-100× semantic compression)

---

## The Core Question

**Is this 8-stage pipeline with small models the most effective design?**

### The Current Design Philosophy
- Many stages, each well-defined
- Small/fast models (Gemini Flash-Lite, Haiku) for pipeline work
- Parallel execution for speed
- Cost-optimized

### The Concern
- Small models make judgment calls at critical stages
- **SQA** decides what survives — false negatives are unrecoverable
- **Content Analysis** decides what matters — requires real judgment
- Signal may be lost before any smart model sees it

### The Alternative Hypothesis
Fewer stages with smarter models might produce better results, even if slower/more expensive.

---

## Step-by-Step Evaluation: What to Keep vs Change

### ✅ KEEP: Primary Agent Objective Decomposition

**What it does**: Primary Opus creates clear, contained research objectives.

**Why keep it**:
- Forces the smartest model to do strategic thinking
- The act of articulating objectives IS the high-level reasoning
- Each objective gets fresh tool context
- Enables parallel and iterative research
- Primary agent maintains coherence across the entire research arc

**This is correct and should not change.**

### ✅ KEEP: URL Deduplication

**What it does**: Deterministic canonicalization and deduplication of URLs.

**Why keep it**:
- Purely mechanical — no intelligence needed
- Multiple queries naturally return overlapping results
- Ensures each unique URL is processed once
- No signal loss possible

**This is correct and should not change.**

### ✅ KEEP: Tool Container Architecture

**What it does**: Each tool call gets fresh context.

**Why keep it**:
- Solves context rot problem
- Enables internal complexity without polluting primary agent
- Allows smart models inside tools

**This is correct and should not change.**

### ⚠️ CHANGE: Query Generation → Opus

**Current**: Claude Haiku 4.5

**Problem**: Query quality is the highest-leverage point in the entire pipeline.

Bad queries → Bad results → No downstream processing can fix it

With Exa's neural search, query crafting can leverage semantic understanding — but only if the model is intelligent enough to reason strategically about what queries will surface relevant information.

**Change to**: Opus 4.5 (tool-contained, fresh context)

**Why Opus**:
- Queries dictate the ceiling of result quality
- Neural queries especially benefit from strategic reasoning
- Opus can reason about what semantic relationships to search for
- Cost is justified by leverage

### ⚠️ CHANGE: Integrate Exa Deep Search

**What Deep Search is** (released November 2025):

A new search type specifically designed for research tasks:

1. **Query expansion** — Send one query, Exa creates variations automatically. OR provide your own variations via `additionalQueries` parameter.

2. **Parallel search** — All query variations searched simultaneously.

3. **Smart ranking** — Results combined and deduplicated across all queries.

4. **Context summaries** — Each result gets a detailed, query-aware summary in the `context` field.

**Critical details about the `context` field:**

- **Query-aware**: Summaries are relevant to your search query, not generic page descriptions
- **Comprehensive**: 10,000+ characters recommended, no limit works best
- **Influenced by queries**: Custom `additionalQueries` guide what aspects are explored
- Returns BOTH full text AND context summary

**From Exa docs:**
> "For best results, consider having a good LLM model (like GPT-5 or Claude 4.5 Sonnet) generate the query variations for you."

**This aligns perfectly with our Opus query generation upgrade.**

**Implementation approach:**
```
Opus generates strategic main query + additionalQueries
    ↓
Exa Deep search with additionalQueries parameter
    ↓
Returns results with:
  - Full text (text field)
  - Query-aware context summaries (context field)
```

### ❓ EXPLORE: Can Deep Search Replace SQA + Content Analysis?

**The hypothesis:**

If Opus crafts strategic, objective-focused queries, and those queries go to Deep search, then Exa returns context summaries that are already objective-aware.

**What this could collapse:**
- Query gen + Search + Dedup + Fetch → One Deep search call
- SQA → Context is query-aware (irrelevant results have weak context)
- Content Analysis → Context summaries already extract relevant info

**Current 8 stages → Potential 3 stages:**
```
Opus (tool-contained) → crafts strategic queries
    ↓
Exa Deep search → results + query-aware context
    ↓
Opus (tool-contained) → synthesizes from context
```

**Open question**: Are Exa's context summaries GOOD ENOUGH to replace dedicated Opus analysis?

**This requires empirical testing.** We may find:
- Deep search context is sufficient → Major simplification
- Deep search context is insufficient → Keep filtering/analysis, but upgrade models

---

## The Proposed Architecture

### Option A: Maximum Simplification (if Deep search context is sufficient)

```
Primary Opus
├── Creates research objective(s)
├── Can run multiple in parallel
│
└── Calls researchTool per objective
    │
    └── Tool Container (fresh context)
        │
        ├── Opus: Crafts strategic queries
        │   ├── Main query focused on objective
        │   ├── additionalQueries for coverage
        │   └── Flags if Deep search appropriate
        │
        ├── Exa Deep Search
        │   ├── Query expansion + parallel search
        │   ├── Smart ranking + dedup
        │   └── Returns results + context summaries
        │
        ├── Opus: Synthesizes from context
        │   ├── Uses query-aware summaries
        │   ├── Can verify against full text if needed
        │   └── Generates report with citations
        │
        └── Returns context-efficient report
│
Primary Opus
├── Receives reports from all objectives
├── Final QA — verifies quality
├── Iterates if needed
└── Responds to user
```

### Option B: Keep Filtering, Upgrade Models (if Deep search context insufficient)

```
Same as above, but after Deep search:
│
├── Opus: Filters results (replaces Gemini SQA)
│   └── Smarter judgment on relevance
│
├── Opus: Analyzes high-signal docs (replaces Gemini Analysis)
│   └── Extracts objective-specific findings
│
└── Opus: Synthesizes
```

### Decision Criteria

Run comparative tests:
1. Same research task, current pipeline vs. simplified pipeline
2. Measure: Did we find the right information? Miss anything?
3. Measure: Quality of final output
4. Measure: Cost and latency

Choose architecture based on empirical results.

---

## Implementation Phases

### Phase 1: Query Generation Upgrade
1. Change query generation agent from Haiku to Opus
2. Update prompts to leverage Opus reasoning capability
3. Implement `additionalQueries` generation for Deep search
4. Add flag for when Deep search is appropriate vs. standard neural/keyword
5. Test query quality improvement

### Phase 2: Exa Deep Search Integration
1. Add `type: 'deep'` support to Exa client
2. Implement `additionalQueries` parameter passing
3. Parse and store `context` field from response
4. Update types for Deep search response structure
5. Test Deep search vs. current search approach

### Phase 3: Pipeline Simplification Testing
1. Build simplified pipeline (Deep search + Opus synthesis)
2. Run comparative tests against current 8-stage pipeline
3. Measure: Quality, signal preservation, cost, latency
4. Determine if SQA/Analysis stages are still necessary

### Phase 4: Final Architecture
Based on Phase 3 results:
- If Deep search quality sufficient → Deploy simplified pipeline
- If filtering still needed → Upgrade SQA/Analysis to Opus/Sonnet
- Finalize and document architecture

---

## Key Metrics for Validation

| Metric | What It Measures |
|--------|------------------|
| Research quality | Did we find the right information? |
| Signal preservation | Did we lose relevant documents/findings? |
| False negative rate | How often does filtering drop relevant docs? |
| Token efficiency | Total tokens consumed per research task |
| Cost (USD) | Total cost per research task |
| Latency | Time to complete research |
| Consistency | Same query produces reliable results |

---

## Summary

### The Core Insight
The current pipeline may be over-optimized for cost/speed at the expense of judgment quality. Small models at critical decision points (SQA, Content Analysis) may lose signal that smarter models would preserve.

### Confirmed Changes
1. **Query generation → Opus** — Highest-leverage decision point
2. **Integrate Exa Deep search** — Query-aware context summaries, built for research

### Key Questions to Resolve (via testing)
1. Can Deep search context replace SQA + Content Analysis?
2. What's the right balance of pipeline stages vs. model intelligence?

### Guiding Principle
Only add complexity that produces clear, measurable improvement. Start with the simplest design that could work, validate empirically, then optimize.

---

## Reference Files

- `AGENTIC_FIRST_PRINCIPLES.md` — Foundational principles
- `PROJECT_OVERVIEW.md` — Full system architecture
- `app/api/chat/directory-structure.md` — Backend file structure
- `app/api/chat/tools/researchOrchestratorTool/` — Current pipeline implementation
