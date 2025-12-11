// app/visualizer/lib/pipeline-data.ts

/**
 * Static data model for the pipeline visualizer.
 * Defines the structure and file paths for each component.
 */

export interface PipelinePhase {
  id: string
  name: string
  shortName: string
  description: string
  model: string | null  // null for external services
  modelLabel: string
  color: string  // Tailwind color class
  files: {
    prompt?: string
    promptExport?: string
    schema?: string
    schemaExport?: string
    agent: string
    agentExport: string
    types?: string
    config?: string
    configExport?: string
  }
}

export interface PrimaryAgentTool {
  id: string
  name: string
  description: string
  file: string
  hasSchema: boolean
}

export interface PipelineData {
  primaryAgent: {
    systemPromptFile: string
    routeFile: string
    model: string
    modelLabel: string
    thinkingBudget: number
    tools: PrimaryAgentTool[]
  }
  phases: PipelinePhase[]
}

// Base path for the research orchestrator tool
const ORCHESTRATOR_BASE = 'app/api/chat/tools/researchOrchestratorTool'

export const pipelineData: PipelineData = {
  primaryAgent: {
    systemPromptFile: 'app/api/chat/systemPrompt.ts',
    routeFile: 'app/api/chat/route.ts',
    model: 'claude-opus-4-5-20251101',
    modelLabel: 'Opus 4.5',
    thinkingBudget: 16000,
    tools: [
      {
        id: 'think',
        name: 'thinkTool',
        description: 'Private reasoning space for analysis, planning, and first principles thinking',
        file: 'app/api/chat/tools/thinkTool/think-tool.ts',
        hasSchema: true,
      },
      {
        id: 'researcher',
        name: 'researcher',
        description: 'Specialist research agent - each call is a complete briefing with no memory',
        file: 'app/api/chat/tools/researcher/researcher.ts',
        hasSchema: true,
      },
    ],
  },
  phases: [
    {
      id: 'query-generation',
      name: 'Query Generation',
      shortName: 'Query Gen',
      description: 'Transforms research objective into semantic search queries optimized for Exa Deep Search',
      model: 'claude-opus-4-5-20251101',
      modelLabel: 'Opus 4.5',
      color: 'violet',
      files: {
        prompt: `${ORCHESTRATOR_BASE}/queryGeneration/prompt.ts`,
        promptExport: 'getQueryGenerationPrompt',
        schema: `${ORCHESTRATOR_BASE}/queryGeneration/schema.ts`,
        schemaExport: 'queryGenerationOutputSchema',
        agent: `${ORCHESTRATOR_BASE}/queryGeneration/agent.ts`,
        agentExport: 'generateQueriesForObjective',
        types: `${ORCHESTRATOR_BASE}/queryGeneration/types.ts`,
      },
    },
    {
      id: 'deep-search',
      name: 'Deep Search',
      shortName: 'Search',
      description: 'Executes queries via Exa API. Returns results with response-level context summaries.',
      model: null,
      modelLabel: 'Exa API',
      color: 'blue',
      files: {
        agent: `${ORCHESTRATOR_BASE}/exaSearch/exaClient.ts`,
        agentExport: 'searchDeep',
        types: `${ORCHESTRATOR_BASE}/exaSearch/types.ts`,
        config: `${ORCHESTRATOR_BASE}/exaSearch/config.ts`,
        configExport: 'EXA_DEEP_SEARCH_OPTIONS',
      },
    },
    {
      id: 'assessment',
      name: 'Assessment',
      shortName: 'Assess',
      description: 'Evaluates context sufficiency and makes extract/skip decisions per document',
      model: 'claude-opus-4-5-20251101',
      modelLabel: 'Opus 4.5',
      color: 'violet',
      files: {
        prompt: `${ORCHESTRATOR_BASE}/opusAssessment/prompt.ts`,
        promptExport: 'getOpusAssessmentPrompt',
        schema: `${ORCHESTRATOR_BASE}/opusAssessment/schema.ts`,
        schemaExport: 'opusAssessmentOutputSchema',
        agent: `${ORCHESTRATOR_BASE}/opusAssessment/agent.ts`,
        agentExport: 'assessDocuments',
        types: `${ORCHESTRATOR_BASE}/opusAssessment/types.ts`,
      },
    },
    {
      id: 'selective-fetch',
      name: 'Selective Fetch',
      shortName: 'Fetch',
      description: 'Retrieves full text only for documents marked "extract". Supports crawl options.',
      model: null,
      modelLabel: 'Exa API',
      color: 'blue',
      files: {
        agent: `${ORCHESTRATOR_BASE}/exaSearch/exaClient.ts`,
        agentExport: 'fetchFullTextContentsWithOptions',
      },
    },
    {
      id: 'extraction',
      name: 'Extraction',
      shortName: 'Extract',
      description: 'Parallel targeted extraction with 50 max concurrency. Each extraction is isolated.',
      model: 'claude-haiku-4-5-20251001',
      modelLabel: 'Haiku 4.5',
      color: 'emerald',
      files: {
        prompt: `${ORCHESTRATOR_BASE}/sonnetExtraction/prompt.ts`,
        promptExport: 'getSonnetExtractionPrompt',
        schema: `${ORCHESTRATOR_BASE}/sonnetExtraction/schema.ts`,
        schemaExport: 'extractionOutputSchema',
        agent: `${ORCHESTRATOR_BASE}/sonnetExtraction/agent.ts`,
        agentExport: 'extractDocumentsBatch',
        types: `${ORCHESTRATOR_BASE}/sonnetExtraction/types.ts`,
      },
    },
    {
      id: 'synthesis',
      name: 'Final Synthesis',
      shortName: 'Synthesize',
      description: 'Generates final markdown report with heterogeneous input (extracted + context-only)',
      model: 'claude-sonnet-4-5-20250929',
      modelLabel: 'Sonnet 4.5',
      color: 'amber',
      files: {
        prompt: `${ORCHESTRATOR_BASE}/finalSynthesis/prompt.ts`,
        promptExport: 'getFinalSynthesisPrompt',
        agent: `${ORCHESTRATOR_BASE}/finalSynthesis/agent.ts`,
        agentExport: 'generateFinalReport',
        types: `${ORCHESTRATOR_BASE}/finalSynthesis/types.ts`,
      },
    },
  ],
}

// Additional files that are important for understanding the pipeline
export const supplementaryFiles = {
  orchestrator: `${ORCHESTRATOR_BASE}/researchOrchestrator.ts`,
  constants: `${ORCHESTRATOR_BASE}/constants.ts`,
  researchStrategy: `${ORCHESTRATOR_BASE}/researchStrategy/schema.ts`,
  researcherEntry: 'app/api/chat/tools/researcher/researcher.ts',
}

// Model color mapping for consistent styling
export const modelColors: Record<string, { bg: string; text: string; border: string }> = {
  'Opus 4.5': {
    bg: 'bg-violet-500/10',
    text: 'text-violet-600 dark:text-violet-400',
    border: 'border-violet-500/20',
  },
  'Sonnet 4.5': {
    bg: 'bg-amber-500/10',
    text: 'text-amber-600 dark:text-amber-400',
    border: 'border-amber-500/20',
  },
  'Haiku 4.5': {
    bg: 'bg-emerald-500/10',
    text: 'text-emerald-600 dark:text-emerald-400',
    border: 'border-emerald-500/20',
  },
  'Exa API': {
    bg: 'bg-blue-500/10',
    text: 'text-blue-600 dark:text-blue-400',
    border: 'border-blue-500/20',
  },
}
