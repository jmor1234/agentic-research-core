// app/api/chat/lib/tokenEconomics.ts

/**
 * TokenEconomics tracks session-level token usage and calculates real USD costs
 * with Anthropic's caching discount model
 */

// Claude Sonnet 4 pricing (per million tokens)
const SONNET_4_INPUT_PRICE = 3.00;     // $3.00/MTok
const SONNET_4_CACHE_READ_PRICE = 0.30;     // $0.30/MTok (90% discount for reads)
const SONNET_4_CACHE_WRITE_5M_PRICE = 3.75;  // $3.75/MTok (1.25x base for 5m TTL writes)
// const SONNET_4_CACHE_WRITE_1H_PRICE = 6.00;  // $6.00/MTok (2x base for 1h TTL writes - kept for reference
const SONNET_4_OUTPUT_PRICE = 15.00;   // $15.00/MTok

interface SessionTokens {
  totalRequests: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  totalCachedTokens: number;
  totalCostSavings: number;
  totalActualCost: number;
  totalCostWithoutCache: number;
  sessionStartTime: Date;
}

interface ThreadTokens {
  totalRequests: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  totalCachedTokens: number;
  totalContextTokens: number;
  totalActualCost: number;
  totalCostWithoutCache: number;
  totalCostSavings: number;
  startedAt: Date;
  persistentContextTokens: number;      // Latest known persistent size
  lastSettledContext: number;           // Last context without tools
  hasToolsInCurrentRequest: boolean;    // Flag for current request
}

interface AnthropicCacheMetadata {
  cache_read_input_tokens?: number;
  cache_creation_input_tokens?: number;
  [key: string]: unknown;
}

interface EventWithMetadata {
  providerMetadata?: {
    anthropic?: AnthropicCacheMetadata;
  };
  totalUsage?: {
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
    cachedInputTokens?: number;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface CacheMetrics {
  request: {
    inputTokens: number;
    outputTokens: number;
    cachedTokens: number;
    totalTokens: number;
    conversationTokens: number;
    cacheMultiplier: number;
    trueCacheEfficiency: number;
    actualCostUSD: number;
    costWithoutCacheUSD: number;
    costSavingsUSD: number;
    costReductionPercent: number;
  };
  session: {
    totalRequests: number;
    totalTokens: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    totalCachedTokens: number;
    totalContextTokens: number;
    cacheEfficiency: number;
    cacheMultiplier: number;
    actualCostUSD: number;
    costWithoutCacheUSD: number;
    totalSavingsUSD: number;
    totalCostReductionPercent: number;
    uptimeMinutes: number;
  };
  metadata?: AnthropicCacheMetadata;
  cacheCreateTokens?: number;
  cacheReadTokens?: number;
  thread?: {
    id: string;
    totalRequests: number;
    totalTokens: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    totalCachedTokens: number;
    totalContextTokens: number;
    cacheEfficiency: number; // percent
    cacheMultiplier: number; // x
    actualCostUSD: number;
    costWithoutCacheUSD: number;
    totalSavingsUSD: number;
    totalCostReductionPercent: number; // percent
    uptimeMinutes: number;
  };
}

export class TokenEconomics {
  private static instance: TokenEconomics;
  private sessionTokens: SessionTokens;
  private threadTokens: Map<string, ThreadTokens>;

  private constructor() {
    this.sessionTokens = {
      totalRequests: 0,
      totalInputTokens: 0,
      totalOutputTokens: 0,
      totalTokens: 0,
      totalCachedTokens: 0,
      totalCostSavings: 0,
      totalActualCost: 0,
      totalCostWithoutCache: 0,
      sessionStartTime: new Date(),
    };
    this.threadTokens = new Map<string, ThreadTokens>();
  }

  /**
   * Singleton pattern for session-level tracking
   */
  static getInstance(): TokenEconomics {
    if (!TokenEconomics.instance) {
      TokenEconomics.instance = new TokenEconomics();
    }
    return TokenEconomics.instance;
  }

  /**
   * Updates session metrics from a streaming event and returns cache metrics
   */
  updateFromEvent(event: EventWithMetadata, opts?: { threadId?: string; hasTools?: boolean }): CacheMetrics {
    // AI SDK returns Anthropic cache data in providerMetadata.anthropic.usage
    const providerMeta = event.providerMetadata as {
      anthropic?: {
        usage?: {
          input_tokens?: number;
          output_tokens?: number;
          cache_read_input_tokens?: number;
          cache_creation_input_tokens?: number;
        };
        cacheCreationInputTokens?: number;
      };
      [key: string]: unknown;
    } | undefined;

    const anthropicData = providerMeta?.anthropic;
    const anthropicUsage = anthropicData?.usage as {
      input_tokens?: number;
      output_tokens?: number;
      cache_read_input_tokens?: number;
      cache_creation_input_tokens?: number;
    } | undefined;

    // Extract PRIMARY AGENT token data (not aggregate across tool internals)
    // Input: Use anthropic.usage.input_tokens for primary agent only (excludes tool internal calls)
    // Output: Use totalUsage.outputTokens (actual response to user)
    const requestInputTokens = anthropicUsage?.input_tokens ?? event.totalUsage?.inputTokens ?? 0;
    const requestOutputTokens = event.totalUsage?.outputTokens ?? 0;
    const requestTotalTokens = requestInputTokens + requestOutputTokens;

    // Extract cache metadata from provider response
    let cacheReadTokens = 0;
    let cacheCreateTokens = 0;

    if (anthropicUsage) {
      // Prefer the detailed usage object with snake_case from Anthropic API (PRIMARY AGENT)
      cacheReadTokens = anthropicUsage.cache_read_input_tokens || 0;
      cacheCreateTokens = anthropicUsage.cache_creation_input_tokens || 0;
    } else if (typeof anthropicData?.cacheCreationInputTokens === 'number') {
      // Fallback to camelCase at anthropic level
      cacheCreateTokens = anthropicData.cacheCreationInputTokens;
      // Get reads from totalUsage
      cacheReadTokens = event.totalUsage?.cachedInputTokens || 0;
    } else {
      // Final fallback: just use totalUsage.cachedInputTokens as reads
      cacheReadTokens = event.totalUsage?.cachedInputTokens || 0;
      cacheCreateTokens = 0;
    }

    // Calculate real costs in USD with correct split:
    // - Cache creations are a subset of current input and should be billed at cache write price
    const freshNonCacheInputTokens = Math.max(0, requestInputTokens - cacheCreateTokens);
    const freshNonCacheCost = (freshNonCacheInputTokens / 1_000_000) * SONNET_4_INPUT_PRICE;
    const cacheReadCost = (cacheReadTokens / 1_000_000) * SONNET_4_CACHE_READ_PRICE;
    const cacheCreateCost = (cacheCreateTokens / 1_000_000) * SONNET_4_CACHE_WRITE_5M_PRICE;  // Using 5m TTL price
    const outputCost = (requestOutputTokens / 1_000_000) * SONNET_4_OUTPUT_PRICE;
    const totalCostWithCache = freshNonCacheCost + cacheReadCost + cacheCreateCost + outputCost;

    // Context passed to the model this run = current input + cached reads
    // Note: requestInputTokens might not include cache creations in AI SDK, so we add them explicitly
    const conversationContextTokens = requestInputTokens + cacheReadTokens + cacheCreateTokens;
    // Cost without caching (all context treated as fresh input)
    const allInputCost = (conversationContextTokens / 1_000_000) * SONNET_4_INPUT_PRICE;
    const totalCostWithoutCache = allInputCost + outputCost;
    const realCostSavings = totalCostWithoutCache - totalCostWithCache;

    // Update session totals
    this.sessionTokens.totalRequests += 1;
    this.sessionTokens.totalInputTokens += requestInputTokens;
    this.sessionTokens.totalOutputTokens += requestOutputTokens;
    this.sessionTokens.totalTokens += requestTotalTokens;
    // Track cached reads only for context accounting
    this.sessionTokens.totalCachedTokens += cacheReadTokens;
    this.sessionTokens.totalCostSavings += realCostSavings;
    this.sessionTokens.totalActualCost += totalCostWithCache;
    this.sessionTokens.totalCostWithoutCache += totalCostWithoutCache;

    // Optionally update per-thread totals
    let threadMetrics: CacheMetrics['thread'] | undefined;
    if (opts?.threadId) {
      const id = opts.threadId;
      let t = this.threadTokens.get(id);
      if (!t) {
        t = {
          totalRequests: 0,
          totalInputTokens: 0,
          totalOutputTokens: 0,
          totalTokens: 0,
          totalCachedTokens: 0,
          totalContextTokens: 0,
          totalActualCost: 0,
          totalCostWithoutCache: 0,
          totalCostSavings: 0,
          startedAt: new Date(),
          persistentContextTokens: 3000,  // Initialize with system + tools estimate
          lastSettledContext: 3000,
          hasToolsInCurrentRequest: false,
        };
        this.threadTokens.set(id, t);
      }
      t.totalRequests += 1;
      t.totalInputTokens += requestInputTokens;
      t.totalOutputTokens += requestOutputTokens;
      t.totalTokens += requestTotalTokens;
      // Per-thread: cached reads and context-in only
      t.totalCachedTokens += cacheReadTokens;
      t.totalContextTokens += conversationContextTokens;
      t.totalActualCost += totalCostWithCache;
      t.totalCostWithoutCache += totalCostWithoutCache;
      t.totalCostSavings += realCostSavings;

      // Persistent context tracking
      // Use primary agent input tokens as basis (excludes tool internal LLM calls)
      // This includes system + tools + history + current exchange
      // Note: When tools run, this includes tool results, so it's slightly inflated
      // but still a reasonable proxy for conversation size

      if (opts?.hasTools) {
        // Tools were called - context includes ephemeral tool results
        // Estimate persistent context by using cached tokens (represents reused history)
        // plus fresh input minus estimated tool overhead (~30%)
        const estimatedToolOverhead = Math.floor(requestInputTokens * 0.3);
        t.persistentContextTokens = Math.max(
          t.persistentContextTokens, // Don't decrease
          conversationContextTokens - estimatedToolOverhead
        );
        t.hasToolsInCurrentRequest = true;
      } else {
        // No tools - this is "settled" context
        // Update with full conversation size
        t.persistentContextTokens = conversationContextTokens;
        t.lastSettledContext = conversationContextTokens;
        t.hasToolsInCurrentRequest = false;
      }

      console.log(`[DEBUG] Updated persistent context: ${t.persistentContextTokens} tokens (hasTools: ${opts?.hasTools}, conversation: ${conversationContextTokens})`);

      const tContext = t.totalContextTokens;
      const tEfficiency = tContext > 0 ? t.totalCachedTokens / tContext : 0;
      const tMultiplier = t.totalInputTokens > 0 ? t.totalCachedTokens / t.totalInputTokens : 0;
      const tUptime = Math.floor((Date.now() - t.startedAt.getTime()) / 1000 / 60);

      threadMetrics = {
        id,
        totalRequests: t.totalRequests,
        totalTokens: t.totalTokens,
        totalInputTokens: t.totalInputTokens,
        totalOutputTokens: t.totalOutputTokens,
        totalCachedTokens: t.totalCachedTokens,
        totalContextTokens: t.totalContextTokens,
        cacheEfficiency: Math.round(tEfficiency * 100),
        cacheMultiplier: Math.round(tMultiplier * 10) / 10,
        actualCostUSD: Math.round(t.totalActualCost * 10000) / 10000,
        costWithoutCacheUSD: Math.round(t.totalCostWithoutCache * 10000) / 10000,
        totalSavingsUSD: Math.round(t.totalCostSavings * 10000) / 10000,
        totalCostReductionPercent: t.totalCostWithoutCache > 0 ? Math.round((t.totalCostSavings / t.totalCostWithoutCache) * 100 * 10) / 10 : 0,
        uptimeMinutes: tUptime,
      };
    }

    // Calculate cache metrics
    const cacheMultiplier = requestInputTokens > 0 ? cacheReadTokens / requestInputTokens : 0;
    const trueCacheEfficiency = conversationContextTokens > 0 ? cacheReadTokens / conversationContextTokens : 0;

    // Session metrics
    const sessionTotalContextTokens = this.sessionTokens.totalInputTokens + this.sessionTokens.totalCachedTokens;
    const sessionCacheEfficiency = sessionTotalContextTokens > 0 ? this.sessionTokens.totalCachedTokens / sessionTotalContextTokens : 0;
    const sessionCacheMultiplier = this.sessionTokens.totalInputTokens > 0 ? this.sessionTokens.totalCachedTokens / this.sessionTokens.totalInputTokens : 0;
    const sessionUptime = Math.floor((Date.now() - this.sessionTokens.sessionStartTime.getTime()) / 1000 / 60);

    return {
      request: {
        inputTokens: requestInputTokens,
        outputTokens: requestOutputTokens,
        // Expose cached reads for this run
        cachedTokens: cacheReadTokens,
        totalTokens: requestTotalTokens,
        conversationTokens: conversationContextTokens,
        cacheMultiplier: Math.round(cacheMultiplier * 10) / 10,
        trueCacheEfficiency: Math.round(trueCacheEfficiency * 100),
        actualCostUSD: Math.round(totalCostWithCache * 100000) / 100000,
        costWithoutCacheUSD: Math.round(totalCostWithoutCache * 100000) / 100000,
        costSavingsUSD: Math.round(realCostSavings * 100000) / 100000,
        costReductionPercent: totalCostWithoutCache > 0 ? Math.round((realCostSavings / totalCostWithoutCache) * 100 * 10) / 10 : 0,
      },
      session: {
        totalRequests: this.sessionTokens.totalRequests,
        totalTokens: this.sessionTokens.totalTokens,
        totalInputTokens: this.sessionTokens.totalInputTokens,
        totalOutputTokens: this.sessionTokens.totalOutputTokens,
        totalCachedTokens: this.sessionTokens.totalCachedTokens,
        totalContextTokens: sessionTotalContextTokens,
        cacheEfficiency: Math.round(sessionCacheEfficiency * 100),
        cacheMultiplier: Math.round(sessionCacheMultiplier * 10) / 10,
        actualCostUSD: Math.round(this.sessionTokens.totalActualCost * 10000) / 10000,
        costWithoutCacheUSD: Math.round(this.sessionTokens.totalCostWithoutCache * 10000) / 10000,
        totalSavingsUSD: Math.round(this.sessionTokens.totalCostSavings * 10000) / 10000,
        totalCostReductionPercent: this.sessionTokens.totalCostWithoutCache > 0 ? Math.round((this.sessionTokens.totalCostSavings / this.sessionTokens.totalCostWithoutCache) * 100 * 10) / 10 : 0,
        uptimeMinutes: sessionUptime,
      },
      metadata: anthropicData?.usage,
      cacheCreateTokens,
      cacheReadTokens,
      thread: threadMetrics,
    };
  }

  /**
   * Formats and outputs cache metrics to console
   */
  formatConsoleOutput(metrics: CacheMetrics): void {
    const { request } = metrics;
    const th = metrics.thread;

    const promptFresh = request.inputTokens;
    const promptContextTokens = request.conversationTokens; // matches usage.promptTokens (full context)
    const completionTokens = request.outputTokens;
    const cachedPctOfPrompt = promptContextTokens > 0 ? Math.round((request.cachedTokens / promptContextTokens) * 100) : 0;

    // Extract cache write tokens from metrics
    const cacheWrites = metrics.cacheCreateTokens || 0;
    const cacheReads = metrics.cacheReadTokens || 0;

    const prefix = th?.id ? `🧵 Thread ${th.id}: ` : 'Run: ';

    // Get persistent context info if available
    const persistentInfo = th?.id ? this.threadTokens.get(th.id) : null;
    const persistentTokens = persistentInfo?.persistentContextTokens || 0;
    const isSettled = persistentInfo ? !persistentInfo.hasToolsInCurrentRequest : false;

    // Line 1: Context and generation
    console.log(
      `${prefix}` +
      `context ${promptContextTokens.toLocaleString()} tokens | generated ${completionTokens.toLocaleString()} tokens`
    );

    // Line 2: Persistent context tracking (NEW)
    if (persistentInfo) {
      console.log(
        `${prefix}` +
        `├─ persistent ${persistentTokens.toLocaleString()} tokens` +
        (isSettled ? ' ✓ (settled)' : ' (tools active, not updated)')
      );
    }

    // Line 3: Cache breakdown
    console.log(
      `${prefix}` +
      `├─ cached ${cacheReads.toLocaleString()} (${cachedPctOfPrompt}%) | fresh ${promptFresh.toLocaleString()} | cache writes ${cacheWrites.toLocaleString()}`
    );

    // Line 4: Cost analysis
    console.log(
      `${prefix}` +
      `└─ cost $${request.actualCostUSD.toFixed(4)} | saved $${request.costSavingsUSD.toFixed(4)} (${request.costReductionPercent}% reduction)`
    );
  }

  /**
   * Returns current session metrics
   */
  getSessionMetrics(): SessionTokens {
    return { ...this.sessionTokens };
  }

  /**
   * Formats per-step token usage for console
   */
  formatStepTokens(stepIndex: number, totalTokens?: number): void {
    console.log(`\n==================== TOKENS (STEP ${stepIndex}) ====================`);
    console.log(`🧮 total: ${totalTokens ?? 'n/a'}`);
    console.log(`==================================================================`);
  }

  /**
   * Gets persistent context warning level and message
   */
  getPersistentContextWarning(threadId: string): {
    level: 'none' | 'notice' | 'warning' | 'critical' | 'blocked';
    persistentTokens: number;
    message: string;
  } {
    const thread = this.threadTokens.get(threadId);

    if (!thread) {
      return { level: 'none', persistentTokens: 0, message: '' };
    }

    const tokens = thread.persistentContextTokens;
    let level: 'none' | 'notice' | 'warning' | 'critical' | 'blocked';
    let message: string;

    // Testing thresholds (lower for verification)
    if (tokens > 20_000) {
      level = 'blocked';
      message = 'Context limit exceeded. Please start a new thread.';
    } else if (tokens > 18_000) {
      level = 'critical';
      message = 'Conversation approaching maximum context limit.';
    } else if (tokens > 16_000) {
      level = 'warning';
      message = 'Conversation context getting large. Consider starting a new thread soon.';
    } else if (tokens > 15_000) {
      level = 'notice';
      message = 'Conversation context is growing. Keep an eye on length.';
    } else {
      level = 'none';
      message = '';
    }

    console.log(`[DEBUG] Context check for thread ${threadId}: ${tokens} tokens, level: ${level}`);

    return { level, persistentTokens: tokens, message };
  }
}