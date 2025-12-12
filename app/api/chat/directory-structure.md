# app/api/chat/directory-structure.md

app/api/chat/
│
├── route.ts                    # Main API route (POST) - CLEAN ORCHESTRATION
│                               # - Initializes services (Logger, CacheManager, TokenEconomics)
│                               # - **Checks persistent context limits**: Blocks at 100k tokens with 413 response
│                               # - Prepares cached components via CacheManager
│                               # - Creates stream callbacks via dependency injection (includes hasToolsRef for tracking)
│                               # - **Wraps streamText with createUIMessageStream for progress streaming**
│                               # - **Injects stream writer into TraceLogger for tool progress emissions**
│                               # - **Emits context warning** if thread approaching limits (70k/85k/95k)
│                               # - Configures streamText with tools: researcher, thinkTool
│                               # - Receives `{ id, messages }`; uses `id` as threadId for per-thread accounting
│                               # - Returns createUIMessageStreamResponse({ stream })
│
├── systemPrompt.ts             # Primary agent instructions - "briefing a specialist" mental model
│                               # - Researcher tool is a specialist with amnesia (each call = complete briefing)
│                               # - Internal knowledge guides questions; research determines truth
│                               # - Briefing quality = research quality
│                               # - Independent objectives → parallel; dependent → sequential
│                               # - Split architecture: stable instructions (cached 5m) + dynamic context (fresh)
│
├── lib/
│   ├── cacheManager.ts         # Three-tier Anthropic caching orchestration
│   │                           # - Tool schema caching with 5m TTL
│   │                           # - System prompt split (stable cached/dynamic fresh)
│   │                           # - Conversation history caching with 5m TTL
│   │                           # - Cache breakpoint management for multi-step loops
│   ├── tokenEconomics.ts       # Session/thread token tracking and cost analysis
│   │                           # - Singleton pattern for session persistence
│   │                           # - **Primary agent token tracking**: Uses anthropic.usage.input_tokens (excludes tool internals)
│   │                           # - **Settled context algorithm**: Distinguishes ephemeral tool results from persistent conversation
│   │                           #   • When tools active: estimates persistent context by subtracting ~30% overhead
│   │                           #   • When settled (no tools): updates to exact conversation size
│   │                           #   • Monotonic growth (never decreases)
│   │                           # - **Progressive warning system**: 70k (notice), 85k (warning), 95k (critical), 100k (blocked)
│   │                           # - getPersistentContextWarning() returns level + tokens + message
│   │                           # - Real-time USD cost calculations with cache discounts
│   │                           # - Cache efficiency metrics (multiplier, true efficiency)
│   │                           # - Console output: 4-line format (context | persistent ✓ settled/tools active | cache | cost)
│   ├── streamCallbacks.ts      # Stream event handlers with dependency injection
│   │                           # - onFinish: cache metrics and final response (per-thread + per-run)
│   │                           # - onError/onAbort: proper log finalization
│   │                           # - prepareStep: cache breakpoint maintenance
│   ├── traceLogger.ts          # Structured per-request tracing (AsyncLocalStorage)
│   │                           # - RequestContext: stores logger + threadId for tool access
│   │                           # - Sectioned logs with step-indexed events
│   │                           # - Phase summaries + timing metrics per pipeline stage
│   │                           # - **Stream writer injection for real-time progress emissions**
│   │                           # - **Comprehensive emission methods:**
│   │                           #   • Research: emitSessionProgress, emitObjectiveProgress, emitPhaseProgress
│   │                           #   • Tools: emitToolStatus for think tool
│   │                           #   • Context: emitContextWarning for persistent context alerts
│   │                           #   • Operations: emitOperation, emitSearchProgress, emitError
│   │                           #   • Collections: emitCollectionUpdate(id, { kind, action, total?, items })
│   │                           #   • Sources: emitSources(objectiveId?, { items }) for curated Sources tab
│   │                           # - emitPhaseProgress supports details.summary, details.samples, details.queries, details.subphase, details.metrics
│   │                           # - Aggregated retry metrics per phase
│   │                           # - Writes section files + overview file in /logs
│   ├── llmRetry.ts             # Timeout + retry wrapper for LLM calls
│   │                           # - Per-phase timeouts with AbortSignal cancellation
│   │                           # - Exponential backoff with jitter; respects Retry-After
│   │                           # - Error classification (retryable vs non-retryable)
│   └── retryConfig.ts          # Environment-driven retry/timeout configuration
│                               # - Per-phase timeout defaults with env overrides
│                               # - Phases: queryGen, assessment, extraction, finalSynthesis
│                               # - Max attempts and backoff settings
│
└── tools/                      # Tools callable by the primary agent
    │
    ├── researcher/
    │   └── researcher.ts       # Entry tool for research - "briefing a specialist"
    │                           # - Accepts array of objectives (each is a complete briefing):
    │                           #   • focusedObjective: core question/topic
    │                           #   • focusAreas: specific dimensions to explore
    │                           #   • keyEntities: critical terms/names/concepts
    │                           #   • categories: optional content types (research paper, news, etc.)
    │                           #   • timeContext: optional date bounds + recencyBias (critical/preferred/neutral)
    │                           # - **Emits session-level progress (starting/active/complete)**
    │                           # - **Emits individual objective progress updates**
    │                           # - Runs each objective in parallel (Promise.allSettled)
    │                           # - Calls researchOrchestrator per objective
    │                           # - Merges per-objective Markdown reports (lists failures)
    │
    ├── thinkTool/
    │   └── think-tool.ts       # Reasoning space for analysis, planning, and tracking insights
    │                           # - **Emits transient status during thinking**
    │
    ├── exa/                    # Standalone Exa search utility (if needed outside pipeline)
    │
    └── researchOrchestratorTool/ # Core pipeline for a single research objective
        │
        ├── researchOrchestrator.ts  # Orchestrates end-to-end:
        │                            #   1. Query Generation (Sonnet) → mainQuery + additionalQueries
        │                            #   2. Deep Search (Exa) → results + response-level context (combined summaries)
        │                            #   3. Sonnet Assessment → context sufficiency + extract/skip decisions
        │                            #   **Early termination**: If context sufficient OR no extractions needed:
        │                            #     → Skip phases 4-5, go directly to synthesis with context-only
        │                            #   4. Selective Fetch → full text only for 'extract' docs (with crawl options)
        │                            #   5. Haiku Extraction → parallel targeted extraction (50 max concurrency)
        │                            #   6. Final Synthesis (Sonnet) → heterogeneous input (extracted + context-only)
        │                            # - **Emits phase progress updates at boundaries**
        │                            # - Emits sample domains/URLs + search summary counts for UI
        │                            # - Streams large sets via emitCollectionUpdate
        │                            # - Seeds curated sources via emitSources and finalizes post-synthesis
        │                            # - Phase summaries with duration_ms + compact stats
        │                            # - Graceful degradation: partial failures don't block pipeline
        │
        ├── constants.ts            # Shared constants (e.g., EXA_CATEGORIES)
        │
        ├── exaSearch/              # Exa API wrappers and orchestration
        │   ├── exaClient.ts        # Exa SDK wrappers:
        │   │                       # - searchDeep(): Deep Search with dynamic results + context summaries
        │   │                       # - fetchFullTextContentsWithOptions(): full text with crawl options (liveCrawl, subpages)
        │   ├── config.ts           # Exa search configuration (visible in visualizer):
        │   │                       # - EXA_DEEP_SEARCH_OPTIONS: type='deep', numResults=10, context=true, text=false
        │   │                       # - EXA_RATE_LIMIT: 80ms interval (~12.5 QPS)
        │   ├── types.ts            # ExaDeepSearchConfig, ExaDeepSearchHit, ExaDeepSearchResponse
        │   └── constants.ts        # defaultExaSearchOptions, concurrency constants
        │
        ├── researchStrategy/
        │   └── schema.ts           # ResearchPlan schema (focusedObjective, focusAreas, keyEntities, etc.)
        │
        ├── queryGeneration/        # Phase 1: Query formulation for Deep Search
        │   ├── agent.ts            # Sonnet → semantic queries for Deep Search
        │   ├── prompt.ts           # Query strategy for neural/semantic search (not keyword)
        │   ├── schema.ts           # mainQuery + additionalQueries[] (max 5) + includeText/excludeText filters
        │   └── types.ts
        │
        ├── opusAssessment/         # Phase 3: Intelligent document triage
        │   ├── agent.ts            # Sonnet → assesses entire search landscape at once
        │   │                       # - **Context sufficiency check**: Can summaries alone answer the objective?
        │   │                       # - If sufficient → early termination (skip fetch/extraction)
        │   │                       # - If not → evaluates redundancy, identifies high-value docs
        │   │                       # - Determines extraction objectives per doc
        │   │                       # - Configures crawl options for deep exploration
        │   ├── prompt.ts           # Assessment policy: sufficiency check, extract vs skip
        │   ├── schema.ts           # contextSufficiency + documentAssessments[]
        │   └── types.ts            # OpusAssessmentInput/Output, ContextSufficiency, DocumentAssessment
        │
        ├── sonnetExtraction/       # Phase 5: Targeted information extraction (uses Haiku)
        │   ├── agent.ts            # Haiku → extracts based on assessment-provided objectives
        │   │                       # - Evidence-grounded: quotes relevant passages
        │   │                       # - Batch processing with 50 max concurrency
        │   │                       # - Graceful degradation: failed extractions return null
        │   ├── prompt.ts           # Extraction policy: findings + evidence + relevance
        │   ├── schema.ts           # findings[]: insight, evidence, relevance + summary
        │   └── types.ts            # SonnetExtractionInput/Output
        │
        └── finalSynthesis/         # Phase 6: Report generation
            ├── agent.ts            # Sonnet → final Markdown report
            │                       # - Heterogeneous input: extracted docs (deep) + context-only docs (breadth)
            │                       # - Disciplined inline citations [Title](URL)
            ├── prompt.ts           # Synthesis policy; output format; citation requirements
            ├── schema.ts           # FinalSynthesisAgentOutput schema
            └── types.ts            # SynthesisDocument (optional extraction), FinalSynthesisAgentInput (includes searchContext)

---

## Other API Routes

app/api/export-pdf/             # PDF Export API Endpoint
│
├── route.ts                    # POST endpoint for PDF generation
│                               # - Accepts markdown from frontend
│                               # - Strips content before first H1 heading
│                               # - Converts markdown → HTML via unified pipeline
│                               # - Generates PDF with Puppeteer (environment-aware)
│                               # - Returns PDF blob with Content-Disposition header
│                               # - maxDuration: 60 seconds
│
└── lib/
    ├── markdownProcessor.ts    # H1 extraction and filename sanitization
    │                           # - extractH1ForFilename(): extracts first H1, sanitizes to filename
    │                           # - Fallback to timestamp-based filename if no H1
    ├── markdownToHtml.ts       # Unified markdown → HTML pipeline
    │                           # - remark-parse → remark-gfm → remark-rehype → rehype-stringify
    │                           # - Matches frontend GFM support for consistency
    ├── pdfStyles.ts            # Print-optimized CSS styling
    │                           # - Prism colors: red headings (#FF0C01), orange tables (#F37521)
    │                           # - Print break controls, typography, link handling
    └── generatePdf.ts          # Puppeteer PDF generation
                                # - Environment-aware: serverless Chromium (Vercel) vs local Puppeteer
                                # - Letter format, 0.75in margins, printBackground enabled

---

## Execution flow (high level)

1) Client → POST /api/chat/route.ts (UIMessage parts) → createUIMessageStream wrapper → streamText
2) Route applies three-tier caching: tools (cached 1h) + system (stable cached, dynamic fresh) + conversation history (cached 5m)
3) **RequestContext (logger + threadId) injected via AsyncLocalStorage**
4) Primary agent "briefs the researcher" with focused objectives; tools access logger and threadId from context
5) **Tools emit real-time progress via logger's stream writer → data parts stream to frontend**
6) researcher tool runs objectives in parallel → researchOrchestrator per objective
7) **Pipeline per objective:**
   - Phase 1: Query Generation (Sonnet) → semantic queries for Deep Search
   - Phase 2: Deep Search (Exa) → results + response-level context (combined summaries)
   - Phase 3: Sonnet Assessment → context sufficiency check + extract/skip decisions
   - **Early termination**: If context sufficient → skip to Phase 6
   - Phase 4: Selective Fetch → full text for 'extract' docs only (with crawl options)
   - Phase 5: Haiku Extraction → parallel targeted extraction (50 max concurrency)
   - Phase 6: Final Synthesis (Sonnet) → heterogeneous input (extracted + context-only)
8) Orchestrator phases log summaries (duration_ms, counts) and emit progress updates
9) Final synthesis returns Markdown report → route streams to client (reasoning included) + cache metrics (USD costs, efficiency)
10) **Frontend onData callback updates ResearchState → ResearchProgress component renders**
11) **PDF export**: User clicks PDF button → POST /api/export-pdf → markdown cleaned → HTML → PDF → browser download

Models by phase:
- **Query Generation**: claude-sonnet-4-5-20250929
- **Sonnet Assessment**: claude-sonnet-4-5-20250929
- **Haiku Extraction**: claude-haiku-4-5-20251001
- **Final Synthesis**: claude-sonnet-4-5-20250929

Notes:
- All LLM phases wrapped with timeout + retry (withRetry): per-phase timeouts, exponential backoff, error classification.
- Retry metrics aggregated per phase and logged in console summaries and trace files.
- Three-tier Anthropic prompt caching delivers 60-80% cost reduction and 2-3x speed improvement with cache hit rates.
- Cache performance tracked in real-time: efficiency percentages, USD cost calculations, session-level accumulation.
- System prompt split ensures maximum cache reuse: stable instructions cached across sessions, only dynamic context marked fresh.
- Exa crawl options (liveCrawl, subpages, subpageTargets) now integrated into main pipeline via Sonnet Assessment decisions.
- Graceful degradation throughout: partial fetch/extraction failures don't block synthesis.
- Skip ≠ exclude: skipped docs still contribute context summaries to synthesis (breadth), while extracted docs provide depth.
- Rate limiting for Exa is ~12.5 QPS (80 ms queue); Haiku extraction batched at 50 max concurrency.
