'use client'

import { useState } from 'react'
import { pipelineData } from './lib/pipeline-data'
import { PipelineNav } from './components/pipeline-nav'
import { PrimaryAgentView } from './components/primary-agent-view'
import { PhaseDetail } from './components/phase-detail'
import { CodeViewer } from './components/code-viewer'
import { ScrollArea } from '@/components/ui/scroll-area'
import type { FileData } from './page'

interface VisualizerClientProps {
  fileData: FileData
}

export function VisualizerClient({ fileData }: VisualizerClientProps) {
  const [activeSection, setActiveSection] = useState('primary-agent')

  const handleSectionChange = (section: string) => {
    setActiveSection(section)
  }

  const renderContent = () => {
    // Primary Agent view
    if (activeSection === 'primary-agent') {
      return (
        <PrimaryAgentView
          systemPrompt={fileData.primaryAgent.systemPrompt}
          routeFile={fileData.primaryAgent.route}
          thinkToolFile={fileData.primaryAgent.thinkTool}
          researcherFile={fileData.primaryAgent.researcher}
          onPhaseClick={handleSectionChange}
        />
      )
    }

    // Orchestrator view
    if (activeSection === 'orchestrator') {
      return (
        <div className="space-y-6">
          <div>
            <h2 className="text-2xl font-bold">Research Orchestrator</h2>
            <p className="text-muted-foreground mt-2 max-w-2xl">
              The main orchestration logic that coordinates all phases of the research pipeline.
              Handles early termination, parallel execution, and graceful degradation.
            </p>
          </div>
          {fileData.orchestrator && (
            <CodeViewer
              code={fileData.orchestrator}
              language="typescript"
              filename="researchOrchestrator.ts"
              maxHeight="calc(100vh - 280px)"
            />
          )}
        </div>
      )
    }

    // Phase detail view
    const phase = pipelineData.phases.find(p => p.id === activeSection)
    if (phase) {
      const phaseFiles = fileData.phases[phase.id]
      return (
        <PhaseDetail
          phase={phase}
          files={phaseFiles || { prompt: null, schema: null, agent: null, types: null }}
        />
      )
    }

    return null
  }

  return (
    <div className="flex h-screen">
      <PipelineNav
        activeSection={activeSection}
        onSectionChange={handleSectionChange}
      />
      <main className="flex-1 overflow-hidden">
        <ScrollArea className="h-full">
          <div className="p-8 max-w-5xl">
            {renderContent()}
          </div>
        </ScrollArea>
      </main>
    </div>
  )
}
