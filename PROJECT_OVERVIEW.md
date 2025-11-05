# Project Overview (First Principles)

## What this system is
A cognitive architecture for knowledge work that transforms infinite information into relevant understanding. Not a search aggregator but a reasoning system that implements hierarchical attention management through distributed intelligence. The system doesn't try to be omniscient—it tries to be wise. Inputs flow through specialized cognitive tools; outputs emerge as streaming understanding.

## Request Lifecycle: Concrete Example

**User asks**: "What are the latest developments in quantum computing?"

### 1. Frontend Entry (`app/chat/thread-chat.tsx`)
- `useChat()` sends message to `/api/chat`
- `onData` callback waits for streaming parts (text, reasoning, data)

### 2. Route Entry (`app/api/chat/route.ts`)
- Checks context limits (100k hard cap via `tokenEconomics.getPersistentContextSize()`)
- Initializes 3-tier caching (tools → system prompt → conversation history)
- Wraps `streamText` with `createUIMessageStream` for progress streaming
- Injects stream writer into `TraceLogger` via AsyncLocalStorage

### 3. Primary Agent (Claude via AI SDK)
- Sees `systemPrompt` + tool schemas
- Plans research strategy
- Calls `executeResearchPlanTool` with structured input:
  - `focusedObjective`: "Latest quantum computing developments"
  - `focusAreas`: ["hardware advances", "algorithm breakthroughs", "commercial applications"]
  - `keyEntities`: ["quantum supremacy", "error correction", "qubit coherence"]
  - `recommendedCategories`: ["research paper", "company", "news"] (strings)
  - `rationale`: "Need comprehensive view across hardware, theory, and industry"

### 4. Coordination Layer (`tools/executeResearchPlanTool/executeResearchPlanTool.ts`)
- **Schema transformation** (external → internal):
  - Field rename: `timeConstraints` → `timeContext`
  - Type cast: `recommendedCategories` string[] → `EXA_CATEGORIES[]`
  - Creates `ResearchPlan` matching orchestrator's domain contract
- Spawns parallel orchestrators (`Promise.allSettled` for graceful degradation)
- Streams session/objective progress: `logger.emitSessionProgress()`, `logger.emitObjectiveProgress()`

### 5. Orchestrator Pipeline (`tools/researchOrchestratorTool/researchOrchestrator.ts`)

Per objective, executes 7 sequential phases:

#### Phase 1: Query Generation (`queryGeneration/agent.ts`)
- **What**: Claude generates 8-12 optimized search queries
- **Output**: `{ keywordQueries: [...], neuralQueries: [...] }`
- **Streaming**: `emitPhaseProgress('query-generation', { queries: [...] })` → UI shows query chips

#### Phase 2: Exa Search (`exaSearch/executor.ts` + `exaClient.ts`)
- **What**: Execute queries in parallel batches (rate-limited 12.5 QPS)
- **How**: Batches of 5 queries, 80ms spacing between calls
- **Output**: 50-100 search hits with URLs + metadata
- **Streaming**: 
  - `emitPhaseProgress('searching', { summary: 'queries→hits→unique', samples: [domains] })`
  - `emitCollectionUpdate('search_hits', { action: 'add', items: [...] })`

#### Phase 3: URL Canonicalization & Dedup (`researchOrchestrator.ts`)
- **What**: Normalize URLs (lowercase domains, remove tracking params, remove fragments)
- **Why**: Prevent duplicate fetches for same content
- **Output**: 20-30 unique URLs
- **Streaming**: `emitCollectionUpdate('unique_urls', { action: 'set', total, items: [...] })`

#### Phase 4: Full-Text Fetch (`exaSearch/exaClient.ts`)
- **What**: Batch `getContents()` for all unique URLs
- **How**: Single API call with all URLs (up to 100)
- **Output**: Full text content per URL
- **Streaming**: `emitCollectionUpdate('retrieved', { action: 'set', total, items: [...] })`

#### Phase 5: Signal Quality Assessment (`signalQualityAssessment/agent.ts`)
- **What**: Gemini 2.5 Flash judges relevance on **full text** (not snippets)
- **Decision**: Binary (high signal: true/false) + rationale
- **Output**: 5-10 high-signal documents (aggressive filter: ~70-80% dropped)
- **Streaming**: `emitCollectionUpdate('high_signal', { action: 'add', items: [...] })`

#### Phase 6: Content Analysis (`contentAnalysis/agent.ts`)
- **What**: Gemini extracts structured findings + evidence from high-signal docs
- **Output**: `{ findings: [...], evidence: [...], summary: string }` per doc
- **Concurrency**: 3 parallel calls, 500ms between batches
- **Streaming**: `emitPhaseProgress('analyzing', { subphase: 'analyzing', metrics: { analyzed: N } })`

#### Phase 7: Consolidation (`researchConsolidation/agent.ts`)
- **What**: Gemini removes redundancy across analyses
- **Why**: Many sources say similar things; extract unique contributions only
- **Output**: Minimal essential findings (brutal compression)
- **Streaming**: `emitPhaseProgress('consolidating', { subphase: 'consolidating', metrics: { consolidated: N } })`

#### Phase 8: Final Synthesis (`finalSynthesis/agent.ts`)
- **What**: Claude generates final Markdown report from consolidated findings
- **Format**: Narrative with inline citations `[Title](URL)`
- **Output**: `{ finalDocument: string }`
- **Sources**: `emitSources({ items: [{ url, title, favicon }] })` → populates Sources drawer

### 6. Report Consolidation (`executeResearchPlanTool.ts`)
- Merges reports from all parallel objectives
- Handles partial failures: lists failed objectives with error messages
- Emits final session status: `emitSessionProgress({ status: 'complete', completedObjectives: N })`

### 7. Streaming Response (`route.ts` → `createUIMessageStream`)
- **Text parts**: Stream as Claude generates (word-by-word)
- **Reasoning parts**: Stream separately (extended thinking, if available)
- **Data parts**: Real-time progress updates (session, objectives, phases, collections, sources)
- All flow through single stream to frontend via Server-Sent Events

### 8. UI Rendering (`app/chat/thread-chat.tsx` → `components/research-progress.tsx`)
- **onData callback** updates `ResearchState`:
  - Sessions (starting → active → complete)
  - Objectives (pending → active → complete)
  - Phases (query-generation → searching → analyzing → etc.)
  - Collections (queries, search hits, unique URLs, high signal docs)
  - Sources (curated for drawer)
- **ResearchProgress** renders Task-based pipeline:
  - Objective step: shows objective + chips (entities, focus areas, categories)
  - Query-generation: shows query chips
  - Searching: shows summary (queries→hits→unique) + sample domains
  - Progressive disclosure: "Details" view on demand
- **Message bubbles** render final text with inline citations

### 9. Persistence (`lib/thread-store.ts`)
- **Trigger**: `status === 'ready'` (streaming complete)
- **What**: Snapshot `UIMessage[]` to IndexedDB
- **Scope**: Only finalized exchanges (no partial streams)
- **Per thread**: Thread ID from URL params

### The Information Funnel

```
User Query
    ↓
10-15 generated queries
    ↓
50-100 search hits
    ↓
20-30 unique URLs
    ↓
20-30 full-text documents
    ↓
5-10 high-signal documents (SQA filter: ~70-80% dropped)
    ↓
5-10 analyzed documents (findings + evidence)
    ↓
1 consolidated document (redundancy removed)
    ↓
1 synthesized report (narrative + citations)
    ↓
Streamed answer to user
```

**Compression ratio**: 50-100 URLs → 1 coherent answer (50-100× semantic compression)

### Key Transformation Points

1. **External → Internal schema** (executeResearchPlanTool.ts:104-111)
   - LLM-friendly interface → strict domain contract
   
2. **Search hits → Full text** (exaSearch phase 2 → phase 4)
   - Discovery (metadata) → Content (full text for reasoning)
   
3. **Full text → High signal** (SQA phase)
   - Relevance filtering on full content (not snippets)
   - Binary decision: ~70-80% dropped
   
4. **Analyses → Consolidated** (Consolidation phase)
   - Redundancy removal across multiple sources
   - Extract unique contributions only
   
5. **Consolidated → Narrative** (Synthesis phase)
   - Structured findings → coherent report
   - Inline citations from canonicalized URLs

### Streaming Architecture Insight

Every long-running phase emits progress via `TraceLogger`:
- `emitPhaseProgress()`: Phase boundaries, subphase updates, metrics
- `emitCollectionUpdate()`: Incremental list updates (queries, URLs, docs)
- `emitSources()`: Curated sources for UI drawer

Stream writer injected via AsyncLocalStorage maintains context through async tool execution. UI never waits silently—every operation provides real-time feedback.

## The fundamental insight
In a world of infinite information, the scarce resource isn't data or even intelligence—it's **judgment about what matters**. This system solves the information-to-understanding gap by accepting that complete information is impossible and pursuing relevant understanding instead.

## Core invariants
- Everything streams: provider → state machine → UI.
- Visible reasoning: when supported, thinking is streamed separately from answer text.
- **Progressive research visibility**: long-running research operations stream real-time progress updates via typed data parts.
- Deterministic tools: tool interfaces are schema‑validated and side‑effects are explicit.
- Private tool outputs: tools inform decisions; the user sees only what's decision‑relevant (text/citations), not tool traces.
- Monotone persistence: only finalized exchanges are stored client‑side; partial streams aren't.
- Three‑tier caching: tool schemas, system prompts, and conversation history are cached at provider level for 60‑80% cost reduction and 2‑3x speed improvement.
- **No silent waiting**: brief, transient tool status and planning indicators provide micro‑feedback during in‑between steps.

## Layered architecture
- Engine (AI SDK v5): unifies providers, tool calling, and streaming; supports agentic controls (e.g., bounded steps).
- State/UI (AI SDK UI + React): `useChat()` orchestrates streaming state; AI Elements render typed parts (text, reasoning, files) and keep UX streaming‑safe. Research UI is Task‑based (pipeline by default, details on demand).
- **Streaming infrastructure**: `createUIMessageStream` wrapper enables real-time progress updates; AsyncLocalStorage maintains context through tool execution.
- Tools: domain actions invoked by the agent; inputs/outputs are Zod‑typed; logging captured per request; **progress emissions via TraceLogger's stream writer**. Phase updates can include compact UI metadata via `emitPhaseProgress(details)` – `summary` (queries→hits→unique), `samples` (small sets of domains/URLs), `queries` (chips), `subphase` and `metrics` for analyzing/consolidating. Large sets stream with `emitCollectionUpdate`; curated sources stream via `emitSources`. Inline citations in the final answer are rendered from the model's own markdown links.
- **Tool status UI**: transient `data-tool-status` events render as a lightweight `ToolStatus` card (think tool). A fallback planning indicator appears when streaming with no other active progress (200 ms deferred show, slide/fade transitions).

## Agentic principles
- Two‑world contract: stochastic planner, deterministic tools.
- Context is scarce; storage is cheap: push heavy lifting into tools; return only decision‑relevant bits.
- Tokens are compute: spend where they increase expected value; compress elsewhere.
- Affordances shape cognition: clear names, non‑overlapping scopes, and minimal, high‑impact tools.
- Multiple valid paths: evaluate outcomes over step trace; tolerate diverse successful strategies.
- Parallelism is capability: spawn independent objectives; cap sequential loops.
- Prompts are part of the program: system and tool descriptions steer behavior; keep them concise and policy‑focused.
- State and errors compound: design for resumability, idempotency, and instructive error surfaces.

## Cognitive architecture philosophy
- **Context scarcity as intelligence driver**: Limited context isn't a bug—it's the forcing function that creates strategic thinking. Like human working memory constraints drive abstract reasoning, context limits force the system to develop judgment, strategy, and prioritization.
- **Hierarchical attention management**: Each layer attends to patterns at its appropriate scale:
  - Tools attend to documents
  - Agents attend to findings
  - Orchestrator attends to strategy
  - System attends to goals
- **Extended cognition**: Tools aren't utilities but cognitive prostheses. Each extends a specific mental capacity:
  - executeResearchPlan: Broad attention and pattern detection
  - targetedExtraction: Focused attention and deep analysis
  - thinkTool: Metacognition, reflection, and insight tracking across research cycles
- **Information-theoretic pipeline**: Progressive reduction implements lossy compression with semantic preservation. Each stage recompresses information at higher abstraction levels—raw text→facts→findings→insights→understanding. This is Shannon's theory applied to meaning.
- **Emergent problem-solving**: The system solves problems no component could solve alone. Intelligence emerges from interaction patterns, not individual capabilities. The whole genuinely exceeds the sum of parts.
- **Cognitive diversity through parallelism**: Parallel research objectives avoid path dependence and confirmation bias. Like parallel constraint satisfaction in cognitive science, multiple interpretations compete until coherence emerges.

## The virtuous cycle
Better context preservation → More strategic thinking → Better research decomposition → More efficient tool use → Better context preservation. This creates compound improvements where each optimization amplifies others.

## Deliberate design omissions (anti-features)
- **No confidence scores**: Binary decisions avoid false precision. Relevance is threshold-based, not gradient.
- **No complex metrics**: Simplicity preserves clarity and maintainability.
- **No cross-objective state**: Independence enables true parallelism without race conditions.
- **No automatic consolidation**: Preserves human judgment at synthesis points.
- **No prescriptive prompts**: Minimal instructions respect model intelligence.

These aren't missing features—they're philosophical commitments to simplicity and determinism. What's NOT in the code is as important as what is.

## Caching architecture
- Provider‑level prompt caching (Anthropic): caches static context at 90% cost discount and 2‑3x speed improvement.
- Three‑tier strategy: tools (5m TTL) → system prompts (5m TTL for stable, fresh for dynamic) → conversation history (5m TTL).
- Tool order determinism: consistent schema ordering with cache breakpoint on final tool to cache entire toolset.
- System prompt split: stable instructions cached across sessions; only date/context marked fresh.
- History breakpoints: dynamic cache markers on conversation state, maintained across multi‑step agent loops.
- Real‑time cost tracking: USD calculations using actual provider pricing, session‑level accumulation.
- Thread‑aware accounting: backend aggregates tokens per thread (using the incoming request `id` as threadId) and also reports per‑run metrics.
- Cache correctness: cached token counts prefer provider metadata (`cache_read_input_tokens` + `cache_creation_input_tokens`) with fallback to `cachedInputTokens` only when metadata is absent, avoiding double‑counting.

## Data flow (high level)
1) User composes input (optionally with attachments or voice).
2) Frontend sends to `/api/chat`; backend streams response parts (text/reasoning) and may call tools.
3) **Real-time research progress** streams via data parts - objectives, phases, subphase metrics and collections. Pipeline includes a leading Objective step (full objective + chips for key entities, focus areas, categories). Query‑generation shows representative query chips; Searching shows summary chips (queries→hits→unique) and sample domains. Large lists stream in chunks; curated sources power the Sources drawer. Inline citations are rendered directly from markdown links.
4) React UI renders parts as they arrive; editing and branching are guarded during streaming.
5) On completion, a snapshot is persisted locally; users can edit/branch subsequent interactions.

## Tooling philosophy
Tools implement the extended mind thesis—they're not just utilities but extensions of cognitive capabilities:

- **Think**: Metacognition space for planning, reflection, and insight tracking across research cycles; streams status during thinking.
- **Targeted extraction**: Surgical focused attention for depth on specific sources; streams per-URL progress.
- **Research orchestrator**: Broad attention implementing breadth→filter→depth→distill→synthesize pipeline; streams multi-objective progress with phase visibility.

Each tool solves a specific cognitive limitation while preserving the primary agent's strategic oversight.

## Observability principles
- Per‑request tracing with sectioned, step‑indexed logs.
- Phase summaries include duration and compact stats.
- Never log raw long content; sample sparsely; prefer counts and sizes.
- Real‑time cache performance metrics: efficiency percentages, cost savings in USD, session‑level and thread‑level accumulation.
- Token economics visibility: 4-line console output per run:
  - Line 1: Total context and generation tokens
  - Line 2: **Persistent context tracking** with settled status (✓ settled | tools active, not updated)
  - Line 3: Cache breakdown (reads, fresh input, writes)
  - Line 4: Cost analysis with savings
- **Multi-layer context protection**: Defense-in-depth architecture prevents runaway context costs:
  - **Backend pre-request blocking**: HTTP 413 at 100k tokens (authoritative hard limit)
  - **Stream-time warnings**: Progressive alerts emitted at 70k (notice), 85k (warning), 95k (critical)
  - **Frontend estimation fallback**: Client-side token estimation provides refresh-resilient warnings
  - **Settled detection algorithm**: Distinguishes ephemeral tool results from persistent conversation by subtracting ~30% overhead during tool use; updates to exact size when settled (no tools active)
- Primary agent tracking: Uses `anthropic.usage.input_tokens` (excludes tool internal LLM calls) for accurate conversation size.
- Context warning UI: Progressive color-coded banner (yellow→orange→red) positioned above composer with "New thread" button for clear recovery path.

## UX principles
- Lead with the direct answer; support with minimal citations.
- Reasoning is visible but not copied by default.
- **Tool operations are transparent**: all tools stream real-time progress, no silent waiting. UI uses progressive disclosure: Task pipeline by default; per‑objective "Details" view on demand; summary chips first; long lists gated and virtualized. Multiple objectives can be expanded simultaneously.
- **Continuous feedback**: inline loaders within the active Task (no floating overlays).
- Editing is safe and predictable; only one edit at a time; guard during streaming.
- Multimodal is first‑class: images and transcribed voice flow through the same pipeline.
- **Usability polish**: user-bubble link visibility is guaranteed (bubble‑aware link styles); micro‑feedback during planning avoids stale states.
- **PDF export**: Assistant messages can be exported as professionally formatted PDFs; content before first H1 is excluded; filename derived from H1 heading; print-optimized styling with Prism colors (red headings, orange tables).

## What to change without breaking posture
- Swap models/providers: the engine abstracts provider specifics.
- Add a tool: define a clear, typed contract; keep outputs small and decision‑oriented.
- Adjust policy: refine prompts to guide behavior, not to micromanage.
- Inline citations: render the model's markdown links; no backend claim‑span offsets.

## The deeper pattern
This system implements what biological intelligence discovered through evolution: hierarchical processing with specialized subsystems, scarce working memory driving abstraction, and parallel exploration maintaining cognitive diversity. It's not mimicking human thought—it's implementing the deeper principles that make thought possible.

For concrete file‑level details, see:
- `app/api/chat/directory-structure.md` (backend)
- `app/chat/directory-structure.md` (frontend)
- `docs/PHILOSOPHY.md` (deeper architectural principles)