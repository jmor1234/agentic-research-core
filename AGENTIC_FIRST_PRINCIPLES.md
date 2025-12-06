# First Principles of Agentic Systems Engineering

## The Root Constraint

**Context is finite.**

Transformer attention scales O(n²). As context grows, retrieval accuracy degrades. This isn't a limitation to work around — it's the physics of the system.

Every design decision flows from this constraint.

---

## Principle 1: Context is Your Budget

The fundamental question: *What is the smallest set of high-signal tokens that maximizes the likelihood of the desired outcome?*

**Implications:**

- **Just-in-time over preloaded** — Don't dump data upfront. Keep lightweight identifiers (paths, URLs), fetch on demand. Mirrors human cognition: we index externally, not memorize.

- **Compaction preserves signal** — Summarize history. Preserve decisions, bugs, architecture. Discard redundant tool outputs. The art: maximize recall, then optimize precision.

- **Sub-agents isolate exploration** — A sub-agent uses 30k tokens searching, returns 2k summary. Main agent never sees the mess. Parallelization without context explosion.

---

## Principle 2: The Agent Loop is Atomic

```
perceive → decide → act → observe → repeat
```

This is the heartbeat. Single-threaded, deterministic, auditable.

**Termination condition:** Text-only output (no tool calls). This is the signal that reasoning is complete.

**Each cycle consumes context.** Therefore every other principle exists to make each cycle maximally effective.

---

## Principle 3: Tools Are the Interface Contract

Tools bridge reasoning (text) to action (environment). They are the **primary building blocks of execution**.

Unlike traditional APIs designed for deterministic software, tools must accommodate agents that may hallucinate, misunderstand, or pursue varied strategies.

**Design principles:**

1. **Minimal set** — 3-5 thoughtful tools over 50 endpoints. Agents have limited attention. More tools = decision paralysis + context waste.

2. **Token efficient** — Pagination, filtering, truncation with sensible defaults. Return semantic names (`name`) over cryptic IDs (`uuid`).

3. **Self-contained** — Each tool robust to error. Unambiguous in purpose. No overlapping functionality.

4. **Precise descriptions** — Descriptions ARE context. Make implicit knowledge explicit. Domain terminology, query formats, resource relationships.

5. **Meaningful errors** — Guide toward better queries. "Query returned 500 results. Use `--limit 50` or add `--status=active`" beats a stack trace.

**Key insight:** Tools ergonomic for agents are intuitive for humans. Good agent design = good software design.

---

## Principle 4: State Must Escape Context

Long-running tasks exceed single context windows. For persistence, state must live *outside* the conversation.

**External artifacts become memory:**

- **Git** — Commits with descriptive messages enable rollback, state recovery, progress tracking
- **Progress files** — Structured tracking (JSON/markdown) of completed work, remaining tasks
- **Setup scripts** — `init.sh` captures environment configuration, read at session start
- **Notes** — Persistent markdown files for decisions, architecture, dependencies

**Session startup ritual:**

1. Confirm working directory
2. Read git log + progress files
3. Select highest-priority incomplete task
4. Work on ONE task per session (prevents context exhaustion mid-implementation)
5. Verify completion explicitly
6. Commit with descriptive message

---

## Principle 5: Verification is Mandatory

Agents claim completion prematurely. Build explicit verification into the loop.

**Verification mechanisms:**

- **Rule-based** — Linting, type checking, schema validation. Clear constraints with failure explanation.
- **Test execution** — Run the code. Automated test suites catch regressions.
- **Visual feedback** — Screenshots, renders for UI work. Browser automation (Playwright, Puppeteer) for E2E.
- **LLM-as-judge** — Secondary model evaluation for fuzzy criteria (tone, quality). Higher latency tradeoff.

**Never trust self-reported completion.** Verify like you're reviewing a junior developer's PR.

---

## Principle 6: Simplicity Over Cleverness

| Prefer | Over |
|--------|------|
| Flat message history | Graphs/trees |
| Regex | Embeddings (where possible) |
| Markdown files | Databases |
| Explicit | Implicit |
| Transparent | Magical |
| Auditable | Opaque |

Start with the simplest thing that works. Add complexity only when failure modes demand it.

A transparent, debuggable agent is more valuable than a clever one that fails mysteriously.

---

## The Dependency Graph

```
         CONTEXT IS FINITE
                 │
                 ▼
    ┌────────────┴────────────┐
    │                         │
    ▼                         ▼
TOOL DESIGN              RETRIEVAL STRATEGY
(minimize tokens)        (just-in-time > preloaded)
    │                         │
    └────────────┬────────────┘
                 │
                 ▼
         EFFECTIVE AGENT LOOP
         (each cycle maximized)
                 │
                 ▼
         SINGLE CONTEXT WINDOW
         (finite by physics)
                 │
                 ▼
         EXTERNAL STATE PERSISTENCE
         (git, files, notes)
                 │
                 ▼
         LONG-RUNNING AGENTS
         (multi-session continuity)
                 │
                 ▼
         VERIFICATION
         (prevent false completion)
```

Everything derives from the context constraint.

---

## Summary

1. **Context is finite** — Treat every token as precious. Optimize for signal density.

2. **The loop is atomic** — perceive → decide → act → observe. Single-threaded, deterministic.

3. **Tools are the bridge** — Minimal, efficient, self-contained, precisely described.

4. **State escapes context** — Git, files, notes persist what context cannot hold.

5. **Verification is mandatory** — Never trust self-reported completion.

6. **Simplicity wins** — Transparent and debuggable over clever and opaque.

The agent that respects these constraints will be reliable. The one that ignores them will fail mysteriously at scale.
