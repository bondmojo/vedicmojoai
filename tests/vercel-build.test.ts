// Vercel's build must apply migrations in production, and only there. Without
// this a deploy can ship code that reads a column the database does not have.
// The real script runs here against stub `prisma` / `next` binaries.

import { spawnSync } from 'child_process'
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const root = path.resolve(__dirname, '..')

let dir: string

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'vercel-build-'))
  for (const name of ['prisma', 'next']) {
    const stub = path.join(dir, name)
    // Logs the call, then fails if it matches FAIL_ON.
    writeFileSync(stub, `#!/bin/sh\necho "${name} $*" >> "$CALLS"\n[ "${name} $*" != "$FAIL_ON" ]\n`)
    chmodSync(stub, 0o755)
  }
})

afterEach(() => rmSync(dir, { recursive: true, force: true }))

function build(vercelEnv: string | undefined, failOn = '') {
  const calls = path.join(dir, 'calls.log')
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PATH: `${dir}${path.delimiter}${process.env.PATH}`,
    CALLS: calls,
    FAIL_ON: failOn,
    VERCEL_ENV: vercelEnv,
  }
  if (vercelEnv === undefined) delete env.VERCEL_ENV

  const result = spawnSync('sh', ['scripts/vercel-build.sh'], { cwd: root, env })
  return {
    status: result.status,
    calls: existsSync(calls) ? readFileSync(calls, 'utf8').trim().split('\n') : [],
  }
}

describe('Vercel build', () => {
  it('is what Vercel is configured to run', () => {
    const vercel = JSON.parse(readFileSync(path.join(root, 'vercel.json'), 'utf8'))
    const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
    expect(vercel.buildCommand).toBe('npm run vercel-build')
    expect(pkg.scripts['vercel-build']).toBe('sh scripts/vercel-build.sh')
  })

  it('applies migrations in production, after a successful build', () => {
    expect(build('production')).toEqual({
      status: 0,
      calls: ['prisma generate', 'next build', 'prisma migrate deploy'],
    })
  })

  it.each(['preview', 'development'])('never migrates on a %s build', (env) => {
    expect(build(env)).toEqual({ status: 0, calls: ['prisma generate', 'next build'] })
  })

  it('leaves the database alone when the build fails', () => {
    const result = build('production', 'next build')
    expect(result.status).not.toBe(0)
    expect(result.calls).not.toContain('prisma migrate deploy')
  })

  it('fails the deployment when a migration fails', () => {
    expect(build('production', 'prisma migrate deploy').status).not.toBe(0)
  })

  it('fails, rather than skipping migrations, when VERCEL_ENV is missing', () => {
    const result = build(undefined)
    expect(result.status).not.toBe(0)
    expect(result.calls).toEqual([])
  })
})
