// app/api/chat/tools/researchOrchestratorTool/researchOrchestrator.ts


import { getLogger } from "@/app/api/chat/lib/traceLogger";
import type { ResearchPlan } from "./researchStrategy/schema";
import { generateQueriesForObjective } from "./queryGeneration/agent";
import type { QueryGenerationOutput } from "./queryGeneration/schema";
import { searchDeep, fetchFullTextContentsWithOptions } from "./exaSearch/exaClient";
import type { ExaDeepSearchHit, ExaDeepSearchConfig } from "./exaSearch/types";
import { assessDocuments } from "./opusAssessment/agent";
import type { OpusAssessmentOutput, DocumentAssessment } from "./opusAssessment/types";
import { extractDocumentsBatch } from "./sonnetExtraction/agent";
import type { SonnetExtractionInput } from "./sonnetExtraction/types";
import { generateFinalReport } from "./finalSynthesis/agent";
import type { FinalSynthesisAgentOutput, SynthesisDocument } from "./finalSynthesis/types";

export interface ResearchExecutionResult {
  researchPlan: ResearchPlan;
  finalSynthesisReport: FinalSynthesisAgentOutput;
}

/**
 * New Research Pipeline:
 *
 * 1. Query Generation (Opus) → mainQuery + additionalQueries
 * 2. Deep Search (Exa) → hits with context summaries
 * 3. Opus Assessment → extract/skip decisions with objectives
 * 4. Selective Fetch → full text for 'extract' docs only
 * 5. Sonnet Extraction → parallel extraction (50 max)
 * 6. Synthesis (Sonnet) → heterogeneous input
 */
export async function orchestrateResearchExecution(
  researchPlan: ResearchPlan,
  currentDate: string,
  executionIndex?: number,
  objectiveId?: string
): Promise<ResearchExecutionResult> {
  const logger = getLogger();
  logger?.logToolInternalStep("ResearchOrchestrator", "START_RESEARCH_EXECUTION_PIPELINE", {
    researchPlanObjective: researchPlan.focusedObjective,
    focusAreasCount: researchPlan.focusAreas.length,
  });

  // Phase type for progress tracking
  type Phase = "query-generation" | "deep-search" | "assessment" | "fetching" | "extraction" | "synthesis";

  // Helper function to emit phase progress
  const emitPhaseProgress = (phase: Phase, status: 'starting' | 'active' | 'complete' | 'error', progress: number, details?: Record<string, unknown>) => {
    if (!objectiveId) return;
    const phaseId = `${objectiveId}-${phase}`;
    logger?.emitPhaseProgress(phaseId, {
      objective: researchPlan.focusedObjective,
      phase,
      status,
      progress,
      details: details as {
        current?: number; total?: number; description?: string;
        samples?: { url: string; title?: string; domain?: string }[];
        summary?: { queries: number; hits?: number; unique?: number };
        queries?: string[];
      },
    });

    // Also update objective progress
    logger?.emitObjectiveProgress(objectiveId, {
      objective: researchPlan.focusedObjective,
      status: 'active',
      phase,
      progress,
      focusAreas: researchPlan.focusAreas,
      keyEntities: researchPlan.keyEntities,
      categories: (researchPlan.recommendedCategories as string[]) || [],
    });
  };

  // ============================================================================
  // Phase 1: Query Generation (Opus)
  // ============================================================================
  logger?.startLogSection('query_generation_phase', executionIndex);
  console.log(`\n🔄 [ResearchOrchestrator] Phase 1: Query Generation for "${researchPlan.focusedObjective.substring(0, 70)}..."`);
  emitPhaseProgress('query-generation', 'starting', 0.05);
  logger?.emitOperation('Generating search queries...', { phase: 'query-generation', objective: researchPlan.focusedObjective });

  const generatedQueries: QueryGenerationOutput = await generateQueriesForObjective({
    focusedObjective: researchPlan.focusedObjective,
    focusAreas: researchPlan.focusAreas,
    keyEntities: researchPlan.keyEntities,
    currentDate,
    recommendedCategories: researchPlan.recommendedCategories,
    timeConstraints: researchPlan.timeContext
      ? {
          startDate: researchPlan.timeContext.startDate,
          endDate: researchPlan.timeContext.endDate,
          recencyRequired: researchPlan.timeContext.recencyRequired,
        }
      : undefined,
  });

  if (!generatedQueries || !generatedQueries.mainQuery) {
    logger?.logToolInternalStep('ResearchOrchestrator', 'EMPTY_QUERY_GENERATION', {});
    emitPhaseProgress('query-generation', 'error', 0.05);
    throw new Error('No queries generated for the research objective');
  }

  const totalQueries = 1 + generatedQueries.additionalQueries.length;
  const allQueryStrings = [generatedQueries.mainQuery, ...generatedQueries.additionalQueries];

  // Console: full query output
  console.log(`   ┌─ [Query Generation Output] ─────────────────────────────────`);
  console.log(`   │ Main Query: "${generatedQueries.mainQuery}"`);
  generatedQueries.additionalQueries.forEach((q, i) => {
    console.log(`   │ Additional ${i + 1}: "${q}"`);
  });
  if (generatedQueries.includeText) console.log(`   │ Include Filter: "${generatedQueries.includeText}"`);
  if (generatedQueries.excludeText) console.log(`   │ Exclude Filter: "${generatedQueries.excludeText}"`);
  console.log(`   └───────────────────────────────────────────────────────────────`);

  // TraceLogger: full query output
  logger?.logToolInternalStep('ResearchOrchestrator', 'QUERY_GENERATION_OUTPUT', generatedQueries);

  emitPhaseProgress('query-generation', 'complete', 0.15, {
    description: `Generated ${totalQueries} queries for Deep Search`,
    queries: allQueryStrings,
  });
  logger?.emitOperation(`Generated ${totalQueries} queries`, { phase: 'query-generation' });

  // ============================================================================
  // Phase 2: Deep Search (Exa)
  // ============================================================================
  logger?.startLogSection('deep_search_phase', executionIndex);
  console.log(`\n🔄 [ResearchOrchestrator] Phase 2: Deep Search with ${totalQueries} queries`);
  emitPhaseProgress('deep-search', 'starting', 0.15);
  logger?.emitOperation(`Executing Deep Search...`, { phase: 'deep-search', objective: researchPlan.focusedObjective });

  const deepSearchConfig: ExaDeepSearchConfig = {
    mainQuery: generatedQueries.mainQuery,
    additionalQueries: generatedQueries.additionalQueries,
    includeText: generatedQueries.includeText,
    excludeText: generatedQueries.excludeText,
    category: researchPlan.recommendedCategories?.[0],
    startPublishedDate: researchPlan.timeContext?.startDate,
    endPublishedDate: researchPlan.timeContext?.endDate,
  };

  const { results: searchResults, context: searchContext } = await searchDeep(deepSearchConfig);

  if (searchResults.length === 0) {
    emitPhaseProgress('deep-search', 'error', 0.15);
    throw new Error('Deep Search returned no results');
  }

  // Emit search results
  const searchSamples = searchResults.slice(0, 8).map((hit) => {
    let domain = '';
    try { domain = new URL(hit.url).hostname.replace(/^www\./, ''); } catch { /* ignore */ }
    return { url: hit.url, title: hit.title ?? undefined, domain };
  });

  emitPhaseProgress('deep-search', 'complete', 0.30, {
    description: `Found ${searchResults.length} documents`,
    samples: searchSamples,
    summary: { queries: totalQueries, hits: searchResults.length, unique: searchResults.length },
  });

  // Stream search hits collection
  logger?.emitCollectionUpdate(`${objectiveId}-search-hits`, {
    kind: 'search_hits',
    action: 'replace',
    total: searchResults.length,
    items: searchResults.slice(0, 50).map((hit) => {
      let domain = '';
      try { domain = new URL(hit.url).hostname.replace(/^www\./, ''); } catch { /* ignore */ }
      return { url: hit.url, title: hit.title ?? undefined, domain };
    }),
  });
  logger?.emitSources(objectiveId, { items: searchSamples });
  logger?.emitOperation(`Found ${searchResults.length} documents`, { phase: 'deep-search' });

  // Console: Deep Search results summary
  console.log(`   ┌─ [Deep Search Results: ${searchResults.length} documents] ────────────────`);
  searchResults.forEach((hit, i) => {
    let domain = '';
    try { domain = new URL(hit.url).hostname.replace(/^www\./, ''); } catch { /* ignore */ }
    console.log(`   │ ${String(i + 1).padStart(2)}. [${domain}] ${hit.title ?? 'Untitled'}`);
  });
  console.log(`   │`);
  console.log(`   │ Context: ${searchContext.length} chars (combined summaries for all results)`);
  console.log(`   └───────────────────────────────────────────────────────────────`);

  // TraceLogger: full search results
  logger?.logToolInternalStep('ResearchOrchestrator', 'DEEP_SEARCH_RESULTS', {
    count: searchResults.length,
    contextLength: searchContext.length,
    results: searchResults.map((hit) => ({
      url: hit.url,
      title: hit.title,
      publishedDate: hit.publishedDate,
      author: hit.author,
      exaScore: hit.exaScore,
    })),
  });

  // ============================================================================
  // Phase 3: Opus Assessment
  // ============================================================================
  logger?.startLogSection('assessment_phase', executionIndex);
  console.log(`\n🔄 [ResearchOrchestrator] Phase 3: Opus Assessment of ${searchResults.length} documents`);
  emitPhaseProgress('assessment', 'starting', 0.30);
  logger?.emitOperation(`Assessing ${searchResults.length} documents...`, { phase: 'assessment', objective: researchPlan.focusedObjective });

  const assessmentResult: OpusAssessmentOutput = await assessDocuments({
    focusedObjective: researchPlan.focusedObjective,
    focusAreas: researchPlan.focusAreas,
    keyEntities: researchPlan.keyEntities,
    currentDate,
    searchResults,
    searchContext,
  });

  const extractDocs = assessmentResult.documentAssessments.filter((d) => d.action === 'extract');
  const skipDocs = assessmentResult.documentAssessments.filter((d) => d.action === 'skip');

  // Console: each assessment decision
  console.log(`   ┌─ [Assessment Results: ${extractDocs.length} extract, ${skipDocs.length} skip] ────`);
  console.log(`   │ Rationale: ${assessmentResult.assessmentRationale.substring(0, 150)}...`);
  console.log(`   │`);
  assessmentResult.documentAssessments.forEach((doc, i) => {
    let domain = '';
    try { domain = new URL(doc.url).hostname.replace(/^www\./, ''); } catch { /* ignore */ }
    const action = doc.action === 'extract' ? '📥 EXTRACT' : '⏭️  SKIP';
    console.log(`   │ ${String(i + 1).padStart(2)}. ${action} [${domain}]`);
    if (doc.extractionObjective) {
      console.log(`   │     Objective: ${doc.extractionObjective.substring(0, 80)}...`);
    }
    if (doc.crawlOptions) {
      console.log(`   │     Crawl: ${JSON.stringify(doc.crawlOptions)}`);
    }
  });
  console.log(`   └───────────────────────────────────────────────────────────────`);

  // TraceLogger: full assessment output
  logger?.logToolInternalStep('ResearchOrchestrator', 'ASSESSMENT_OUTPUT', assessmentResult);

  // ============================================================================
  // Early Termination Check: Context Sufficient?
  // ============================================================================
  const shouldEarlyTerminate =
    assessmentResult.contextSufficiency.sufficient ||
    assessmentResult.documentAssessments.length === 0;

  if (shouldEarlyTerminate) {
    // Log early termination
    console.log(`   ┌─ [Early Termination: Context Sufficient] ────────────────────`);
    console.log(`   │ Rationale: ${assessmentResult.contextSufficiency.rationale}`);
    console.log(`   └───────────────────────────────────────────────────────────────`);

    logger?.logToolInternalStep('ResearchOrchestrator', 'EARLY_TERMINATION', {
      reason: assessmentResult.contextSufficiency.sufficient ? 'context_sufficient' : 'no_documents_to_extract',
      rationale: assessmentResult.contextSufficiency.rationale,
    });

    emitPhaseProgress('assessment', 'complete', 0.40, {
      description: 'Context sufficient - skipping extraction',
      earlyTermination: true,
    } as Record<string, unknown>);
    logger?.emitOperation('Context sufficient - skipping extraction', { phase: 'assessment' });

    // Build synthesis documents from search results (context-only)
    const synthesisDocuments: SynthesisDocument[] = searchResults.map((hit) => ({
      url: hit.url,
      title: hit.title ?? null,
      // No extraction field - context-only
    }));

    // Jump directly to synthesis
    logger?.startLogSection('synthesis_phase', executionIndex);
    console.log(`\n🔄 [ResearchOrchestrator] Phase 6: Final Synthesis (early path)`);
    emitPhaseProgress('synthesis', 'starting', 0.80);
    logger?.emitOperation(`Synthesizing from context summaries...`, { phase: 'synthesis', objective: researchPlan.focusedObjective });

    const finalReport: FinalSynthesisAgentOutput = await generateFinalReport({
      documents: synthesisDocuments,
      researchPlan: {
        focusedObjective: researchPlan.focusedObjective,
        focusAreas: researchPlan.focusAreas,
        keyEntities: researchPlan.keyEntities,
      },
      currentDate,
      searchContext,
    });

    // Console: synthesis output summary
    console.log(`   ┌─ [Synthesis Output (context-only)] ────────────────────────────`);
    console.log(`   │ Report length: ${finalReport.finalDocument.length} characters`);
    console.log(`   │ Preview: ${finalReport.finalDocument.substring(0, 200).replace(/\n/g, ' ')}...`);
    console.log(`   └───────────────────────────────────────────────────────────────`);

    logger?.logToolInternalStep('ResearchOrchestrator', 'SYNTHESIS_OUTPUT_EARLY', {
      reportLength: finalReport.finalDocument.length,
      report: finalReport.finalDocument,
      earlyTermination: true,
    });

    console.log(`🏁 [ResearchOrchestrator] Pipeline complete (early). ${searchResults.length} found → context sufficient → synthesized`);

    emitPhaseProgress('synthesis', 'complete', 1.0);

    // Emit final sources
    const finalSources = synthesisDocuments.slice(0, 30).map((doc) => {
      let domain = '';
      try { domain = new URL(doc.url).hostname.replace(/^www\./, ''); } catch { /* ignore */ }
      return { url: doc.url, title: doc.title ?? undefined, domain };
    });
    logger?.emitSources(objectiveId, { items: finalSources });
    logger?.emitOperation(`Research complete (context-only): ${researchPlan.focusedObjective}`, { phase: 'synthesis' });

    return {
      researchPlan,
      finalSynthesisReport: {
        finalDocument: finalReport.finalDocument,
      },
    };
  }

  // Normal path: proceed with fetch and extraction
  emitPhaseProgress('assessment', 'complete', 0.45, {
    description: `${extractDocs.length} to extract, ${skipDocs.length} context-only`,
  });
  logger?.emitOperation(`Assessment: ${extractDocs.length} extract, ${skipDocs.length} skip`, { phase: 'assessment' });

  // ============================================================================
  // Phase 4: Selective Fetch (only 'extract' docs)
  // ============================================================================
  logger?.startLogSection('fetching_phase', executionIndex);
  console.log(`\n🔄 [ResearchOrchestrator] Phase 4: Fetching full text for ${extractDocs.length} documents`);
  emitPhaseProgress('fetching', 'starting', 0.45);

  // Build fetch tasks with crawl options from assessment
  const fetchTasks: Array<{ url: string; assessment: DocumentAssessment }> = [];
  const assessmentByUrl = new Map<string, DocumentAssessment>();

  for (const assessment of extractDocs) {
    assessmentByUrl.set(assessment.url, assessment);
    fetchTasks.push({ url: assessment.url, assessment });
  }

  // Fetch with crawl options where specified
  const fetchedContents: Array<{ url: string; fullText: string | null; success: boolean }> = [];

  if (fetchTasks.length > 0) {
    logger?.emitOperation(`Fetching ${fetchTasks.length} documents...`, { phase: 'fetching' });

    // Group by similar crawl options for batch efficiency
    const tasksWithCrawl = fetchTasks.filter((t) => t.assessment.crawlOptions);
    const tasksWithoutCrawl = fetchTasks.filter((t) => !t.assessment.crawlOptions);

    // Fetch without crawl options first (faster)
    if (tasksWithoutCrawl.length > 0) {
      const urls = tasksWithoutCrawl.map((t) => t.url);
      const results = await fetchFullTextContentsWithOptions(urls);
      fetchedContents.push(...results);
    }

    // Fetch with crawl options (may be slower due to live crawl / subpages)
    for (const task of tasksWithCrawl) {
      const crawlOpts = task.assessment.crawlOptions;
      const results = await fetchFullTextContentsWithOptions(
        [task.url],
        {
          liveCrawl: crawlOpts?.liveCrawl ? 'always' : 'auto',
          subpages: crawlOpts?.subpages,
          subpageTargets: crawlOpts?.subpageTargets,
        }
      );
      fetchedContents.push(...results);
    }
  }

  const successfulFetches = fetchedContents.filter((f) => f.success && f.fullText);
  console.log(`   [Fetching] Retrieved ${successfulFetches.length}/${fetchTasks.length} documents`);

  emitPhaseProgress('fetching', 'complete', 0.55, {
    description: `Fetched ${successfulFetches.length}/${fetchTasks.length} documents`,
  });
  logger?.emitOperation(`Fetched ${successfulFetches.length} documents`, { phase: 'fetching' });

  // ============================================================================
  // Phase 5: Sonnet Extraction (parallel)
  // ============================================================================
  logger?.startLogSection('extraction_phase', executionIndex);
  console.log(`\n🔄 [ResearchOrchestrator] Phase 5: Sonnet Extraction for ${successfulFetches.length} documents`);
  emitPhaseProgress('extraction', 'starting', 0.55);

  // Build extraction inputs
  const extractionInputs: SonnetExtractionInput[] = [];
  const searchResultByUrl = new Map<string, ExaDeepSearchHit>();
  for (const hit of searchResults) {
    searchResultByUrl.set(hit.url, hit);
  }

  for (const fetched of successfulFetches) {
    const assessment = assessmentByUrl.get(fetched.url);
    const searchHit = searchResultByUrl.get(fetched.url);

    if (assessment && fetched.fullText) {
      extractionInputs.push({
        url: fetched.url,
        title: searchHit?.title ?? null,
        fullText: fetched.fullText,
        extractionObjective: assessment.extractionObjective || researchPlan.focusedObjective,
        focusedObjective: researchPlan.focusedObjective,
        currentDate,
      });
    }
  }

  logger?.emitOperation(`Extracting from ${extractionInputs.length} documents...`, { phase: 'extraction' });

  // Run batch extraction with concurrency limit
  const extractionResults = await extractDocumentsBatch(extractionInputs, 50);

  const successfulExtractions = extractionResults.filter((r) => r.result !== null);

  // Console: each extraction result
  console.log(`   ┌─ [Extraction Results: ${successfulExtractions.length}/${extractionInputs.length} successful] ──`);
  extractionResults.forEach(({ input, result }, i) => {
    let domain = '';
    try { domain = new URL(input.url).hostname.replace(/^www\./, ''); } catch { /* ignore */ }
    if (result) {
      console.log(`   │ ${String(i + 1).padStart(2)}. ✅ [${domain}] ${result.findings.length} findings`);
      console.log(`   │     Summary: ${result.summary.substring(0, 100).replace(/\n/g, ' ')}...`);
      result.findings.slice(0, 2).forEach((f, fi) => {
        console.log(`   │     Finding ${fi + 1}: ${f.insight.substring(0, 80).replace(/\n/g, ' ')}...`);
      });
      if (result.findings.length > 2) {
        console.log(`   │     ... and ${result.findings.length - 2} more findings`);
      }
    } else {
      console.log(`   │ ${String(i + 1).padStart(2)}. ❌ [${domain}] Extraction failed`);
    }
  });
  console.log(`   └───────────────────────────────────────────────────────────────`);

  // TraceLogger: full extraction results
  logger?.logToolInternalStep('ResearchOrchestrator', 'EXTRACTION_RESULTS', {
    total: extractionResults.length,
    successful: successfulExtractions.length,
    results: extractionResults.map(({ input, result }) => ({
      url: input.url,
      title: input.title,
      success: !!result,
      findingsCount: result?.findings.length ?? 0,
      findings: result?.findings,
      summary: result?.summary,
    })),
  });

  emitPhaseProgress('extraction', 'complete', 0.75, {
    description: `Extracted ${successfulExtractions.length}/${extractionInputs.length} documents`,
  });
  logger?.emitOperation(`Extracted ${successfulExtractions.length} documents`, { phase: 'extraction' });

  // ============================================================================
  // Phase 6: Synthesis (Sonnet)
  // ============================================================================
  logger?.startLogSection('synthesis_phase', executionIndex);
  console.log(`\n🔄 [ResearchOrchestrator] Phase 6: Final Synthesis`);
  emitPhaseProgress('synthesis', 'starting', 0.75);
  logger?.emitOperation(`Synthesizing research findings...`, { phase: 'synthesis', objective: researchPlan.focusedObjective });

  // Build synthesis documents
  // Documents with successful extraction get full findings; others are context-only (via searchContext)
  const synthesisDocuments: SynthesisDocument[] = [];

  // Add documents that were extracted (with or without successful extraction)
  for (const result of extractionResults) {
    if (result.result) {
      synthesisDocuments.push({
        url: result.input.url,
        title: result.input.title,
        extraction: result.result,
      });
    } else {
      // Extraction failed - still include for synthesis (context-only via searchContext)
      synthesisDocuments.push({
        url: result.input.url,
        title: result.input.title,
      });
    }
  }

  // Add skipped documents (they still contribute via searchContext)
  for (const skipAssessment of skipDocs) {
    const searchHit = searchResultByUrl.get(skipAssessment.url);
    synthesisDocuments.push({
      url: skipAssessment.url,
      title: searchHit?.title ?? null,
    });
  }

  if (synthesisDocuments.length === 0) {
    emitPhaseProgress('synthesis', 'error', 0.75);
    throw new Error('No documents available for synthesis');
  }

  const extractedCount = synthesisDocuments.filter((d) => d.extraction).length;
  const contextOnlyCount = synthesisDocuments.length - extractedCount;

  // Console: synthesis input summary
  console.log(`   ┌─ [Synthesis Input: ${synthesisDocuments.length} documents] ────────────────`);
  console.log(`   │ Extracted (deep): ${extractedCount} documents`);
  console.log(`   │ Context-only (breadth): ${contextOnlyCount} documents`);
  console.log(`   │`);
  synthesisDocuments.forEach((doc, i) => {
    let domain = '';
    try { domain = new URL(doc.url).hostname.replace(/^www\./, ''); } catch { /* ignore */ }
    const type = doc.extraction ? `📥 ${doc.extraction.findings.length} findings` : '📄 context-only';
    console.log(`   │ ${String(i + 1).padStart(2)}. [${domain}] ${type}`);
  });
  console.log(`   └───────────────────────────────────────────────────────────────`);

  // TraceLogger: synthesis input
  logger?.logToolInternalStep('ResearchOrchestrator', 'SYNTHESIS_INPUT', {
    extractedCount,
    contextOnlyCount,
    totalDocuments: synthesisDocuments.length,
    searchContextLength: searchContext.length,
    documents: synthesisDocuments.map((doc) => ({
      url: doc.url,
      title: doc.title,
      hasExtraction: !!doc.extraction,
      findingsCount: doc.extraction?.findings.length ?? 0,
    })),
  });

  emitPhaseProgress('synthesis', 'active', 0.85, {
    description: `Synthesizing ${synthesisDocuments.length} documents (${extractedCount} extracted, ${contextOnlyCount} context-only)`,
  });

  const finalReport: FinalSynthesisAgentOutput = await generateFinalReport({
    documents: synthesisDocuments,
    researchPlan: {
      focusedObjective: researchPlan.focusedObjective,
      focusAreas: researchPlan.focusAreas,
      keyEntities: researchPlan.keyEntities,
    },
    currentDate,
    searchContext,
  });

  // Console: synthesis output summary
  console.log(`   ┌─ [Synthesis Output] ─────────────────────────────────────────`);
  console.log(`   │ Report length: ${finalReport.finalDocument.length} characters`);
  console.log(`   │ Preview: ${finalReport.finalDocument.substring(0, 200).replace(/\n/g, ' ')}...`);
  console.log(`   └───────────────────────────────────────────────────────────────`);

  // TraceLogger: synthesis output
  logger?.logToolInternalStep('ResearchOrchestrator', 'SYNTHESIS_OUTPUT', {
    reportLength: finalReport.finalDocument.length,
    report: finalReport.finalDocument,
  });

  console.log(`🏁 [ResearchOrchestrator] Pipeline complete. ${searchResults.length} found → ${extractDocs.length} extracted → ${synthesisDocuments.length} synthesized`);

  // Final completion
  emitPhaseProgress('synthesis', 'complete', 1.0);

  // Emit final sources
  const finalSources = synthesisDocuments.slice(0, 30).map((doc) => {
    let domain = '';
    try { domain = new URL(doc.url).hostname.replace(/^www\./, ''); } catch { /* ignore */ }
    return { url: doc.url, title: doc.title ?? undefined, domain };
  });
  logger?.emitSources(objectiveId, { items: finalSources });
  logger?.emitOperation(`Research complete for: ${researchPlan.focusedObjective}`, { phase: 'synthesis' });

  return {
    researchPlan,
    finalSynthesisReport: {
      finalDocument: finalReport.finalDocument,
    },
  };
}
