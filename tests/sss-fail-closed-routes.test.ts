/**
 * Requirements 1.10 / 8.14 — with the SSS planetary model registered, every
 * route and MCP tool that would otherwise compute an unsupported or Drik-only
 * result for SSS settings returns its typed 422 (or a structured MCP
 * unsupported result). No Drik computation may run, and nothing may 500.
 */

import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/auth', () => ({ resolveRequestUser: vi.fn() }))
vi.mock('@/lib/db', () => ({
  prisma: {
    unifiedChart: { findUnique: vi.fn() },
    durationAnalysis: { create: vi.fn(), updateMany: vi.fn(), findMany: vi.fn() },
    chart: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
    pipelineRun: { create: vi.fn(), count: vi.fn() },
  },
}))
vi.mock('@vercel/functions', () => ({ waitUntil: vi.fn() }))

import { resolveRequestUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import * as varshaphalEngine from '@/engine/compute/varshaphal'
import * as chartSettings from '@/lib/chart-settings'
import * as profiles from '@/engine/compute/profiles'
import { assertFeatureSupported } from '@/engine/compute/astronomy'
import { isPlanetaryModelEnabled } from '@/lib/calculation-availability'
import { POST as computePost } from '@/app/api/compute/route'
import { POST as varshaphalPost } from '@/app/api/compute/varshaphal/route'
import { POST as gocharPost } from '@/app/api/gochar/route'
import { POST as timelinePost } from '@/app/api/timeline/route'
import { POST as durationPost } from '@/app/api/duration-analysis/route'
import { POST as analyzePost } from '@/app/api/unified-charts/[id]/analyze/route'
import { registerTools } from '../mcp/src/tools.js'
import { ApiError } from '../mcp/src/http.js'

const SSS = 'surya_siddhanta_makaranda_v1'
const CHART_ID = 'b1dd76ce-4a90-4a81-8f47-38d3913cbd5d'
const MOJO_BIRTH = {
  date: '1984-05-26',
  time: '07:00:00',
  timezone: 5.5,
  latitude: 24 + 53.3167 / 60,
  longitude: 74 + 37.6167 / 60,
}

function request(url: string, body: unknown): NextRequest {
  return new NextRequest(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

/** A saved chart whose stored provenance is the SSS preset. */
const SAVED_SSS_CHART = {
  id: CHART_ID,
  userId: 'user-1',
  source: 'compute',
  name: 'Mojo SSS',
  birthInput: { ...MOJO_BIRTH, sunriseMode: 'precise', calculationProfile: SSS },
  sunriseMode: 'precise',
  calculationPreset: SSS,
  calculationPresetVersion: '1.0.0',
  calculationSettings: { settings: profiles.SURYA_SIDDHANTA_MAKARANDA_V1.settings, componentVersions: {} },
  dashaTree: { balance_years: 1, mahadashas: [] },
  moonLongitude: 347.95,
  lagnaLongitude: 59.6,
  birthDatetime: new Date('1984-05-26T01:30:00Z'),
  divisionalCharts: [],
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(resolveRequestUser).mockResolvedValue('user-1')
  vi.mocked(prisma.unifiedChart.findUnique).mockResolvedValue(SAVED_SSS_CHART as never)
  // These tests exercise the guards behind the deployment opt-in; the
  // flag-off behaviour has its own block below.
  vi.stubEnv('ENABLE_SSS_CALCULATION', 'true')
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('SSS is off unless the deployment opts in (ENABLE_SSS_CALCULATION)', () => {
  beforeEach(() => {
    vi.stubEnv('ENABLE_SSS_CALCULATION', '')
  })

  it('POST /api/compute rejects SSS with a 400 naming the planetary-model axis', async () => {
    const response = await computePost(request('http://localhost/api/compute', { ...MOJO_BIRTH, calculationProfile: SSS }))
    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({
      code: 'CALCULATION_SETTINGS_UNSUPPORTED',
      axis: 'planetaryModel',
      calculationProfile: SSS,
    })
  })

  it('POST /api/compute/varshaphal rejects SSS with 400 before the 422 capability guard', async () => {
    const response = await varshaphalPost(request('http://localhost/api/compute/varshaphal', {
      ...MOJO_BIRTH,
      calculationProfile: SSS,
      varshaYear: 2026,
    }))
    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ code: 'CALCULATION_SETTINGS_UNSUPPORTED', axis: 'planetaryModel' })
  })

  it('POST /api/gochar rejects unsaved SSS birth data with 400', async () => {
    const response = await gocharPost(request('http://localhost/api/gochar', {
      dateFrom: '2024-01-01',
      dateTo: '2024-01-10',
      birthData: { ...MOJO_BIRTH, calculationProfile: SSS },
    }))
    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ code: 'CALCULATION_SETTINGS_UNSUPPORTED', axis: 'planetaryModel' })
  })

  it('leaves Drik untouched: same response shape, no unsupported entries', async () => {
    const response = await computePost(request('http://localhost/api/compute', { ...MOJO_BIRTH }))
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.chart.calculationProfile).toBe('drik_lahiri_v1')
    expect(body.dashaTree.mahadashas).toHaveLength(9)
    expect('unsupportedFeatures' in body).toBe(false)
  })

  it('accepts only an explicit true or 1', async () => {
    for (const value of ['true', 'TRUE', '1', ' true ']) {
      expect(isPlanetaryModelEnabled('sss_makaranda', { ENABLE_SSS_CALCULATION: value })).toBe(true)
    }
    for (const value of [undefined, '', 'false', '0', 'yes', 'production']) {
      expect(isPlanetaryModelEnabled('sss_makaranda', { ENABLE_SSS_CALCULATION: value })).toBe(false)
    }
    expect(isPlanetaryModelEnabled('drik', {})).toBe(true)
  })
})

describe('HTTP routes fail closed for SSS settings', () => {
  it('POST /api/compute: SSS natal chart and true-sidereal-year Vimshottari; Chara Dasha is a typed unsupported entry', async () => {
    const response = await computePost(request('http://localhost/api/compute', { ...MOJO_BIRTH, calculationProfile: SSS }))
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.chart.calculationProfile).toBe(SSS)
    expect(body.chart.calculationSettings.settings.planetaryModel).toBe('sss_makaranda')
    expect(body.dashaTree.fractionalDashaStatus).toBe('complete')
    // JHora's Mojo Ketu → Venus MD boundary, 1999-10-08 04:43:16 +05:30 (±2 s): not a YEAR_DAYS date.
    expect(Math.abs(Date.parse(body.dashaTree.mahadashas[1].start) - Date.parse('1999-10-08T04:43:16+05:30'))).toBeLessThanOrEqual(2000)
    expect(body.charaDasha).toBeNull()
    expect(body.unsupportedFeatures).toEqual([
      expect.objectContaining({ feature: 'chara_dasha', code: 'PROFILE_TEMPORAL_CONVENTION_UNRESOLVED', calculationProfile: SSS }),
      expect.objectContaining({ feature: 'varshaphal', code: 'PROFILE_TEMPORAL_CONVENTION_UNRESOLVED', calculationProfile: SSS }),
      expect.objectContaining({ feature: 'gochar_range', code: 'PROFILE_FEATURE_UNSUPPORTED', calculationProfile: SSS }),
      expect.objectContaining({ feature: 'ai_analysis', code: 'PROFILE_FEATURE_UNSUPPORTED', calculationProfile: SSS }),
    ])
  })

  it('POST /api/compute: Drik responses carry no unsupportedFeatures field', async () => {
    const response = await computePost(request('http://localhost/api/compute', { ...MOJO_BIRTH }))
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.dashaTree.mahadashas).toHaveLength(9)
    expect(body.charaDasha).not.toBeNull()
    expect('unsupportedFeatures' in body).toBe(false)
  })

  it('POST /api/compute/varshaphal: 422 PROFILE_TEMPORAL_CONVENTION_UNRESOLVED and the Drik Varshaphal never runs', async () => {
    const spy = vi.spyOn(varshaphalEngine, 'computeVarshaphal')
    const response = await varshaphalPost(request('http://localhost/api/compute/varshaphal', {
      ...MOJO_BIRTH,
      calculationProfile: SSS,
      varshaYear: 2026,
    }))
    expect(response.status).toBe(422)
    expect(await response.json()).toMatchObject({
      code: 'PROFILE_TEMPORAL_CONVENTION_UNRESOLVED',
      feature: 'varshaphal',
      calculationProfile: SSS,
    })
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })

  it('computeVarshaphal itself refuses SSS settings (engine-level guard)', () => {
    expect(() => varshaphalEngine.computeVarshaphal({ ...MOJO_BIRTH, calculationProfile: SSS, varshaYear: 2026 }))
      .toThrow(expect.objectContaining({ code: 'PROFILE_TEMPORAL_CONVENTION_UNRESOLVED' }))
  })

  it('POST /api/gochar with unsaved SSS birth data → 422, no Gochar scan', async () => {
    const response = await gocharPost(request('http://localhost/api/gochar', {
      dateFrom: '2024-01-01',
      dateTo: '2024-01-10',
      birthData: { ...MOJO_BIRTH, calculationProfile: SSS },
    }))
    expect(response.status).toBe(422)
    expect(await response.json()).toMatchObject({ code: 'PROFILE_FEATURE_UNSUPPORTED', feature: 'gochar_range' })
  })

  it('POST /api/gochar for a saved chart checks the saved settings', async () => {
    const response = await gocharPost(request('http://localhost/api/gochar', {
      dateFrom: '2024-01-01',
      dateTo: '2024-01-10',
      unifiedChartId: CHART_ID,
    }))
    expect(response.status).toBe(422)
    expect(await response.json()).toMatchObject({ code: 'PROFILE_FEATURE_UNSUPPORTED', feature: 'gochar_range' })
    // The select must fetch the provenance, or the chart would read as Drik.
    expect(vi.mocked(prisma.unifiedChart.findUnique).mock.calls[0][0].select)
      .toMatchObject(chartSettings.CHART_SETTINGS_SELECT)
  })

  it('POST /api/timeline for a saved SSS chart → 422 before any slicer runs', async () => {
    const response = await timelinePost(request('http://localhost/api/timeline', {
      unifiedChartId: CHART_ID,
      dateFrom: '2024-01-01',
      dateTo: '2025-01-01',
      category: 'career',
    }))
    expect(response.status).toBe(422)
    // AD/PD are validated for SSS; the timeline itself (transit overlay, score calibration) is not yet.
    expect(await response.json()).toMatchObject({ code: 'PROFILE_FEATURE_UNSUPPORTED', feature: 'timeline' })
  })

  it('POST /api/duration-analysis for a saved SSS chart → 422 and no analysis record', async () => {
    const response = await durationPost(request('http://localhost/api/duration-analysis', {
      unifiedChartId: CHART_ID,
      dateFrom: '2024-01-01',
      dateTo: '2025-01-01',
      category: 'career',
    }))
    expect(response.status).toBe(422)
    expect(await response.json()).toMatchObject({ code: 'PROFILE_FEATURE_UNSUPPORTED', feature: 'duration_analysis' })
    expect(prisma.durationAnalysis.create).not.toHaveBeenCalled()
  })

  it('AI Analysis of a saved SSS chart → 422 before any record is written', async () => {
    const response = await analyzePost(
      request(`http://localhost/api/unified-charts/${CHART_ID}/analyze`, { queryTypes: ['generic'] }),
      { params: { id: CHART_ID } }
    )
    expect(response.status).toBe(422)
    expect(await response.json()).toMatchObject({ code: 'PROFILE_FEATURE_UNSUPPORTED', feature: 'ai_analysis', calculationProfile: SSS })
    expect(prisma.chart.create).not.toHaveBeenCalled()
    expect(prisma.pipelineRun.create).not.toHaveBeenCalled()
  })

  it('Drik saved charts still pass every guard (legacy provenance)', async () => {
    const { settings } = chartSettings.resolveStoredChartSettings({
      calculationPreset: null, calculationSettings: null, birthInput: MOJO_BIRTH, sunriseMode: 'jhora',
    })
    for (const feature of ['vimshottari', 'vimshottari_subperiods', 'chara_dasha', 'varshaphal', 'gochar_range', 'timeline', 'duration_analysis', 'ai_analysis'] as const) {
      expect(() => assertFeatureSupported(settings, feature)).not.toThrow()
    }
  })
})

// ─── MCP tools (structured unsupported results) ─────────────────────

type ToolResult = { content: Array<{ type: 'text'; text: string }>; isError?: boolean }
type Handler = (input: Record<string, unknown>) => Promise<ToolResult>

function mcpHarness(post: (path: string, body: unknown) => Promise<unknown>) {
  const tools = new Map<string, Handler>()
  const server = {
    registerTool(name: string, _config: unknown, handler: Handler) {
      tools.set(name, handler)
    },
  } as unknown as Parameters<typeof registerTools>[0]
  const api = { get: vi.fn(), post: vi.fn(post), getText: vi.fn() } as unknown as Parameters<typeof registerTools>[1]
  registerTools(server, api)
  return tools
}

const unsupportedBody = (code: string, feature: string) => ({ error: 'unsupported', code, feature, calculationProfile: SSS })

describe('MCP tools return structured unsupported results for SSS', () => {
  it.each([
    ['compute_varshaphal', '/api/compute/varshaphal', 'PROFILE_TEMPORAL_CONVENTION_UNRESOLVED', 'varshaphal', { ...MOJO_BIRTH, calculationProfile: SSS, varshaYear: 2026 }],
    ['get_gochar', '/api/gochar', 'PROFILE_FEATURE_UNSUPPORTED', 'gochar_range', { birthData: { ...MOJO_BIRTH, calculationProfile: SSS }, dateFrom: '2024-01-01', dateTo: '2024-02-01' }],
    ['get_timeline_periods', '/api/timeline', 'PROFILE_FEATURE_UNSUPPORTED', 'timeline', { chartId: CHART_ID, dateFrom: '2024-01-01', dateTo: '2025-01-01', category: 'career' }],
  ])('%s turns the route 422 into a structured unsupported result', async (tool, route, code, feature, input) => {
    const tools = mcpHarness(async (path) => {
      expect(path).toBe(route)
      throw new ApiError('unsupported', 422, unsupportedBody(code, feature))
    })
    const result = await tools.get(tool)!(input)
    expect(result.isError).toBeUndefined()
    expect(JSON.parse(result.content[0].text)).toMatchObject({ unsupported: true, code, feature })
  })

  it('get_chara_dasha and get_dasha_tree report the compute route’s unsupported entries, not a Drik value', async () => {
    const tools = mcpHarness(async () => ({
      success: true,
      chart: {},
      dashaTree: null,
      charaDasha: null,
      unsupportedFeatures: [
        unsupportedBody('PROFILE_FEATURE_UNSUPPORTED', 'vimshottari'),
        unsupportedBody('PROFILE_TEMPORAL_CONVENTION_UNRESOLVED', 'chara_dasha'),
      ],
    }))
    const birthData = { ...MOJO_BIRTH, calculationProfile: SSS }
    const chara = JSON.parse((await tools.get('get_chara_dasha')!({ birthData })).content[0].text)
    expect(chara).toMatchObject({ unsupported: true, code: 'PROFILE_TEMPORAL_CONVENTION_UNRESOLVED', feature: 'chara_dasha' })
    for (const tool of ['get_dasha_tree', 'get_active_dasha']) {
      const result = JSON.parse((await tools.get(tool)!({ birthData })).content[0].text)
      expect(result).toMatchObject({ unsupported: true, feature: 'vimshottari' })
    }
  })
})
