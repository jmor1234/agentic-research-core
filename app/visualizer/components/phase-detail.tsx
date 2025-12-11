'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import { PipelinePhase, modelColors } from '../lib/pipeline-data'
import { CodeViewer } from './code-viewer'
import { FileCode, FileType, Braces, Code2, Settings } from 'lucide-react'

interface PhaseDetailProps {
  phase: PipelinePhase
  files: {
    prompt?: string | null
    schema?: string | null
    agent?: string | null
    types?: string | null
    config?: string | null
  }
}

type TabId = 'prompt' | 'schema' | 'agent' | 'types' | 'config'

interface Tab {
  id: TabId
  label: string
  icon: React.ReactNode
  file?: string
}

export function PhaseDetail({ phase, files }: PhaseDetailProps) {
  const colors = modelColors[phase.modelLabel]

  // Build available tabs based on what files exist
  const tabs: Tab[] = []

  if (files.prompt && phase.files.prompt) {
    tabs.push({
      id: 'prompt',
      label: 'Prompt',
      icon: <FileType className="h-4 w-4" />,
      file: phase.files.prompt,
    })
  }

  if (files.schema && phase.files.schema) {
    tabs.push({
      id: 'schema',
      label: 'Schema',
      icon: <Braces className="h-4 w-4" />,
      file: phase.files.schema,
    })
  }

  if (files.agent) {
    tabs.push({
      id: 'agent',
      label: 'Agent',
      icon: <Code2 className="h-4 w-4" />,
      file: phase.files.agent,
    })
  }

  if (files.types && phase.files.types) {
    tabs.push({
      id: 'types',
      label: 'Types',
      icon: <FileCode className="h-4 w-4" />,
      file: phase.files.types,
    })
  }

  if (files.config && phase.files.config) {
    tabs.push({
      id: 'config',
      label: 'Config',
      icon: <Settings className="h-4 w-4" />,
      file: phase.files.config,
    })
  }

  const [activeTab, setActiveTab] = useState<TabId>(tabs[0]?.id || 'agent')

  const getActiveContent = () => {
    switch (activeTab) {
      case 'prompt':
        return files.prompt
      case 'schema':
        return files.schema
      case 'agent':
        return files.agent
      case 'types':
        return files.types
      case 'config':
        return files.config
      default:
        return null
    }
  }

  const getActiveFile = () => {
    const tab = tabs.find(t => t.id === activeTab)
    return tab?.file
  }

  const content = getActiveContent()
  const filename = getActiveFile()

  return (
    <div className="space-y-6">
      {/* Phase Header */}
      <div className="space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-bold">{phase.name}</h2>
              <span className={cn(
                'text-xs px-2 py-1 rounded-md font-medium',
                colors?.bg, colors?.text, colors?.border, 'border'
              )}>
                {phase.modelLabel}
              </span>
            </div>
            <p className="text-muted-foreground mt-2 max-w-2xl">
              {phase.description}
            </p>
          </div>
        </div>

        {/* Quick Info */}
        <div className="flex flex-wrap gap-3">
          {phase.model && (
            <div className="text-xs bg-muted/50 px-3 py-1.5 rounded-md">
              <span className="text-muted-foreground">Model:</span>{' '}
              <code className="font-mono text-foreground">{phase.model}</code>
            </div>
          )}
          {phase.files.agentExport && (
            <div className="text-xs bg-muted/50 px-3 py-1.5 rounded-md">
              <span className="text-muted-foreground">Export:</span>{' '}
              <code className="font-mono text-foreground">{phase.files.agentExport}()</code>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      {tabs.length > 0 && (
        <div className="border-b">
          <div className="flex gap-1">
            {tabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'flex items-center gap-2 px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px',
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
      )}

      {/* Content */}
      {content ? (
        <CodeViewer
          code={content}
          language="typescript"
          filename={filename?.split('/').pop()}
          maxHeight="calc(100vh - 380px)"
        />
      ) : (
        <div className="flex items-center justify-center h-64 border rounded-lg bg-muted/20">
          <p className="text-muted-foreground">No content available for this tab</p>
        </div>
      )}

      {/* File Path */}
      {filename && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <FileCode className="h-3.5 w-3.5" />
          <code className="font-mono">{filename}</code>
        </div>
      )}
    </div>
  )
}
