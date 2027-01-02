// Drik charts must be computed from the Swiss Ephemeris data files. When the
// library cannot find them it answers from its Moshier model without an error.
//
// These tests run unbundled, so they cannot prove that the *built* app finds the
// files: `npm run check:ephemeris` does that.

import { readFileSync } from 'fs'
import path from 'path'
import swisseph from 'swisseph-v2'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db', () => ({ prisma: { $queryRaw: vi.fn() } }))

const root = path.resolve(__dirname, '..')
const J2000 = 2451545

/** A fresh module instance: the provider remembers its first answer. */
async function freshProvider() {
  vi.resetModules()
  return import('@/engine/compute/astronomy/drikLahiri')
}

async function health() {
  const { prisma } = await import('@/lib/db')
  vi.mocked(prisma.$queryRaw).mockResolvedValue([])
  const { GET } = await import('@/app/api/health/route')
  const response = await GET()
  return { status: response.status, body: await response.json() }
}

beforeEach(() => {
  vi.stubEnv('VERCEL', '1') // skips the reports-directory check
  vi.stubEnv('SE_EPHE_PATH', '')
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  // The native library's path is process-wide state.
  swisseph.swe_set_ephe_path(path.join(root, 'node_modules/swisseph-v2/ephe'))
})

describe('Drik ephemeris source', () => {
  it('uses the Swiss files and logs nothing', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { ensureDrikEphemerisPath } = await freshProvider()

    expect(ensureDrikEphemerisPath()).toBe('swiss')
    expect(error).not.toHaveBeenCalled()
    expect((await health()).body).toEqual({
      status: 'healthy',
      checks: { database: 'ok', reports_dir: 'ok', ephemeris: 'ok' },
    })
  })

  it('reports a missing data folder once, without throwing or failing readiness', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(process, 'cwd').mockReturnValue('/nonexistent')
    const { ensureDrikEphemerisPath, drikLahiriProvider } = await freshProvider()

    expect(ensureDrikEphemerisPath()).toBe('moshier')
    expect(ensureDrikEphemerisPath()).toBe('moshier')
    expect(error).toHaveBeenCalledTimes(1)
    expect(error.mock.calls[0]![0]).toContain('/nonexistent/node_modules/swisseph-v2/ephe')
    expect(Number.isFinite(drikLahiriProvider.longitudeAt(J2000, 'Moon').longitude)).toBe(true)

    const { status, body } = await health()
    expect(status).toBe(200)
    expect(body).toMatchObject({ status: 'degraded', checks: { ephemeris: 'error' } })
  })

  it('the two models really differ, so the check above is not vacuous', async () => {
    const swiss = (await freshProvider()).drikLahiriProvider.longitudeAt(J2000, 'Rahu').longitude
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(process, 'cwd').mockReturnValue('/nonexistent')
    const moshier = (await freshProvider()).drikLahiriProvider.longitudeAt(J2000, 'Rahu').longitude

    expect(Math.abs(swiss - moshier) * 3600).toBeGreaterThan(0.1)
  })

  it('health answers per request instead of from the build', async () => {
    expect((await import('@/app/api/health/route')).dynamic).toBe('force-dynamic')
  })

  it('does not locate the files through a call that webpack rewrites', () => {
    const source = readFileSync(path.join(root, 'engine/compute/astronomy/drikLahiri.ts'), 'utf8')
    const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
    expect(code).not.toMatch(/require\s*\.\s*resolve|createRequire|import\.meta/)
  })
})
