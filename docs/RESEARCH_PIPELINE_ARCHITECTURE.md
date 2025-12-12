# Research Pipeline Architecture

A primary agent receives a user question. It doesn't research — it **crafts briefings**. A specialist tool executes the research independently and returns findings.

---

## The Briefing Pattern

The researcher tool is a **specialist with amnesia**. Each invocation starts from zero. No memory of previous calls.

**Implication:** The primary agent must write objectives as if briefing someone who knows nothing about the conversation. Briefing quality = research quality.

An objective contains:
- `focusedObjective`: What to understand/investigate, with context (the researcher has no background)
- `focusAreas`: Specific dimensions to explore
- `keyEntities`: Critical terms/names that must appear in results
- `timeContext`: Optional date bounds and recency requirements

Multiple objectives can run in parallel. They share nothing.

---

## The Pipeline

Each objective executes through up to six phases, with potential early termination:

```
Query Generation (Sonnet)
        ↓
   Deep Search (Exa)
        ↓
   Assessment (Opus)
        │
        ├─ context sufficient? ──→ Synthesis (Sonnet)  [early path]
        │
        ↓
  Selective Fetch
        ↓
  Extraction (Haiku)
        ↓
   Synthesis (Sonnet)
```

### Phase 1: Query Generation
**Model:** claude-sonnet-4-5-20250929

Transforms the research objective into search queries optimized for Exa's neural/semantic search.

**Output:**
- `mainQuery`: Primary semantic description of ideal documents
- `additionalQueries`: Up to 5 complementary angles (max 6 total)
- `includeText` / `excludeText`: Optional content filters

### Phase 2: Deep Search
**Service:** Exa API (`type: 'deep'`)

Executes all queries. Returns 10 results with a **single response-level context string** containing query-aware summaries for all results.

**Critical:** Context is NOT per-result. It's one combined string:
```
"Title: X\nURL: ...\nSummary: ...\n\nTitle: Y\nURL: ...\nSummary: ..."
```

This context string flows to Assessment and Synthesis unchanged.

### Phase 3: Assessment
**Model:** claude-opus-4-5-20251101

Sees all search results + the context string. Makes a key determination:

**Context Sufficiency Check:** Do the summaries already answer the objective?

- If `sufficient=true` → **Early termination**: Skip fetch/extraction, go directly to synthesis
- If `sufficient=false` → Proceed with document-level assessment

**Document-level decisions** (when extraction needed):

1. **Extract or Skip?**
   - Extract: Fetch full text, run targeted extraction
   - Skip: Use context-only (still included in synthesis)

2. **If extracting, what's the objective?**
   - Writes an `extractionObjective` — specific guidance for extraction

**Key insight:** Skip ≠ exclude. Skipped documents contribute via the context string. Assessment optimizes depth vs breadth allocation.

### Phase 4: Selective Fetch
Retrieves full text only for documents marked `extract`. Optional crawl options (liveCrawl, subpages) for documentation sites.

### Phase 5: Extraction
**Model:** claude-haiku-4-5-20251001

Parallel extraction with 50 max concurrency. Each extraction is **completely isolated**.

**Critical:** The extraction agent sees ONLY:
- The document's full text
- The `extractionObjective` from Assessment

It does NOT see:
- The original research objective
- Other documents
- The context string
- Assessment rationale

The `extractionObjective` must be **self-contained**. This is the entire briefing.

**Output per document:**
- `findings[]`: Insights with quoted evidence and relevance scores
- `summary`: Brief synthesis of the document's contribution

### Phase 6: Synthesis
**Model:** claude-sonnet-4-5-20250929

Receives heterogeneous input:
- **Extracted documents:** Full findings with evidence (depth)
- **Context string:** Combined summaries for ALL results (breadth)

**Prompt adapts to input shape:**

- **Context-only (early termination):** Framing explains summaries are sufficient — no deeper extraction was needed.
- **Full extraction:** Framing describes two source types and instructs to prioritize extracted findings as primary evidence.

Generates the final markdown report with inline citations `[Title](URL)`.

---

## Data Flow

```
                                    ┌─────────────────────────┐
                                    │   Research Objective    │
                                    └───────────┬─────────────┘
                                                │
                                                ▼
                              ┌─────────────────────────────────┐
                              │    Query Generation (Sonnet)    │
                              └───────────────┬─────────────────┘
                                              │
                            mainQuery + additionalQueries
                                              │
                                              ▼
                              ┌─────────────────────────────────┐
                              │       Deep Search (Exa)         │
                              └───────────────┬─────────────────┘
                                              │
                      results[] + context (single string)
                                              │
                         ┌────────────────────┴────────────────────┐
                         │                                         │
                         ▼                                         │
          ┌─────────────────────────────────┐                      │
          │       Assessment (Opus)         │                      │
          │  sees: results + context        │                      │
          │  decides: context sufficient?   │                      │
          └───────────────┬─────────────────┘                      │
                          │                                        │
                          │                                        │
           ┌──────────────┴──────────────┐                         │
           │                             │                         │
    [context sufficient]          [extraction needed]              │
           │                             │                         │
           │              ┌──────────────┴──────────────┐          │
           │              │                             │          │
           │        [extract docs]               [skip docs]       │
           │              │                             │          │
           │              ▼                             │          │
           │    ┌─────────────────┐                     │          │
           │    │  Selective Fetch │                     │          │
           │    └────────┬────────┘                     │          │
           │             │                              │          │
           │      fullText per doc                      │          │
           │             │                              │          │
           │             ▼                              │          │
           │    ┌─────────────────┐                     │          │
           │    │ Extraction      │                     │          │
           │    │ (Haiku x50)     │                     │          │
           │    └────────┬────────┘                     │          │
           │             │                              │          │
           │      findings[] per doc                    │          │
           │             │                              │          │
           │             └──────────────┬───────────────┘          │
           │                            │                          │
           │                            ▼                          │
           │         ┌─────────────────────────────────┐           │
           └────────►│      Synthesis (Sonnet)         │◄──────────┘
                     │  sees:                          │   context string
                     │  - extracted docs (if any)      │
                     │  - context string (all summaries)│
                     └───────────────┬─────────────────┘
                                     │
                                     ▼
                              Final Markdown Report
```

---

## Model Selection Rationale

| Phase | Model | Why |
|-------|-------|-----|
| Query Generation | Sonnet | Balanced quality/cost for query formulation |
| Assessment | Opus | Critical judgment: extract/skip affects downstream quality |
| Extraction | Haiku | Parallelizable, cost-sensitive, 50 concurrent |
| Synthesis | Sonnet | Balanced quality/speed for final output |

**Cost structure:** Opus used once for critical assessment. Sonnet handles query gen + synthesis. Haiku handles volume.

---

## Invariants

Things that must always be true:

1. **Context flows unchanged.** The Exa response-level context string passes to Assessment and Synthesis without parsing or transformation.

2. **Extraction is isolated.** The Haiku agent sees only `fullText` + `extractionObjective`. Nothing else. If Assessment writes a bad objective, extraction fails.

3. **Skip ≠ exclude.** All documents contribute to synthesis. Extracted docs provide depth (findings). Skipped docs provide breadth (via context string).

4. **Objectives are complete briefings.** The researcher tool and each extraction call start from zero. All necessary context must be in the input.

5. **Parallel execution is independent.** Multiple objectives share nothing. Multiple extractions share nothing. Failures don't cascade.

6. **Early termination is valid.** If Assessment determines context is sufficient (or returns no document assessments), the pipeline skips fetch/extraction and proceeds directly to synthesis with context-only input.

---

## Agent Prompt Design Principles

Each agent in the pipeline is **isolated** — it has no knowledge of the broader system. Prompts must be designed accordingly.

**1. Prompt vs Schema separation:**
- **Prompt** = intent + contextual nuances needed to understand the mission
- **Schema** = output specifics (structure, field semantics)

They work in cohesion, not overlap. Don't repeat schema details in the prompt.

**2. No pipeline references:**

Agents don't know about other pipeline stages. Don't reference components they can't understand.

| Instead of | Say |
|------------|-----|
| "The extraction agent sees only X" | "X is the only guidance available" |
| "Still included in synthesis" | "Summary still contributes" or just describe depth vs breadth |
| "Assessment phase determined..." | "These summaries are sufficient" |

Describe **constraints and consequences**, not mechanisms.

**3. The amnesia pattern applies everywhere:**

Not just the researcher tool — every agent starts from zero. The `extractionObjective` must be self-contained. The synthesis prompt must include all context. Nothing is implicit.

**4. Concise over verbose:**

The agent is intelligent. Provide clear intent and critical context. Don't micromanage or over-explain. Say it once, clearly.

---

## Key Files

| Purpose | File |
|---------|------|
| Pipeline orchestration | `researchOrchestratorTool/researchOrchestrator.ts` |
| Query generation | `researchOrchestratorTool/queryGeneration/agent.ts` |
| Document assessment | `researchOrchestratorTool/opusAssessment/agent.ts` |
| Targeted extraction | `researchOrchestratorTool/sonnetExtraction/agent.ts` |
| Final synthesis | `researchOrchestratorTool/finalSynthesis/agent.ts` |
| Synthesis prompt | `researchOrchestratorTool/finalSynthesis/prompt.ts` |
| Exa API client | `researchOrchestratorTool/exaSearch/exaClient.ts` |
| Exa search config | `researchOrchestratorTool/exaSearch/config.ts` |
| Primary agent prompt | `app/api/chat/systemPrompt.ts` |
