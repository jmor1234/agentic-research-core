import Exa from 'exa-js';
import { getLogger } from '@/app/api/chat/lib/traceLogger';
import type { ExaCategory } from '../constants';
import type { ExaSearchConfig, ExaSearchHit } from './types';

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

// Options type for the Exa SDK search() call (URL-only search)
interface ExaSDKSearchOptions {
  numResults?: number;
  includeDomains?: string[];
  excludeDomains?: string[];
  startCrawlDate?: string;
  endCrawlDate?: string;
  startPublishedDate?: string;
  endPublishedDate?: string;
  type?: 'auto';
  category?: ExaCategory;
  includeText?: string;  // Exact text that MUST appear in results
  excludeText?: string;  // Exact text that MUST NOT appear in results
  text?: boolean;        // Opt out of content retrieval (SDK returns content by default)
}

/**
 * Executes a search query using the Exa SDK and returns processed results.
 *
 * This is the discovery phase: we get URLs + metadata, not full content yet.
 *
 * Key features:
 * - Uses 'auto' type for intelligent routing between search methods
 * - Category filtering narrows domain (e.g., research papers, companies)
 * - includeText/excludeText for exact phrase filtering
 * - Date constraints filter by publication recency
 * - Rate-limited to respect API constraints
 *
 * Returns: Array of search hits with URLs, titles, and Exa relevance scores
 */
export async function searchExa(
  config: ExaSearchConfig
): Promise<ExaSearchHit[]> {
  const logger = getLogger();
  const toolName = 'ExaSearchClient';

  // Build Exa SDK options from our config
  // text: false opts out of content retrieval (SDK returns content by default since Oct 2025)
  // We fetch content separately after URL deduplication for efficiency
  const sdkOptions: ExaSDKSearchOptions = {
    numResults: config.numResults,
    type: config.type,
    text: false,
  };
  if (config.category) sdkOptions.category = config.category;
  if (config.startPublishedDate) sdkOptions.startPublishedDate = config.startPublishedDate;
  if (config.endPublishedDate) sdkOptions.endPublishedDate = config.endPublishedDate;
  if (config.includeText) sdkOptions.includeText = config.includeText;
  if (config.excludeText) sdkOptions.excludeText = config.excludeText;

  logger?.logToolInternalStep(toolName, 'EXA_SEARCH_API_CALL_START', {
    query: config.query,
    options: sdkOptions,
  });

  try {
    // Rate-limited execution: queued and spaced to respect API limits
    const response = await exaRateLimiter.execute(() =>
      exa.search(config.query, sdkOptions as Parameters<typeof exa.search>[1])
    );

    logger?.logToolInternalStep(toolName, 'EXA_SEARCH_API_CALL_SUCCESS', {
      query: config.query,
      resultsCount: response.results?.length || 0,
    });

    // Transform Exa's response to our simplified hit format
    // We only need URL + metadata here; full text comes in next phase
    return (response.results || []).map((hit) => ({
      url: hit.url,
      title: hit.title,
      publishedDate: hit.publishedDate,
      author: hit.author,
      exaScore: hit.score, // Exa's relevance score
    }));
  } catch (error: unknown) {
    logger?.logToolInternalStep(toolName, 'EXA_SEARCH_API_CALL_ERROR', {
      query: config.query,
      error: error instanceof Error ? { message: error.message, name: error.name } : String(error),
    });
    throw error; // Propagate to executor for graceful handling
  }
}

/**
 * Fetches the full textual content for a batch of URLs using Exa's getContents API.
 * 
 * This is the content retrieval phase: after discovering URLs via search, we fetch full text.
 * 
 * Why this matters:
 * - Signal quality assessment requires full text (snippets aren't enough)
 * - Exa handles content extraction (no scraping/parsing on our side)
 * - Batch API call is efficient (up to 100 URLs at once)
 * 
 * How it works:
 * - Single API call fetches all URLs in batch
 * - Rate-limited through shared limiter
 * - Each URL gets individual success/failure tracking
 * - Returns normalized format regardless of Exa's response structure
 * 
 * @param urls An array of URL strings to fetch content for.
 * @returns Array of results, one per URL, with success status and full text (or error)
 */
export async function fetchFullTextContents(
  urls: string[]
): Promise<Array<{ url: string; fullText: string | null; success: boolean; error?: { message: string; name: string; statusCode?: number } }>> {
  const logger = getLogger();
  const toolName = 'ExaContentsClient';

  if (!urls || urls.length === 0) {
    return [];
  }

  logger?.logToolInternalStep(toolName, 'EXA_CONTENTS_API_BATCH_START', {
    urlCount: urls.length,
    urlsToFetch: urls,
  });

  try {
    // Single batch call to Exa (handles all URLs at once)
    // Rate-limited through shared queue
    const exaResults = await exaRateLimiter.execute(() => 
      exa.getContents(urls, { text: true })
    );

    logger?.logToolInternalStep(toolName, 'EXA_CONTENTS_API_BATCH_SUCCESS', {
      requestedUrlCount: urls.length,
      receivedResultsCount: exaResults.results?.length || 0,
      sampleUrlsProcessed: exaResults.results?.slice(0,3).map(r => r.url)
    });

    // Map each requested URL to its result (or failure)
    // This ensures we return one result per input URL, maintaining order
    const processedResults = urls.map(requestedUrl => {
      const resultForUrl = exaResults.results?.find(r => r.url === requestedUrl);
      
      if (resultForUrl) {
        const textContent = resultForUrl.text || null;
        const isSuccess = !!textContent && textContent.length > 0;
        let errorForUrl: { message: string; name: string } | undefined = undefined;

        // Track failure reason if no content returned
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
        // URL was requested but not in Exa's response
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
    // Batch-level failure: all URLs fail together
    // Return individual failures for each URL to maintain contract
    logger?.logToolInternalStep(toolName, 'EXA_CONTENTS_API_BATCH_ERROR', {
      urlCount: urls.length,
      urlsAttempted: urls,
      error: error instanceof Error ? { message: error.message, name: error.name, stack: error.stack?.substring(0, 200) } : String(error),
    });
    console.error(`[${toolName}] Error calling Exa getContents API for URLs:`, urls, error);
    return urls.map(url => ({
      url,
      fullText: null,
      success: false,
      error: error instanceof Error ? { message: error.message, name: error.name, statusCode: (error as Error & { status?: number }).status } : { message: String(error), name: 'ExaBatchError' },
    }));
  }
}

/**
 * Enhanced version of fetchFullTextContents that supports crawl options.
 * 
 * Used by targetedExtraction tool for deep content retrieval:
 * - liveCrawl: Fetch fresh content (not cached)
 * - subpages: Explore linked pages for more context
 * - subpageTargets: Focus subpage exploration on specific patterns
 * 
 * Why separate from basic fetch:
 * - Research orchestrator uses cached, fast retrieval
 * - Targeted extraction needs fresh, deep content when user explicitly requests URLs
 * - Crawl options add latency but increase content quality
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


