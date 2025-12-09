'use client'

import { cn } from '@/lib/utils'
import { pipelineData, modelColors } from '../lib/pipeline-data'
import { ArrowDown, GitBranch, ArrowRight } from 'lucide-react'

interface PipelineFlowProps {
  activePhase?: string
  onPhaseClick: (phaseId: string) => void
}

export function PipelineFlow({ activePhase, onPhaseClick }: PipelineFlowProps) {
  const phases = pipelineData.phases

  return (
    <div className="relative">
      {/* Flow Diagram */}
      <div className="flex flex-col items-center gap-2">
        {phases.map((phase, index) => {
          const colors = modelColors[phase.modelLabel]
          const isActive = activePhase === phase.id
          const isAssessment = phase.id === 'assessment'

          return (
            <div key={phase.id} className="flex flex-col items-center">
              {/* Phase Node */}
              <button
                onClick={() => onPhaseClick(phase.id)}
                className={cn(
                  'group relative flex items-center gap-4 w-full max-w-md px-5 py-4 rounded-xl border-2 transition-all',
                  isActive
                    ? 'border-primary bg-primary/5 shadow-lg shadow-primary/10'
                    : cn('hover:border-primary/50 bg-card', colors?.border),
                )}
              >
                {/* Phase Number */}
                <div className={cn(
                  'flex items-center justify-center w-8 h-8 rounded-lg text-sm font-bold',
                  isActive
                    ? 'bg-primary text-primary-foreground'
                    : cn(colors?.bg, colors?.text)
                )}>
                  {index + 1}
                </div>

                {/* Phase Info */}
                <div className="flex-1 text-left">
                  <div className="flex items-center gap-2">
                    <span className={cn(
                      'font-semibold',
                      isActive ? 'text-primary' : 'text-foreground'
                    )}>
                      {phase.name}
                    </span>
                    <span className={cn(
                      'text-[10px] px-1.5 py-0.5 rounded font-medium',
                      colors?.bg, colors?.text
                    )}>
                      {phase.modelLabel}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
                    {phase.description}
                  </p>
                </div>

                {/* Hover indicator */}
                <ArrowRight className={cn(
                  'h-4 w-4 transition-opacity',
                  isActive ? 'opacity-100 text-primary' : 'opacity-0 group-hover:opacity-50'
                )} />
              </button>

              {/* Connector */}
              {index < phases.length - 1 && (
                <div className="flex flex-col items-center py-1">
                  {isAssessment ? (
                    // Branch indicator after Assessment
                    <div className="flex items-center gap-2 py-2">
                      <div className="flex flex-col items-center">
                        <ArrowDown className="h-4 w-4 text-muted-foreground/50" />
                        <span className="text-[9px] text-muted-foreground px-1.5 py-0.5 rounded bg-muted mt-1">
                          extract needed
                        </span>
                      </div>
                      <GitBranch className="h-4 w-4 text-amber-500/70 rotate-90" />
                      <div className="flex flex-col items-center">
                        <span className="text-[9px] text-amber-600 dark:text-amber-400 px-1.5 py-0.5 rounded bg-amber-500/10">
                          context sufficient
                        </span>
                        <span className="text-[9px] text-muted-foreground mt-0.5">
                          → skip to synthesis
                        </span>
                      </div>
                    </div>
                  ) : (
                    <ArrowDown className="h-4 w-4 text-muted-foreground/40" />
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
