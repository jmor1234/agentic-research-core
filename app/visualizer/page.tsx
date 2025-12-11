import { readProjectFile } from './lib/file-reader'
import { pipelineData, supplementaryFiles } from './lib/pipeline-data'
import { VisualizerClient } from './visualizer-client'

// Types for file data
export interface FileData {
  primaryAgent: {
    systemPrompt: string | null
    route: string | null
    thinkTool: string | null
    researcher: string | null
  }
  phases: Record<string, {
    prompt: string | null
    schema: string | null
    agent: string | null
    types: string | null
    config: string | null
  }>
  orchestrator: string | null
}

async function loadAllFiles(): Promise<FileData> {
  // Load primary agent files
  const [systemPrompt, route, thinkTool, researcher] = await Promise.all([
    readProjectFile(pipelineData.primaryAgent.systemPromptFile),
    readProjectFile(pipelineData.primaryAgent.routeFile),
    readProjectFile(pipelineData.primaryAgent.tools[0].file),
    readProjectFile(pipelineData.primaryAgent.tools[1].file),
  ])

  // Load phase files
  const phasePromises = pipelineData.phases.map(async (phase) => {
    const [prompt, schema, agent, types, config] = await Promise.all([
      phase.files.prompt ? readProjectFile(phase.files.prompt) : Promise.resolve(null),
      phase.files.schema ? readProjectFile(phase.files.schema) : Promise.resolve(null),
      readProjectFile(phase.files.agent),
      phase.files.types ? readProjectFile(phase.files.types) : Promise.resolve(null),
      phase.files.config ? readProjectFile(phase.files.config) : Promise.resolve(null),
    ])

    return {
      id: phase.id,
      files: { prompt, schema, agent, types, config },
    }
  })

  const phaseResults = await Promise.all(phasePromises)
  const phases: FileData['phases'] = {}
  for (const result of phaseResults) {
    phases[result.id] = result.files
  }

  // Load orchestrator
  const orchestrator = await readProjectFile(supplementaryFiles.orchestrator)

  return {
    primaryAgent: {
      systemPrompt,
      route,
      thinkTool,
      researcher,
    },
    phases,
    orchestrator,
  }
}

export default async function VisualizerPage() {
  const fileData = await loadAllFiles()

  return <VisualizerClient fileData={fileData} />
}
