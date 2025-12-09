import Exa from 'exa-js';
import { getLogger } from '@/app/api/chat/lib/traceLogger';
import type { ExaDeepSearchConfig, ExaDeepSearchHit, ExaDeepSearchResponse } from './types';

// --- Start of Rate Limiter Implementation ---

/**
 * Simple queue-based rate limiter to prevent API throttling.
 * 
 * Why we need this:
 * - Exa API has rate limits (~15 QPS)
 * - Without limiting, parallel batch calls would hit limits and fail
 * - We use 80ms spacing (12.5 QPS) for safety margin
 * 
 * How it works:
 * - Tasks enter a queue
 * - One task executes at a time
 * - After completion, wait `interval` ms before processing next
 * - This ensures consistent, predictable spacing between API calls
 */
class RateLimiter {
  private queue: (() => void)[] = [];
  private processing = false;
  private readonly interval: number;

  constructor(interval: number) {
    this.interval = interval;
  }

  public async execute<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queue.push(() => {
        task().then(resolve).catch(reject);
      });
      this.processNext();
    });
  }

  private processNext() {
    if (this.processing || this.queue.length === 0) {
      return;
    }
    this.processing = true;

    const task = this.queue.shift()!;
    task();

    // Delay before processing next task to maintain rate limit
    setTimeout(() => {
      this.processing = false;
      this.processNext();
    }, this.interval);
  }
}

// 12.5 requests per second -> 80ms interval (17% safety cushion below Exa's 15 QPS limit)
// This is shared across all Exa API calls (search + getContents)
const exaRateLimiter = new RateLimiter(80);

// --- End of Rate Limiter Implementation ---

const exaApiKey = process.env.EXA_API_KEY;

if (!exaApiKey) {
  console.error('EXA_API_KEY is not set. Please set it in your environment variables.');
}

const exa = new Exa(exaApiKey);

/**
 * Fetches full text content for URLs with optional crawl configuration.
 *
 * Supports advanced retrieval options:
 * - liveCrawl: Fetch fresh content (not cached)
 * - subpages: Explore linked pages for more context
 * - subpageTargets: Focus subpage exploration on specific patterns
 *
 * @param urls An array of URL strings to fetch content for.
 * @param options Optional crawl configuration for live crawling and subpage exploration.
 * @returns Array of results, one per URL, with success status and full text (or error)
 */
export async function fetchFullTextContentsWithOptions(
  urls: string[],
  options?: {
    liveCrawl?: 'auto' | 'always' | 'never';
    subpages?: number;
    subpageTargets?: string[];
  }
): Promise<Array<{ url: string; fullText: string | null; success: boolean; error?: { message: string; name: string; statusCode?: number } }>> {
  const logger = getLogger();
  const toolName = 'ExaContentsClient';

  if (!urls || urls.length === 0) {
    return [];
  }

  // Console: fetch call details
  console.log(`   [${toolName}] Fetching ${urls.length} URLs...`);
  if (options?.liveCrawl) console.log(`   [${toolName}]   liveCrawl: ${options.liveCrawl}`);
  if (options?.subpages) console.log(`   [${toolName}]   subpages: ${options.subpages}`);

  logger?.logToolInternalStep(toolName, 'EXA_CONTENTS_API_BATCH_START', {
    urlCount: urls.length,
    urlsToFetch: urls,
    crawlOptions: options,
  });

  try {
    // Build Exa getContents options with optional crawl features
    const exaOptions: Record<string, unknown> = { text: true };
    
    // Live crawl: fetch fresh content instead of cached
    if (options?.liveCrawl) {
      exaOptions.livecrawl = options.liveCrawl;
    }
    
    // Subpages: explore N linked pages for more context
    if (options?.subpages !== undefined) {
      exaOptions.subpages = options.subpages;
    }
    
    // Subpage targets: filter which subpages to explore (e.g., /docs/, /api/)
    if (options?.subpageTargets && options.subpageTargets.length > 0) {
      exaOptions.subpage_target = options.subpageTargets;
    }

    // Single batch call with crawl options (may take longer due to live crawling)
    const exaResults = await exaRateLimiter.execute(() => 
      exa.getContents(urls, exaOptions)
    );

    logger?.logToolInternalStep(toolName, 'EXA_CONTENTS_API_BATCH_SUCCESS', {
      requestedUrlCount: urls.length,
      receivedResultsCount: exaResults.results?.length || 0,
      crawlOptionsUsed: options,
      sampleUrlsProcessed: exaResults.results?.slice(0,3).map(r => r.url)
    });

    // Console: fetch results
    console.log(`   [${toolName}] Fetch complete: ${exaResults.results?.length || 0}/${urls.length} returned`);

    const processedResults = urls.map(requestedUrl => {
      const resultForUrl = exaResults.results?.find(r => r.url === requestedUrl);
      
      if (resultForUrl) {
        const textContent = resultForUrl.text || null;
        const isSuccess = !!textContent && textContent.length > 0;
        let errorForUrl: { message: string; name: string } | undefined = undefined;

        if (!isSuccess && textContent === null) {
            errorForUrl = { message: 'No text content returned or content was null', name: 'NoContentError' };
        }

        return {
          url: requestedUrl,
          fullText: textContent,
          success: isSuccess,
          error: errorForUrl 
        };
      } else {
        return {
          url: requestedUrl,
          fullText: null,
          success: false,
          error: { message: 'URL not found in Exa batch response', name: 'ExaContentMismatchError' }
        };
      }
    });

    return processedResults;

  } catch (error: unknown) {
    logger?.logToolInternalStep(toolName, 'EXA_CONTENTS_API_BATCH_ERROR', {
      urlCount: urls.length,
      urlsAttempted: urls,
      crawlOptions: options,
      error: error instanceof Error ? { message: error.message, name: error.name, stack: error.stack?.substring(0, 200) } : String(error),
    });
    console.error(`[${toolName}] Error calling Exa getContents API with crawl options for URLs:`, urls, error);
    return urls.map(url => ({
      url,
      fullText: null,
      success: false,
      error: error instanceof Error ? { message: error.message, name: error.name, statusCode: (error as Error & { status?: number }).status } : { message: String(error), name: 'ExaBatchError' },
    }));
  }
}

/**
 * Executes a Deep Search using Exa's searchAndContents API.
 *
 * Deep Search (type: 'deep') provides:
 * - Main query + up to 5 additional queries for comprehensive coverage
 * - Query-aware context summaries for each result
 * - Automatic query expansion and intelligent ranking
 *
 * @param config Deep Search configuration with main + additional queries
 * @returns Array of search hits with context summaries
 */
export async function searchDeep(
  config: ExaDeepSearchConfig
): Promise<ExaDeepSearchResponse> {
  const logger = getLogger();
  const toolName = 'ExaDeepSearchClient';

  // Build Exa SDK options for deep search
  const sdkOptions: Record<string, unknown> = {
    type: 'deep',
    numResults: 10,
    context: true,          // Query-aware extractive summaries
    text: false,            // Don't fetch full text yet (selective fetch later)
  };

  // Add additional queries (max 5 per Exa limit)
  if (config.additionalQueries && config.additionalQueries.length > 0) {
    sdkOptions.additionalQueries = config.additionalQueries.slice(0, 5);
  }

  // Add optional filters
  if (config.category) sdkOptions.category = config.category;
  if (config.startPublishedDate) sdkOptions.startPublishedDate = config.startPublishedDate;
  if (config.endPublishedDate) sdkOptions.endPublishedDate = config.endPublishedDate;
  if (config.includeText) sdkOptions.includeText = [config.includeText];
  if (config.excludeText) sdkOptions.excludeText = [config.excludeText];

  // Console: Deep Search call details
  console.log(`   [${toolName}] Deep Search starting...`);
  console.log(`   [${toolName}]   Main: "${config.mainQuery}"`);
  if (config.additionalQueries?.length) {
    config.additionalQueries.forEach((q, i) => {
      console.log(`   [${toolName}]   +${i + 1}: "${q}"`);
    });
  }
  if (config.category) console.log(`   [${toolName}]   Category: ${config.category}`);
  if (config.startPublishedDate || config.endPublishedDate) {
    console.log(`   [${toolName}]   Date range: ${config.startPublishedDate ?? 'any'} → ${config.endPublishedDate ?? 'now'}`);
  }

  logger?.logToolInternalStep(toolName, 'EXA_DEEP_SEARCH_START', {
    mainQuery: config.mainQuery,
    additionalQueries: config.additionalQueries,
    options: sdkOptions,
  });

  try {
    // Rate-limited execution: single call for all queries
    const response = await exaRateLimiter.execute(() =>
      exa.searchAndContents(config.mainQuery, sdkOptions)
    );

    // Console: Deep Search results
    console.log(`   [${toolName}] Deep Search complete: ${response.results?.length || 0} results`);

    logger?.logToolInternalStep(toolName, 'EXA_DEEP_SEARCH_SUCCESS', {
      mainQuery: config.mainQuery,
      resultsCount: response.results?.length || 0,
    });

    // Transform Exa's response to our format
    const results: ExaDeepSearchHit[] = (response.results || []).map((hit) => ({
      url: hit.url,
      title: hit.title,
      publishedDate: hit.publishedDate,
      author: hit.author,
      exaScore: hit.score,
    }));

    // Context is at response level, not per-hit
    const context = (response as unknown as { context?: string }).context || '';

    return { results, context };
  } catch (error: unknown) {
    logger?.logToolInternalStep(toolName, 'EXA_DEEP_SEARCH_ERROR', {
      mainQuery: config.mainQuery,
      error: error instanceof Error ? { message: error.message, name: error.name } : String(error),
    });
    throw error;
  }
}
