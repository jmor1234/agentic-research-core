# Agentic Research Core

Full-stack agentic research system with complete control over prompts, models, and research pipeline. Deployed in production across multiple business contexts.

🔬 **[Try it now](https://agentic-research-core.vercel.app/)**

---

## Why This Exists

Agents are becoming foundational. Web search is table stakes—nearly every agent needs to access and reason about web-scale information. As agents proliferate, custom research capabilities become strategic infrastructure.

This system addresses three limitations in public deep research offerings (OpenAI, Anthropic, Google):

**1. No Customization**
- Public offerings optimize for mass consumers
- Can't adapt prompts, models, or pipelines to specific domains
- No control over quality thresholds, filtering logic, or synthesis style

**2. Lack of Dynamic Adaptability**
- Bloated "professional report" formats with unnecessary filler
- Research depth doesn't scale to query complexity—simple questions get over-researched, complex questions get insufficient depth
- One-size-fits-all approach that can't adapt to different business contexts

**3. Traditional Search Infrastructure**
- Public offerings use internal indexes or traditional search APIs
- This system uses Exa, built specifically for AI agents with neural + keyword hybrid search
- Exa returns pre-cleaned markdown content and handles complex natural language queries that traditional APIs were not built to handle

A full-stack agentic research system you control completely. Proven in production across multiple business contexts.

---

## Real businesses using custom tailored versions:

The same core research engine has been deployed and tailored for two completely different use cases, demonstrating its platform potential:

### 1. Prism Therapeutics: Health Research System

**[Prism](https://prism.miami/)** provides premium alternative healthcare from a bioenergetic approach. Prism advisors use this research system internally to conduct deep health research as part of their client consultation workflow.

**🔬 [Try Prism Research Engine](https://prism-research-engine.vercel.app/)**

**Current use:**
- Used internally by Prism advisors for a research agent that really understands their unique perspective
- Researches health and scientific sources across the entire web
- Filters aggressively for highest-quality, relevant sources
- Research depth and time scale dynamically to question complexity
- Full client integration planned for production deployment

**Same core engine, customized for:**
- Domain knowledge injection (bioenergetic principles)
- Health-specific source quality assessment
- Conversational, educational response style
- Inline citations to scientific sources

### 2. BuyerExperience: B2B Sales Intelligence

**[BuyerExperience](https://www.buyerexperience.io/)** recovers revenue from B2B deals marked "closed-lost" by conducting systematic research and outreach to stalled prospects.

**[GitHub Repository](https://github.com/jmor1234/buyer_exp_research)**

**How it works:**
- Input: Company name (typically from ICP-filtered list via Exa Webset)
- Phase 1 (Qualification): Deep research to assess foundational fit—if no fit, stops immediately
- Phases 2-4 (if qualified): Stakeholder discovery → deep intelligence gathering → final deliverable
- Output: Professional PDF with strategic intelligence (why they need BuyerExperience, whom to contact, what they care about, strategic timing signals)

**Research conducted:**
- Company financials, competitive landscape, hiring patterns
- Multi-tier stakeholder identification (C-suite through individual contributors)
- Stakeholder priorities, recent public statements, pain points
- Revenue recovery opportunity assessment and engagement strategies

**Same core engine, customized for:**
- Sequential 4-phase research with qualification gate
- B2B sales intelligence extraction
- Structured PDF report generation
- LinkedIn and company data extraction patterns

### The Platform Pattern

The core research architecture remains identical. What changes:
- System prompts and domain knowledge
- Output formats and synthesis styles
- Tool usage patterns and research strategies
- Quality thresholds and filtering criteria

This pattern requires a custom-built system you control.

---

## How It Works

### Architecture Overview

```
┌──────────────────────────────────────────────────────────────┐
│                      USER INTERFACE                          │
│        Chat + Real-Time Progress + Source Citations         │
└──────────────────────┬───────────────────────────────────────┘
                       │
                       ↓
┌──────────────────────────────────────────────────────────────┐
│                  PRIMARY AGENT                               │
│                (Claude Sonnet 4.5)                           │
│                                                              │
│  Strategic reasoning and research orchestration              │
│  Decides when to research, think, or extract                 │
│  Context-aware tool selection based on task complexity       │
└───────────┬──────────────────────────────────────────────────┘
            │
            ├──→ THINK TOOL
            │    └─ Metacognition, planning, insight tracking
            │
            ├──→ RESEARCH ORCHESTRATOR (executeResearchPlan)
            │    └─ Parallel multi-objective research pipeline
            │       ├─ Query Generation (Claude)
            │       ├─ Exa Neural + Keyword Search
            │       ├─ Signal Quality Assessment (Gemini)
            │       ├─ Content Analysis (Gemini)
            │       ├─ Consolidation (Gemini)
            │       └─ Final Synthesis (Claude)
            │
            └──→ TARGETED EXTRACTION
                 └─ Deep analysis of specific URLs (Gemini)
```

### The Information Funnel: 50-100× Semantic Compression

The system transforms broad questions into precise answers through aggressive, intelligent filtering:
(example numbers)

```
User Query
    ↓
10-15 generated queries (neural + keyword)
    ↓
50-100 search results from Exa
    ↓
20-30 unique URLs (canonicalized, deduplicated)
    ↓
20-30 full-text documents retrieved
    ↓
5-10 high-signal documents (70-80% filtered out)
    ↓
5-10 analyzed documents (findings + evidence)
    ↓
consolidated documents (what matters most)
    ↓
1 synthesized answer (narrative + citations)
    ↓
Streamed to user in real-time
```

**Time range:** 15 seconds for simple queries → 20+ minutes for complex, iterative research

Filter aggressively for signal quality. Most content is noise.

### Hierarchical Attention Management

Different layers process information at different scales:

- **Primary Agent** → Overall strategy and goal management
- **Research Orchestrator** → Multi-objective coordination and parallelism
- **Specialized Agents** → Query generation, quality assessment, analysis, synthesis
- **Tools** → Document retrieval, content extraction, data processing

Each layer attends to patterns at its appropriate scale. Intelligence emerges from how these layers interact.

### Real-Time Streaming Architecture

Every operation streams progress updates—no silent waiting:

**What users see:**
- Research objectives as they're formulated
- Query generation (12-36 search queries created)
- Search execution (queries → hits → unique sources)
- Quality filtering (high-signal sources identified)
- Analysis phase (findings extracted)
- Consolidation (redundancy removed)
- Final synthesis with inline citations

**Technical implementation:**
- `createUIMessageStream` wrapper enables typed data parts
- AsyncLocalStorage maintains context through async tool execution
- `TraceLogger` with injected stream writer for real-time emissions
- Progressive disclosure UI: pipeline view by default, details on demand

### Three-Tier Caching Strategy (60-80% Cost Reduction)

Anthropic prompt caching applied across three layers:

1. **Tool schemas** (5m TTL) → Stable across all requests
2. **System prompt split** → Stable instructions cached, dynamic context (date) fresh
3. **Conversation history** (5m TTL) → Dynamic cache breakpoints maintained across multi-step loops

With typical 1-2 minute message intervals, caches refresh free within the 5-minute window, creating a perpetually warm cache that follows the conversation.

2-3× speed improvement, 60-80% cost reduction in production.

---

## Technical Stack

### Models

- **Claude Sonnet 4.5**: Primary agent, query generation, final synthesis
- **Gemini 2.5 Flash**: Signal quality assessment, content analysis, consolidation, extraction

**Model selection rationale:**
- Claude for strategic reasoning and high-quality synthesis
- Gemini Flash for high-throughput, structured extraction tasks
- Easily swappable as new models release

### Infrastructure

- **Next.js 15.5** with App Router
- **AI SDK v5**: Unified provider interface, tool calling, streaming, agentic controls
- **Exa API**: Agent-native search (neural + keyword, pre-cleaned markdown)
- **Vercel**: Deployment with 5-minute serverless timeout for long-running research
- **IndexedDB**: Client-side thread persistence via Dexie
- **AsyncLocalStorage**: Request-scoped context for logging and streaming
---

## Live Deployments

**🔬 [Agentic Research Core](https://agentic-research-core.vercel.app/)**

Ask any question and watch the research process unfold in real-time. See query generation, source filtering, analysis, and synthesis with full citation tracking.

### Domain-Specific Versions

- **[Prism Research Engine](https://prism-research-engine.vercel.app/)** - Health research with bioenergetic framework
- **[BuyerExperience Research](https://github.com/jmor1234/buyer_exp_research)** - B2B sales intelligence system

---

## Repository Structure

```
agentic-research-core/
├── app/
│   ├── chat/                          # Frontend chat interface
│   │   ├── [threadId]/page.tsx       # Dynamic chat route
│   │   ├── thread-chat.tsx           # Main orchestrator (useChat hook)
│   │   └── components/               # Composer, message rendering
│   │
│   └── api/
│       └── chat/                      # Backend API
│           ├── route.ts               # Main streaming endpoint
│           ├── systemPrompt.ts       # Primary agent instructions
│           ├── lib/
│           │   ├── cacheManager.ts   # Three-tier caching strategy
│           │   ├── tokenEconomics.ts # Cost tracking & context limits
│           │   ├── traceLogger.ts    # Progress streaming & logging
│           │   └── llmRetry.ts       # Timeout & retry wrapper
│           └── tools/
│               ├── thinkTool/                      # Metacognition
│               ├── targetedExtractionTool/        # Deep URL analysis
│               └── executeResearchPlanTool/       # Multi-objective research
│                   └── researchOrchestratorTool/  # Core pipeline
│                       ├── queryGeneration/
│                       ├── exaSearch/
│                       ├── signalQualityAssessment/
│                       ├── contentAnalysis/
│                       ├── researchConsolidation/
│                       └── finalSynthesis/
│
├── components/                        # Shared UI components
│   ├── research-progress.tsx         # Real-time research UI
│   └── ai-elements/                  # Streaming-aware components
│
├── lib/
│   ├── thread-store.ts               # IndexedDB persistence
│   └── streaming-types.ts            # Progress event types
│
└── docs/                             # Detailed documentation
    ├── PROJECT_OVERVIEW.md           # First principles & request lifecycle
    ├── PHILOSOPHY.md                 # Cognitive architecture philosophy
    ├── directory-structure.md        # Frontend architecture
    └── directory-structure_api.md    # Backend architecture & tools
```

### Documentation

**For deeper technical understanding:**

- **[PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md)** - Complete request lifecycle with concrete examples, information funnel breakdown, and streaming architecture
- **[PHILOSOPHY.md](docs/PHILOSOPHY.md)** - Cognitive architecture principles, design decisions, and anti-features
- **[app/chat/directory-structure.md](app/chat/directory-structure.md)** - Frontend architecture, streaming UI, and component organization
- **[app/api/chat/directory-structure.md](app/api/chat/directory-structure.md)** - Backend architecture, tool descriptions, and execution flow
