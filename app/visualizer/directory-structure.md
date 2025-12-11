# app/visualizer/directory-structure.md

app/visualizer/
│
├── page.tsx                    # Server component - entry point
│                               # - Reads all pipeline files from disk at request time
│                               # - Passes file contents to client component
│                               # - Files always fresh on refresh (no caching)
│
├── layout.tsx                  # Simple layout wrapper with metadata
│
├── visualizer-client.tsx       # Client component - interactive state
│                               # - Manages active section (nav selection)
│                               # - Routes to appropriate view component
│
├── lib/
│   ├── pipeline-data.ts        # Static data model
│   │                           # - PipelinePhase: id, name, model, file paths
│   │                           # - PrimaryAgentTool: tool definitions
│   │                           # - pipelineData: complete pipeline structure
│   │                           # - modelColors: consistent styling per model
│   │
│   └── file-reader.ts          # Server-side utilities
│                               # - readProjectFile(): reads file from project root
│                               # - Returns null if file missing (graceful)
│
└── components/
    ├── pipeline-nav.tsx        # Left sidebar navigation
    │                           # - Primary Agent section
    │                           # - Pipeline phases (1-6) with model badges
    │                           # - Orchestrator link
    │                           # - Mode toggle (dark/light)
    │
    ├── pipeline-flow.tsx       # Visual pipeline diagram
    │                           # - Vertical flow with numbered phases
    │                           # - Model badges per phase
    │                           # - Early termination branch after Assessment
    │                           # - Click to navigate to phase
    │
    ├── primary-agent-view.tsx  # Primary agent overview
    │                           # - Tabs: Overview, System Prompt, Route, Think Tool, Researcher
    │                           # - Overview shows tools grid + pipeline flow
    │                           # - Other tabs show syntax-highlighted code
    │
    ├── phase-detail.tsx        # Individual phase view
    │                           # - Tabs: Prompt, Schema, Agent, Types, Config (when available)
    │                           # - Shows phase metadata (model, export name)
    │                           # - Syntax-highlighted code for each tab
    │                           # - Config tab shows API configuration (e.g., Exa search params)
    │
    └── code-viewer.tsx         # Syntax-highlighted code display
                                # - react-syntax-highlighter with Prism
                                # - Dark/light mode aware
                                # - Line numbers, copy button
                                # - File header with line count

---

## How It Works

1. **Server reads files** — `page.tsx` uses `fs/promises` to read all pipeline files
2. **Data passed to client** — File contents sent as props to `visualizer-client.tsx`
3. **Client manages state** — Active section tracked, renders appropriate view
4. **Views display code** — `CodeViewer` renders syntax-highlighted content

## Data Flow

```
[Disk Files] → page.tsx (server read) → visualizer-client.tsx → View Components → CodeViewer
```

## Adding New Content

To add a new phase or file:
1. Add entry to `pipelineData` in `lib/pipeline-data.ts`
2. File will be read automatically on next page load

## Key Design Decisions

- **Server-side file reading**: Always fresh, no build step for content
- **Static data model**: File paths defined once in `pipeline-data.ts`
- **Graceful degradation**: Missing files show "No content available"
- **Consistent styling**: Model colors defined centrally for visual coherence
