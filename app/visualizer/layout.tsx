import { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Pipeline Visualizer | Agentic Research Core',
  description: 'Visualize and understand the agentic research pipeline architecture',
}

export default function VisualizerLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-background">
      {children}
    </div>
  )
}
