'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import { pipelineData, modelColors } from '../lib/pipeline-data'
import { CodeViewer } from './code-viewer'
import { PipelineFlow } from './pipeline-flow'
import {
  Brain,
  Wrench,
  FileText,
  Layers,
  Cpu,
  Settings
} from 'lucide-react'

interface PrimaryAgentViewProps {
  systemPrompt: string | null
  routeFile: string | null
  thinkToolFile: string | null
  researcherFile: string | null
  onPhaseClick: (phaseId: string) => void
}

type TabId = 'overview' | 'system-prompt' | 'route' | 'think-tool' | 'researcher'

export function PrimaryAgentView({
  systemPrompt,
  routeFile,
  thinkToolFile,
  researcherFile,
  onPhaseClick,
}: PrimaryAgentViewProps) {
  const [activeTab, setActiveTab] = useState<TabId>('overview')
  const { primaryAgent } = pipelineData
  const colors = modelColors[primaryAgent.modelLabel]

  const tabs = [
    { id: 'overview' as const, label: 'Overview', icon: <Layers className="h-4 w-4" /> },
    { id: 'system-prompt' as const, label: 'System Prompt', icon: <FileText className="h-4 w-4" /> },
    { id: 'route' as const, label: 'Route Handler', icon: <Settings className="h-4 w-4" /> },
    { id: 'think-tool' as const, label: 'Think Tool', icon: <Brain className="h-4 w-4" /> },
    { id: 'researcher' as const, label: 'Researcher Tool', icon: <Wrench className="h-4 w-4" /> },
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-bold">Primary Agent</h2>
              <span className={cn(
                'text-xs px-2 py-1 rounded-md font-medium',
                colors?.bg, colors?.text, colors?.border, 'border'
              )}>
                {primaryAgent.modelLabel}
              </span>
            </div>
            <p className="text-muted-foreground mt-2 max-w-2xl">
              The orchestrator that receives user questions and crafts briefings for the researcher tool.
              Uses extended thinking with a {primaryAgent.thinkingBudget.toLocaleString()} token budget.
            </p>
          </div>
        </div>

        {/* Quick Info */}
        <div className="flex flex-wrap gap-3">
          <div className="text-xs bg-muted/50 px-3 py-1.5 rounded-md flex items-center gap-2">
            <Cpu className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-muted-foreground">Model:</span>{' '}
            <code className="font-mono text-foreground">{primaryAgent.model}</code>
          </div>
          <div className="text-xs bg-muted/50 px-3 py-1.5 rounded-md flex items-center gap-2">
            <Brain className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-muted-foreground">Thinking:</span>{' '}
            <code className="font-mono text-foreground">{primaryAgent.thinkingBudget.toLocaleString()} tokens</code>
          </div>
          <div className="text-xs bg-muted/50 px-3 py-1.5 rounded-md flex items-center gap-2">
            <Wrench className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-muted-foreground">Tools:</span>{' '}
            <span className="font-mono text-foreground">{primaryAgent.tools.length}</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b">
        <div className="flex gap-1 overflow-x-auto">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'flex items-center gap-2 px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px whitespace-nowrap',
                activeTab === tab.id
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground hover:border-muted-foreground/30'
              )}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {activeTab === 'overview' && (
        <div className="space-y-8">
          {/* Tools Grid */}
          <div>
            <h3 className="text-lg font-semibold mb-4">Available Tools</h3>
            <div className="grid gap-4 md:grid-cols-2">
              {primaryAgent.tools.map(tool => (
                <div
                  key={tool.id}
                  className="p-4 rounded-xl border bg-card hover:border-primary/50 transition-colors"
                >
                  <div className="flex items-center gap-2 mb-2">
                    {tool.id === 'think' ? (
                      <Brain className="h-5 w-5 text-violet-500" />
                    ) : (
                      <Wrench className="h-5 w-5 text-blue-500" />
                    )}
                    <span className="font-semibold">{tool.name}</span>
                  </div>
                  <p className="text-sm text-muted-foreground">{tool.description}</p>
                  <div className="mt-3 text-xs text-muted-foreground font-mono">
                    {tool.file.split('/').pop()}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Pipeline Flow */}
          <div>
            <h3 className="text-lg font-semibold mb-4">Research Pipeline Flow</h3>
            <p className="text-sm text-muted-foreground mb-6">
              When the researcher tool is invoked, each objective flows through this pipeline.
              Click a phase to view its implementation details.
            </p>
            <div className="flex justify-center">
              <PipelineFlow onPhaseClick={onPhaseClick} />
            </div>
          </div>
        </div>
      )}

      {activeTab === 'system-prompt' && systemPrompt && (
        <CodeViewer
          code={systemPrompt}
          language="typescript"
          filename="systemPrompt.ts"
          maxHeight="calc(100vh - 380px)"
        />
      )}

      {activeTab === 'route' && routeFile && (
        <CodeViewer
          code={routeFile}
          language="typescript"
          filename="route.ts"
          maxHeight="calc(100vh - 380px)"
        />
      )}

      {activeTab === 'think-tool' && thinkToolFile && (
        <CodeViewer
          code={thinkToolFile}
          language="typescript"
          filename="think-tool.ts"
          maxHeight="calc(100vh - 380px)"
        />
      )}

      {activeTab === 'researcher' && researcherFile && (
        <CodeViewer
          code={researcherFile}
          language="typescript"
          filename="researcher.ts"
          maxHeight="calc(100vh - 380px)"
        />
      )}
    </div>
  )
}
