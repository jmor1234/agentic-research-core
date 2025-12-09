// app/visualizer/lib/file-reader.ts

import { readFile } from 'fs/promises'
import { join } from 'path'

/**
 * Reads a file from the project root.
 * Returns null if file doesn't exist.
 */
export async function readProjectFile(relativePath: string): Promise<string | null> {
  try {
    const absolutePath = join(process.cwd(), relativePath)
    const content = await readFile(absolutePath, 'utf-8')
    return content
  } catch {
    console.warn(`Failed to read file: ${relativePath}`)
    return null
  }
}

/**
 * Extracts a specific export from a TypeScript file.
 * Handles both const exports and function exports.
 */
export function extractExport(content: string, exportName: string): string | null {
  // Try to find the export
  const patterns = [
    // export const NAME = ...
    new RegExp(`export\\s+const\\s+${exportName}\\s*=\\s*`, 's'),
    // export function NAME
    new RegExp(`export\\s+(?:async\\s+)?function\\s+${exportName}\\s*`, 's'),
    // export { NAME }
    new RegExp(`export\\s*\\{[^}]*\\b${exportName}\\b[^}]*\\}`, 's'),
  ]

  for (const pattern of patterns) {
    if (pattern.test(content)) {
      return content // Return full content since extraction is complex
    }
  }

  return null
}

/**
 * Extracts the string content from a template literal or regular string.
 * Useful for extracting prompt content.
 */
export function extractStringContent(content: string): string | null {
  // Match template literal
  const templateMatch = content.match(/`([\s\S]*?)`/)
  if (templateMatch) {
    return templateMatch[1]
  }

  // Match regular string
  const stringMatch = content.match(/['"]([^'"]*?)['"]/)
  if (stringMatch) {
    return stringMatch[1]
  }

  return null
}

/**
 * Extracts Zod schema definition from file content.
 */
export function extractZodSchema(content: string, schemaName: string): string | null {
  // Find the schema definition
  const schemaRegex = new RegExp(
    `export\\s+const\\s+${schemaName}\\s*=\\s*z\\.object\\(([\\s\\S]*?)\\)(?:\\s*\\.describe\\([^)]*\\))?;?`,
    'm'
  )

  const match = content.match(schemaRegex)
  if (match) {
    return `z.object(${match[1]})`
  }

  // Try simpler pattern
  const simpleRegex = new RegExp(
    `export\\s+const\\s+${schemaName}\\s*=\\s*(z\\.[\\s\\S]*?);?\\s*(?:export|$)`,
    'm'
  )
  const simpleMatch = content.match(simpleRegex)
  if (simpleMatch) {
    return simpleMatch[1].trim()
  }

  return null
}

/**
 * Gets line count and rough character count for a file
 */
export function getFileStats(content: string): { lines: number; chars: number } {
  return {
    lines: content.split('\n').length,
    chars: content.length,
  }
}
