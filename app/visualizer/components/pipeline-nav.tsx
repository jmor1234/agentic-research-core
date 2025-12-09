'use client'

import { cn } from '@/lib/utils'
import { pipelineData, modelColors } from '../lib/pipeline-data'
import { ModeToggle } from '@/components/ui/mode-toggle'
import {
  FileText,
  Layers,
  Home,
  Workflow
} from 'lucide-react'
import Link from 'next/link'

interface PipelineNavProps {
  activeSection: string
  onSectionChange: (section: string) => void
}

export function PipelineNav({ activeSection, onSectionChange }: PipelineNavProps) {
  return (
    <nav className="w-64 border-r bg-muted/30 flex flex-col h-screen sticky top-0">
      {/* Header */}
      <div className="p-4 border-b">
        <div className="flex items-center justify-between mb-3">
          <Link
            href="/chat"
            className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <Home className="h-3.5 w-3.5" />
            Back to Chat
          </Link>
          <ModeToggle />
        </div>
        <div className="flex items-center gap-2">
          <Workflow className="h-5 w-5 text-primary" />
          <h1 className="font-semibold text-lg">Pipeline Visualizer</h1>
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          Agentic Research Architecture
        </p>
      </div>

      {/* Navigation */}
      <div className="flex-1 overflow-auto p-3 space-y-6">
        {/* Primary Agent Section */}
        <div>
          <h2 className="text-xs font-medium text-muted-foreground uppercase tracking-wider px-2 mb-2">
            Primary Agent
          </h2>
          <button
            onClick={() => onSectionChange('primary-agent')}
            className={cn(
              'w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors',
              activeSection === 'primary-agent'
                ? 'bg-primary text-primary-foreground'
                : 'hover:bg-muted text-foreground'
            )}
          >
            <Layers className="h-4 w-4" />
            <span>Overview</span>
          </button>
        </div>

        {/* Pipeline Section */}
        <div>
          <h2 className="text-xs font-medium text-muted-foreground uppercase tracking-wider px-2 mb-2">
            Research Pipeline
          </h2>
          <div className="space-y-1">
            {pipelineData.phases.map((phase, index) => {
              const colors = modelColors[phase.modelLabel]
              const isActive = activeSection === phase.id

              return (
                <button
                  key={phase.id}
                  onClick={() => onSectionChange(phase.id)}
                  className={cn(
                    'w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all',
                    isActive
                      ? 'bg-primary text-primary-foreground'
                      : 'hover:bg-muted text-foreground'
                  )}
                >
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className={cn(
                      'flex items-center justify-center w-5 h-5 rounded text-xs font-medium',
                      isActive ? 'bg-primary-foreground/20' : 'bg-muted'
                    )}>
                      {index + 1}
                    </span>
                    <span className="truncate">{phase.shortName}</span>
                  </div>
                  <span className={cn(
                    'text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0',
                    isActive
                      ? 'bg-primary-foreground/20 text-primary-foreground'
                      : cn(colors?.bg, colors?.text)
                  )}>
                    {phase.modelLabel}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Supplementary Files Section */}
        <div>
          <h2 className="text-xs font-medium text-muted-foreground uppercase tracking-wider px-2 mb-2">
            Core Files
          </h2>
          <button
            onClick={() => onSectionChange('orchestrator')}
            className={cn(
              'w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors',
              activeSection === 'orchestrator'
                ? 'bg-primary text-primary-foreground'
                : 'hover:bg-muted text-foreground'
            )}
          >
            <FileText className="h-4 w-4" />
            <span>Orchestrator</span>
          </button>
        </div>
      </div>

      {/* Footer */}
      <div className="p-4 border-t">
        <div className="text-xs text-muted-foreground">
          <div className="flex items-center gap-2 mb-2">
            <span className="font-medium">Models:</span>
          </div>
          <div className="space-y-1">
            {Object.entries(modelColors).map(([model, colors]) => (
              <div key={model} className="flex items-center gap-2">
                <span className={cn('w-2 h-2 rounded-full', colors.bg, colors.border, 'border')} />
                <span>{model}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </nav>
  )
}
