import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Requirements 1.9: derived modules, routes, MCP tools and UI decide behaviour
 * from the settings record and the model's capabilities, never by comparing
 * preset IDs. This scans production sources for an ID comparison.
 */
const ROOTS = ['engine', 'app', 'lib', 'mcp/src', 'components']
/**
 * The development-only oracle harness checks the *declared identity of an
 * external candidate export* (rejecting a Drik export offered as SSS). It is
 * not a feature branch and is never imported by a route.
 */
const ALLOWED = [path.join('engine', 'compute', 'verification', 'sssOracleComparison.ts')]
const PRESET_ID = /(['"])(drik_lahiri_v1|surya_siddhanta_makaranda_v1)\1/
const COMPARISON = /(===|!==|==|!=)\s*(['"])(drik_lahiri_v1|surya_siddhanta_makaranda_v1)\2|(['"])(drik_lahiri_v1|surya_siddhanta_makaranda_v1)\4\s*(===|!==|==|!=)|case\s+(['"])(drik_lahiri_v1|surya_siddhanta_makaranda_v1)\7/

function sourceFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return entry.name === 'node_modules' || entry.name === 'dist' ? [] : sourceFiles(full)
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name) ? [full] : []
  })
}

describe('no preset-ID branches', () => {
  it('never compares a preset ID in production code', () => {
    const offenders: string[] = []
    for (const root of ROOTS) {
      for (const file of sourceFiles(path.resolve(root))) {
        if (ALLOWED.some((allowed) => file.endsWith(allowed))) continue
        const lines = fs.readFileSync(file, 'utf8').split('\n')
        lines.forEach((line, index) => {
          if (PRESET_ID.test(line) && COMPARISON.test(line)) offenders.push(`${file}:${index + 1}: ${line.trim()}`)
        })
      }
    }
    expect(offenders).toEqual([])
  })
})
