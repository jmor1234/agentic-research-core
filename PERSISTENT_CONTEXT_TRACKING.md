# Persistent Context Tracking Implementation Plan

## Current Caching Architecture

### Three-Tier Cache Strategy (All 5-minute TTL)
1. **Tool Definitions** (~1k tokens) - Schema and descriptions
2. **System Prompt** (~2k tokens) - Stable instructions + dynamic date
3. **Conversation History** (0→100k+ tokens) - All messages, tool calls, responses

### Cache Behavior Patterns
- **Active conversations** (<5 min between messages): Cache constantly refreshes for FREE
- **Resumed conversations** (>5 min gap): Cache expires, but Anthropic only bills for delta
- **Cost structure**: 1.25x for cache writes, 0.1x for reads, free refresh within 5m

### Current Token Tracking
```typescript
// What we currently track
conversationContextTokens = requestInputTokens + cacheReadTokens
// This shows BILLABLE context, not necessarily ACTUAL context
```

## The Problem: Context Growth Patterns

### Two Types of Context

#### 1. Persistent Context (What Accumulates)
- System prompt and tool definitions (~3k)
- User messages
- Assistant responses (synthesized answers)
- Tool invocations (what was called)
- **Growth rate**: ~1k tokens per turn
- **This is what costs $300+ at 100k tokens**

#### 2. Ephemeral Context (Temporary)
- Tool results (research reports, memory recalls)
- Raw search data
- Intermediate processing
- **Size**: 5-10k per research turn
- **Lifetime**: Single turn only

### The Architecture's Brilliance and Risk
```
Research Turn: 3k → 8k (with ephemeral) → 3.5k (cleaned)
Normal Turn:   3.5k → 4.5k → 5.5k → 6.5k... (linear growth)
```

Tool results are stripped after each turn, preventing exponential growth. BUT persistent context still grows linearly and can reach dangerous levels (100k+) in long sessions.

## Implementation Strategy

### Core Concept: "Settled Context" Detection

**Key Insight**: When no tools are called in a turn, the context size represents TRUE persistent context.

```typescript
// During tool turn
context: 8,122 tokens (includes ephemeral tool results)
persistent: 3,500 tokens (previous known persistent)

// Next turn without tools
context: 3,566 tokens (settled - no ephemeral)
persistent: 3,566 tokens (UPDATE - this is the real persistent size)
```

## Files to Modify and Changes Required

### 1. `app/api/chat/lib/tokenEconomics.ts`

#### Add to ThreadTokens interface:
```typescript
interface ThreadTokens {
  // ... existing fields
  persistentContextTokens: number;      // Latest known persistent size
  lastSettledContext: number;           // Last context without tools
  hasToolsInCurrentRequest: boolean;    // Flag for current request
}
```

#### Add new method:
```typescript
getPersistentContextWarning(threadId: string): {
  level: 'none' | 'notice' | 'warning' | 'critical' | 'blocked';
  persistentTokens: number;
  message: string;
}
```

#### Update `updateFromEvent()`:
```typescript
// Add parameter to indicate if tools were used
updateFromEvent(event: EventWithMetadata, opts?: {
  threadId?: string;
  hasTools?: boolean;  // NEW
}): CacheMetrics
```

### 2. `app/api/chat/lib/streamCallbacks.ts`

#### Track tool usage:
```typescript
// Add to StreamCallbackDeps
interface StreamCallbackDeps {
  // ... existing
  hasToolsRef: { current: boolean };  // NEW
}

// In onStepFinish
if (step.toolCalls.length > 0) {
  hasToolsRef.current = true;
}

// In onFinish
const metrics = economics.updateFromEvent(event, {
  threadId,
  hasTools: hasToolsRef.current  // Pass flag
});
hasToolsRef.current = false; // Reset for next request
```

### 3. `app/api/chat/route.ts`

#### Add context check before processing:
```typescript
// After economics initialization
const contextWarning = economics.getPersistentContextWarning(id);

// Block if over 100k
if (contextWarning.level === 'blocked') {
  return new Response(JSON.stringify({
    error: 'Context limit exceeded',
    message: 'This conversation has reached the maximum context size. Please start a new thread.',
    persistentTokens: contextWarning.persistentTokens
  }), {
    status: 413,  // Payload Too Large
    headers: { 'Content-Type': 'application/json' }
  });
}

// Continue but emit warning if needed
if (contextWarning.level !== 'none') {
  logger.emitContextWarning({
    level: contextWarning.level,
    persistentTokens: contextWarning.persistentTokens,
    message: contextWarning.message
  });
}
```

### 4. `app/api/chat/lib/traceLogger.ts`

#### Add warning emitter:
```typescript
emitContextWarning(data: {
  level: 'notice' | 'warning' | 'critical';
  persistentTokens: number;
  message: string;
}): void {
  if (!this.streamWriter) return;
  this.streamWriter.write({
    type: 'data-context-warning',
    data: {
      ...data,
      timestamp: Date.now(),
    }
  });
}
```

### 5. `lib/streaming-types.ts`

#### Add new types:
```typescript
export interface ContextWarningData {
  level: 'notice' | 'warning' | 'critical';
  persistentTokens: number;
  message: string;
  timestamp: number;
}

// Add to ResearchUIMessage union
| { type: 'data-context-warning'; data: ContextWarningData }
```

### 6. `app/chat/thread-chat.tsx`

#### Add client-side tracking:
```typescript
// Add to component state
const [contextWarning, setContextWarning] = useState<ContextWarningData | null>(null);
const [estimatedTokens, setEstimatedTokens] = useState(0);

// Simple token estimation
const estimateTokens = (text: string): number => {
  // Rough estimate: ~4 characters per token
  return Math.ceil(text.length / 4);
};

// Track cumulative tokens
useEffect(() => {
  const total = messages.reduce((acc, msg) => {
    const text = msg.parts?.find(p => p.type === 'text')?.text || '';
    return acc + estimateTokens(text);
  }, 3000); // Start with system/tools estimate
  setEstimatedTokens(total);
}, [messages]);

// Handle warning in onData
case 'data-context-warning':
  setContextWarning(data as ContextWarningData);
  break;

// Display warning banner
{contextWarning && (
  <div className={`px-4 py-2 mb-2 rounded-md ${
    contextWarning.level === 'critical' ? 'bg-red-100 text-red-900' :
    contextWarning.level === 'warning' ? 'bg-orange-100 text-orange-900' :
    'bg-yellow-100 text-yellow-900'
  }`}>
    <div className="flex items-center justify-between">
      <span className="text-sm font-medium">{contextWarning.message}</span>
      <span className="text-xs">
        {Math.round(contextWarning.persistentTokens / 1000)}k tokens
      </span>
    </div>
  </div>
)}

// Disable input when blocked
{estimatedTokens > 100000 && (
  <div className="p-4 bg-red-50 text-red-900 text-center">
    <p className="font-medium">Context limit reached</p>
    <p className="text-sm mt-1">Please start a new thread to continue.</p>
    <Button onClick={() => router.push('/chat')} className="mt-2">
      Start New Thread
    </Button>
  </div>
)}
```

## Warning Thresholds

```typescript
function getWarningLevel(tokens: number): WarningLevel {
  if (tokens > 100_000) return 'blocked';     // Cannot proceed
  if (tokens > 95_000) return 'critical';     // Red warning
  if (tokens > 85_000) return 'warning';      // Orange warning
  if (tokens > 70_000) return 'notice';       // Yellow notice
  return 'none';
}
```

## Key Algorithm for Persistent Context Detection

```typescript
// In TokenEconomics.updateFromEvent()
if (opts?.hasTools) {
  // Context is inflated with ephemeral tool results
  // Keep previous persistentContextTokens
  thread.hasToolsInCurrentRequest = true;
} else {
  // This is "settled" context - no tool results
  // UPDATE persistent context
  thread.persistentContextTokens = conversationContextTokens;
  thread.lastSettledContext = conversationContextTokens;
  thread.hasToolsInCurrentRequest = false;
}
```

## Testing Strategy

1. **Normal conversation**: Verify persistent context grows ~1k per turn
2. **Research turn**: Verify persistent context doesn't update during tool use
3. **Post-research**: Verify persistent context updates to settled value
4. **Warning levels**: Test each threshold (70k, 85k, 95k, 100k)
5. **Cache expiry**: Verify tracking works even when cache expires

## Why This Works

1. **Accurate**: Tracks true persistent context by detecting non-tool turns
2. **Non-invasive**: Doesn't affect normal operation until limits approached
3. **Proactive**: Warns users before hitting expensive territory
4. **Cost-effective**: Prevents $300+ bills from runaway context

## Critical Edge Cases

1. **First message**: No persistent context yet - initialize to system + tools (~3k)
2. **All-tool conversation**: If every turn has tools, fall back to last known persistent
3. **Cache expiry**: Delta billing doesn't affect persistent tracking
4. **Thread switching**: Each thread tracks its own persistent context

## Expected Behavior

```
Turn 1: User asks question (no tools)
  → Persistent: 3,500 tokens ✓

Turn 2: Research with tools
  → Context: 8,100 tokens (inflated)
  → Persistent: 3,500 tokens (unchanged)

Turn 3: Follow-up (no tools)
  → Context: 4,200 tokens
  → Persistent: 4,200 tokens ✓ (updated)

... continues until...

Turn 50: Approaching limit
  → Persistent: 85,000 tokens
  → Warning: "Conversation approaching context limit"

Turn 60: At limit
  → Persistent: 100,500 tokens
  → BLOCKED: "Please start a new thread"
```

## Success Metrics

- No conversations exceed 100k persistent tokens
- Users warned at 70k+ tokens
- Clear feedback about context usage
- Smooth degradation (warnings → blocking)
- Zero impact on conversations under 70k tokens