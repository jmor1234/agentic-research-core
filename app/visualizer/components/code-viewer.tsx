'use client'

import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'
import { oneLight } from 'react-syntax-highlighter/dist/esm/styles/prism'
import { useTheme } from 'next-themes'
import { useState, useEffect } from 'react'
import { cn } from '@/lib/utils'
import { Copy, Check, FileCode } from 'lucide-react'

interface CodeViewerProps {
  code: string
  language?: string
  filename?: string
  className?: string
  maxHeight?: string
  showLineNumbers?: boolean
}

export function CodeViewer({
  code,
  language = 'typescript',
  filename,
  className,
  maxHeight = '600px',
  showLineNumbers = true,
}: CodeViewerProps) {
  const { resolvedTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  // Prevent hydration mismatch
  if (!mounted) {
    return (
      <div className={cn('rounded-lg border bg-muted/40 animate-pulse', className)} style={{ height: '200px' }} />
    )
  }

  const style = resolvedTheme === 'dark' ? oneDark : oneLight
  const lineCount = code.split('\n').length

  return (
    <div className={cn(
      'group relative rounded-xl border overflow-hidden',
      resolvedTheme === 'dark' ? 'bg-[#1e1e1e]' : 'bg-[#fafafa]',
      className
    )}>
      {/* Header */}
      {filename && (
        <div className={cn(
          'flex items-center justify-between px-4 py-2.5 border-b',
          resolvedTheme === 'dark' ? 'bg-[#252526] border-[#3c3c3c]' : 'bg-[#f3f3f3] border-[#e5e5e5]'
        )}>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <FileCode className="h-4 w-4" />
            <span className="font-mono font-medium">{filename}</span>
            <span className="text-xs opacity-60">({lineCount} lines)</span>
          </div>
          <button
            onClick={handleCopy}
            className={cn(
              'flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium transition-colors rounded-md',
              copied
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
            )}
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </button>
        </div>
      )}

      {/* Code */}
      <div className="overflow-auto" style={{ maxHeight }}>
        <SyntaxHighlighter
          language={language}
          style={style}
          showLineNumbers={showLineNumbers}
          customStyle={{
            margin: 0,
            padding: '1rem',
            background: 'transparent',
            fontSize: '0.8125rem',
            lineHeight: '1.7',
          }}
          lineNumberStyle={{
            minWidth: '3.5em',
            paddingRight: '1.25em',
            color: resolvedTheme === 'dark' ? '#5a5a5a' : '#b0b0b0',
            userSelect: 'none',
          }}
          wrapLongLines={false}
        >
          {code}
        </SyntaxHighlighter>
      </div>

      {/* Copy button (when no header) */}
      {!filename && (
        <button
          onClick={handleCopy}
          className="absolute top-3 right-3 p-2 text-muted-foreground hover:text-foreground transition-all rounded-lg hover:bg-muted/80 opacity-0 group-hover:opacity-100"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
        </button>
      )}
    </div>
  )
}
