/**
 * Saving charts in any calculation system (spec surya-siddhanta-makaranda,
 * Requirement 6): identity, stored provenance, the save route, in-place edits,
 * chart lists and matchmaking. The engine is real; only auth and the database
 * are mocked.
 */

import crypto from 'crypto'
import { Prisma } from '@prisma/client'
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/auth', () => ({ resolveRequestUser: vi.fn() }))
vi.mock('@/lib/db', () => ({
  prisma: {
    unifiedChart: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
    compatibilityMatch: { create: vi.fn() },
  },
}))

import { POST as fromCompute } from '@/app/api/unified-charts/from-compute/route'
import { GET as getChart } from '@/app/api/unified-charts/[id]/route'
import { GET as listCharts } from '@/app/api/unified-charts/route'
import { POST as createMatch } from '@/app/api/matchmaking/route'
import { POST as previewMatch } from '@/app/api/matchmaking/preview/route'
import { computeFullChart } from '@/engine/compute'
import {
  DRIK_LAHIRI_V1,
  SURYA_SIDDHANTA_MAKARANDA_V1,
  resolveCalculationSettings,
  type CalculationSettings,
} from '@/engine/compute/profiles'
import type { BirthInput, ComputedChart } from '@/engine/compute/types'
import { resolveRequestUser } from '@/lib/auth'
import { canonicalJson } from '@/lib/canonical-json'
import { buildChartInputV1FromUnified, mapComputedToUnified } from '@/lib/chart-mapper'
import { resolveStoredChartSettings, usesGregorianMeanDasha, type StoredChartProvenance } from '@/lib/chart-settings'
import { prisma } from '@/lib/db'

const DRIK = 'drik_lahiri_v1'
const SSS = 'surya_siddhanta_makaranda_v1'
const SSS_SETTINGS = SURYA_SIDDHANTA_MAKARANDA_V1.settings
const DRIK_JHORA_SETTINGS = resolveCalculationSettings({ sunriseMode: 'jhora' }).settings

/** Invented birth data. */
const BIRTH: BirthInput = {
  name: 'Saved Test',
  date: '1990-05-15',
  time: '10:30:00',
  timezone: 5.5,
  latitude: 26.9,
  longitude: 75.8,
}

const NO_DASHAS = { balance_years: 0, mahadashas: [] }

function request(url: string, body?: unknown): NextRequest {
  return new NextRequest(`http://localhost${url}`, body === undefined ? {} : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function hashOf(chart: ComputedChart): string {
  return mapComputedToUnified(chart, NO_DASHAS, 'Saved Test').chartHash as string
}

function stored(settings: CalculationSettings, componentVersions: Record<string, string> = {}): StoredChartProvenance {
  // Through JSON, as the column comes back.
  return JSON.parse(JSON.stringify({
    calculationPreset: null,
    calculationSettings: { settings, componentVersions },
    birthInput: BIRTH,
    sunriseMode: 'precise',
  }))
}

const drikChart = computeFullChart({ ...BIRTH, calculationProfile: DRIK })
const sssChart = computeFullChart({ ...BIRTH, calculationProfile: SSS })

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(resolveRequestUser).mockResolvedValue('user-1')
  vi.stubEnv('ENABLE_SSS_CALCULATION', 'true')
})
afterEach(() => vi.unstubAllEnvs())

describe('chart identity', () => {
  it('keeps the original Drik hash payload', () => {
    const payload = {
      source: 'compute',
      date: drikChart.input.date,
      time: drikChart.input.time,
      timezone: 5.5,
      latitude: 26.9,
      longitude: 75.8,
      sunriseMode: 'precise',
    }
    expect(hashOf(drikChart)).toBe(crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex'))
    expect(hashOf(computeFullChart(BIRTH))).toBe(hashOf(drikChart))
  })

  it('gives the same birth data a different identity in each system', () => {
    expect(hashOf(sssChart)).not.toBe(hashOf(drikChart))
    expect(hashOf(computeFullChart({ ...BIRTH, calculationProfile: SSS }))).toBe(hashOf(sssChart))
  })

  it('does not depend on key order, the preset or the name', () => {
    const { settings, componentVersions } = sssChart.calculationSettings
    const reversed = Object.fromEntries(Object.entries(settings).reverse()) as unknown as CalculationSettings
    const same = { ...sssChart, calculationSettings: { ...sssChart.calculationSettings, preset: null, settings: reversed, componentVersions } }
    expect(hashOf(same)).toBe(hashOf(sssChart))
    expect(mapComputedToUnified(sssChart, NO_DASHAS, 'Another name').chartHash).toBe(hashOf(sssChart))
  })

  it('changes when a component version changes', () => {
    const newer = {
      ...sssChart,
      calculationSettings: { ...sssChart.calculationSettings, componentVersions: { ...sssChart.calculationSettings.componentVersions, planetaryModel: 'next' } },
    }
    expect(hashOf(newer)).not.toBe(hashOf(sssChart))
  })

  it('canonicalJson sorts keys at every level and keeps array order', () => {
    expect(canonicalJson({ b: [2, 1], a: { d: 1, c: null } })).toBe('{"a":{"c":null,"d":1},"b":[2,1]}')
  })
})

describe('stored provenance', () => {
  it('writes the preset, its version, the settings and the component versions', () => {
    const row = mapComputedToUnified(sssChart, NO_DASHAS, 'Saved Test')
    expect(row).toMatchObject({
      calculationPreset: SSS,
      calculationPresetVersion: SURYA_SIDDHANTA_MAKARANDA_V1.version,
      calculationSettings: { settings: SSS_SETTINGS, componentVersions: sssChart.calculationSettings.componentVersions },
    })
    expect(mapComputedToUnified(drikChart, NO_DASHAS, 'Saved Test')).toMatchObject({ calculationPreset: DRIK })
  })

  it('reads the settings back, the column before birthInput', () => {
    expect(resolveStoredChartSettings(stored(SSS_SETTINGS))).toEqual({ preset: SURYA_SIDDHANTA_MAKARANDA_V1, settings: SSS_SETTINGS })
    expect(resolveStoredChartSettings(stored(DRIK_JHORA_SETTINGS)).settings).toEqual(DRIK_JHORA_SETTINGS)
  })

  it('falls back to birthInput, then to legacy Drik', () => {
    const row = { calculationPreset: null, calculationSettings: null, sunriseMode: 'jhora' }
    expect(resolveStoredChartSettings({ ...row, birthInput: { ...BIRTH, sunriseMode: 'precise', calculationProfile: SSS } }).settings).toEqual(SSS_SETTINGS)
    expect(resolveStoredChartSettings({ ...row, birthInput: BIRTH }).settings).toEqual(DRIK_JHORA_SETTINGS)
    expect(resolveStoredChartSettings({ ...row, birthInput: null }).settings).toEqual(DRIK_JHORA_SETTINGS)
  })

  it('refuses an unreadable record instead of guessing Drik', () => {
    expect(() => resolveStoredChartSettings({ ...stored(SSS_SETTINGS), calculationSettings: {} })).toThrow()
    expect(() => resolveStoredChartSettings({ ...stored(SSS_SETTINGS), calculationSettings: { settings: { ...SSS_SETTINGS, planetaryModel: 'kp' } } })).toThrow()
  })

  it('keeps the Gregorian dasha backfills away from SSS charts', () => {
    expect(usesGregorianMeanDasha(stored(DRIK_LAHIRI_V1.settings))).toBe(true)
    expect(usesGregorianMeanDasha(stored(SSS_SETTINGS))).toBe(false)
  })

  it('names the system in ChartInputV1, with the Drik text unchanged', () => {
    const systemFor = (chart: ComputedChart) => {
      const row = JSON.parse(JSON.stringify(mapComputedToUnified(chart, NO_DASHAS, 'Saved Test')))
      return buildChartInputV1FromUnified({
        ...row,
        chartInputV1: null,
        birthDatetime: new Date(row.birthDatetime),
        settings: resolveStoredChartSettings(row).settings,
      })?.meta.system
    }
    expect(systemFor(drikChart)).toBe('Vedic (Jyotish) — Lahiri Ayanamsha')
    expect(systemFor(sssChart)).toBe('Vedic (Jyotish) — Sri Surya Siddhanta — Generalized Makaranda, Sri Surya Siddhanta Ayanamsha')
  })
})

describe('POST /api/unified-charts/from-compute', () => {
  beforeEach(() => {
    vi.mocked(prisma.unifiedChart.findUnique).mockResolvedValue(null)
    vi.mocked(prisma.unifiedChart.create).mockImplementation((({ data }: { data: Record<string, unknown> }) =>
      Promise.resolve({ ...data, id: 'chart-new', createdAt: new Date() })) as never)
  })

  it('saves an SSS chart with its own dasha tree', async () => {
    const response = await fromCompute(request('/api/unified-charts/from-compute', { ...BIRTH, calculationProfile: SSS }))
    expect(response.status).toBe(201)
    const { data } = vi.mocked(prisma.unifiedChart.create).mock.calls[0][0] as unknown as { data: Record<string, any> }
    expect(data).toMatchObject({ userId: 'user-1', calculationPreset: SSS, chartHash: hashOf(sssChart) })
    // The home page reloads a saved chart in the system named here.
    expect(data.birthInput.calculationProfile).toBe(SSS)
    expect(data.dashaTree.fractionalDashaStatus).toBe('complete')
    expect(data.dashaTree.mahadashas).toHaveLength(9)
    expect(data.dashaTree.mahadashas[1].antardashas).toHaveLength(9)
  })

  it('answers 400 where the deployment has not enabled SSS, and still saves Drik', async () => {
    vi.stubEnv('ENABLE_SSS_CALCULATION', '')
    const refused = await fromCompute(request('/api/unified-charts/from-compute', { ...BIRTH, calculationProfile: SSS }))
    expect(refused.status).toBe(400)
    expect(await refused.json()).toMatchObject({ code: 'CALCULATION_SETTINGS_UNSUPPORTED', axis: 'planetaryModel' })
    expect(prisma.unifiedChart.create).not.toHaveBeenCalled()

    const saved = await fromCompute(request('/api/unified-charts/from-compute', BIRTH))
    expect(saved.status).toBe(201)
  })

  it('never changes the system of a saved chart', async () => {
    vi.mocked(prisma.unifiedChart.findFirst).mockResolvedValue({ id: 'chart-1', name: 'Old', ...stored(DRIK_LAHIRI_V1.settings) } as never)
    const response = await fromCompute(request('/api/unified-charts/from-compute', {
      ...BIRTH,
      calculationProfile: SSS,
      existingChartId: 'b1dd76ce-4a90-4a81-8f47-38d3913cbd5d',
    }))
    expect(response.status).toBe(422)
    expect(await response.json()).toMatchObject({ code: 'CALCULATION_SYSTEM_CHANGED' })
    expect(prisma.unifiedChart.update).not.toHaveBeenCalled()
    expect(prisma.unifiedChart.create).not.toHaveBeenCalled()
  })

  it('still lets a Drik chart switch its sunrise mode in place', async () => {
    vi.mocked(prisma.unifiedChart.findFirst).mockResolvedValue({ id: 'chart-1', name: 'Old', ...stored(DRIK_LAHIRI_V1.settings) } as never)
    vi.mocked(prisma.unifiedChart.update).mockResolvedValue({ id: 'chart-1', name: 'Old', lagna: 'Cancer', birthDatetime: new Date(), createdAt: new Date() } as never)
    const response = await fromCompute(request('/api/unified-charts/from-compute', {
      ...BIRTH,
      sunriseMode: 'jhora',
      existingChartId: 'b1dd76ce-4a90-4a81-8f47-38d3913cbd5d',
    }))
    expect(response.status).toBe(200)
    expect(prisma.unifiedChart.update).toHaveBeenCalledOnce()
  })
})

describe('chart list and detail name the system', () => {
  const row = (provenance: StoredChartProvenance, source = 'compute') => ({
    id: `chart-${source}`, userId: 'user-1', name: 'Saved Test', source, lagna: 'Cancer', gender: null,
    lagnaLongitude: new Prisma.Decimal(100), moonLongitude: new Prisma.Decimal(270), ayanamsa: new Prisma.Decimal(22),
    birthDatetime: new Date(), createdAt: new Date(), updatedAt: new Date(),
    pipelineRuns: [], _count: { pipelineRuns: 0 }, ...provenance,
  })

  it('GET /api/unified-charts: labels computed charts, nothing for pasted or unreadable ones', async () => {
    vi.mocked(prisma.unifiedChart.findMany).mockResolvedValue([
      row(stored(SSS_SETTINGS)),
      row({ calculationPreset: null, calculationSettings: null, birthInput: null, sunriseMode: 'precise' }, 'paste'),
      row({ ...stored(SSS_SETTINGS), calculationSettings: {} }),
    ] as never)
    const response = await listCharts(request('/api/unified-charts'))
    expect(response.status).toBe(200)
    const systems = (await response.json()).map((chart: { calculationSystem: unknown }) => chart.calculationSystem)
    expect(systems).toEqual([
      { preset: SSS, system: 'Sri Surya Siddhanta — Generalized Makaranda', ayanamsa: 'Sri Surya Siddhanta' },
      null,
      null,
    ])
  })

  it('GET /api/unified-charts/[id]: lists what the system does not support', async () => {
    vi.mocked(prisma.unifiedChart.findUnique).mockResolvedValue(row(stored(SSS_SETTINGS)) as never)
    const sss = await (await getChart(request('/api/unified-charts/x'), { params: { id: 'x' } })).json()
    expect(sss.unsupportedFeatures.map(({ feature }: { feature: string }) => feature))
      .toEqual(['chara_dasha', 'varshaphal', 'gochar_range', 'timeline', 'duration_analysis', 'ai_analysis'])

    vi.mocked(prisma.unifiedChart.findUnique).mockResolvedValue(row(stored(DRIK_LAHIRI_V1.settings)) as never)
    const drik = await (await getChart(request('/api/unified-charts/x'), { params: { id: 'x' } })).json()
    expect(drik.unsupportedFeatures).toEqual([])
  })
})

describe('matchmaking only scores charts from one system (requirements 6.7)', () => {
  const BRIDE = 'b1dd76ce-4a90-4a81-8f47-38d3913cbd5d'
  const GROOM = '8f14e45f-ceea-467a-9f5e-6f0f1c3b2a10'

  function pair(bride: StoredChartProvenance, groom: StoredChartProvenance) {
    vi.mocked(prisma.unifiedChart.findUnique).mockImplementation((({ where: { id } }: { where: { id: string } }) =>
      Promise.resolve({
        id, userId: 'user-1', name: id === BRIDE ? 'Bride' : 'Groom', source: 'paste',
        moonLongitude: new Prisma.Decimal(id === BRIDE ? 123.4567 : 247.1234),
        lagna: 'Aries', planets: null, relationships: null, ...(id === BRIDE ? bride : groom),
      })) as never)
    return { brideChartId: BRIDE, groomChartId: GROOM }
  }

  it.each([['preview', previewMatch], ['create', createMatch]])('%s: a mixed pair is 422 and is not stored', async (_name, post) => {
    const response = await post(request('/api/matchmaking', pair(stored(DRIK_LAHIRI_V1.settings), stored(SSS_SETTINGS))))
    expect(response.status).toBe(422)
    const body = await response.json()
    expect(body.code).toBe('CALCULATION_SYSTEM_MISMATCH')
    expect(body.error).toContain('"Groom" is Sri Surya Siddhanta')
    expect(prisma.compatibilityMatch.create).not.toHaveBeenCalled()
  })

  it('scores two SSS charts, and Drik charts with different sunrise modes', async () => {
    for (const [bride, groom] of [
      [stored(SSS_SETTINGS), stored(SSS_SETTINGS)],
      [stored(DRIK_LAHIRI_V1.settings), stored(DRIK_JHORA_SETTINGS)],
    ]) {
      expect((await previewMatch(request('/api/matchmaking/preview', pair(bride, groom)))).status).toBe(200)
    }
  })

  it('compares component versions only when both charts recorded them', async () => {
    const v1 = stored(SSS_SETTINGS, { planetaryModel: '1' })
    const cases: [StoredChartProvenance, number][] = [
      [stored(SSS_SETTINGS, { planetaryModel: '2' }), 422],
      [stored(SSS_SETTINGS, { planetaryModel: '1' }), 200],
      [stored(SSS_SETTINGS), 200],
    ]
    for (const [other, status] of cases) {
      expect((await previewMatch(request('/api/matchmaking/preview', pair(v1, other)))).status).toBe(status)
    }
  })
})
