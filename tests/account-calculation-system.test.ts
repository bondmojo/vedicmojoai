/**
 * The user's default calculation system: the pure contract in
 * lib/calculation-system.ts and GET/PUT /api/account/calculation-system.
 *
 * Mocks: @/lib/auth (resolveRequestUser), @/lib/db.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/auth', () => ({
  resolveRequestUser: vi.fn(),
}))

vi.mock('@/lib/db', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  },
}))

import { GET, PUT } from '../app/api/account/calculation-system/route'
import { resolveRequestUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import {
  AYANAMSA_OPTIONS,
  CALCULATION_SYSTEM_COMBINATIONS,
  DEFAULT_CALCULATION_SYSTEM,
  PLANETARY_MODEL_OPTIONS,
  parseCalculationSystemChoice,
  pickerSystemSuffix,
  presetForCalculationSystem,
  shortSystemLabel,
  supportedAyanamsasFor,
} from '@/lib/calculation-system'
import { DRIK_LAHIRI_V1, SURYA_SIDDHANTA_MAKARANDA_V1, describeCalculationSettings } from '@/engine/compute/profiles'

const USER_ID = 'user-1'
const SSS_CHOICE = { planetaryModel: 'sss_makaranda', ayanamsa: { id: 'sss', adjustmentArcseconds: 0 } }

function request(method: 'GET' | 'PUT', body?: unknown): NextRequest {
  return new NextRequest('http://localhost/api/account/calculation-system', {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }),
  })
}

describe('lib/calculation-system', () => {
  it('offers every model and ayanamsa the presets use', () => {
    expect(PLANETARY_MODEL_OPTIONS.map((o) => o.id)).toEqual(['drik', 'sss_makaranda'])
    expect(AYANAMSA_OPTIONS.map((o) => o.id)).toEqual(['lahiri', 'sss'])
    expect(AYANAMSA_OPTIONS.map((o) => o.label)).toEqual(['Lahiri', 'Sri Surya Siddhanta'])
  })

  it('maps a supported choice to its preset and rejects other combinations', () => {
    expect(presetForCalculationSystem(DEFAULT_CALCULATION_SYSTEM)).toBe(DRIK_LAHIRI_V1)
    expect(parseCalculationSystemChoice(SSS_CHOICE)).toEqual(SSS_CHOICE)
    expect(presetForCalculationSystem(parseCalculationSystemChoice(SSS_CHOICE)!)).toBe(SURYA_SIDDHANTA_MAKARANDA_V1)
    // Not traced yet, so not admitted (requirements 1.8).
    expect(parseCalculationSystemChoice({ planetaryModel: 'drik', ayanamsa: { id: 'sss', adjustmentArcseconds: 0 } })).toBeNull()
    expect(parseCalculationSystemChoice({ planetaryModel: 'sss_makaranda', ayanamsa: { id: 'lahiri', adjustmentArcseconds: 0 } })).toBeNull()
    expect(parseCalculationSystemChoice({ planetaryModel: 'sss_makaranda', ayanamsa: { id: 'sss', adjustmentArcseconds: 5 } })).toBeNull()
    expect(parseCalculationSystemChoice({ planetaryModel: 'kp', ayanamsa: { id: 'lahiri', adjustmentArcseconds: 0 } })).toBeNull()
    expect(parseCalculationSystemChoice('drik')).toBeNull()
  })

  it('lists the ayanamsas each model supports', () => {
    expect(supportedAyanamsasFor('drik')).toEqual(['lahiri'])
    expect(supportedAyanamsasFor('sss_makaranda')).toEqual(['sss'])
  })

  it('lists the supported model + ayanamsa pairs', () => {
    expect(CALCULATION_SYSTEM_COMBINATIONS).toEqual([
      { planetaryModel: 'drik', ayanamsa: 'lahiri' },
      { planetaryModel: 'sss_makaranda', ayanamsa: 'sss' },
    ])
  })

  it('gives a system one short name for lists', () => {
    expect(shortSystemLabel(describeCalculationSettings(DRIK_LAHIRI_V1.settings))).toBe('Drik · Lahiri')
    expect(shortSystemLabel(describeCalculationSettings(SURYA_SIDDHANTA_MAKARANDA_V1.settings))).toBe('Sri Surya Siddhanta')
  })

  it('names systems in a picker only when its charts use more than one', () => {
    const drik = { calculationSystem: describeCalculationSettings(DRIK_LAHIRI_V1.settings) }
    const sss = { calculationSystem: describeCalculationSettings(SURYA_SIDDHANTA_MAKARANDA_V1.settings) }
    const pasted = { calculationSystem: null }
    expect(pickerSystemSuffix(drik, [drik, drik, pasted])).toBe('')
    expect(pickerSystemSuffix(sss, [drik, sss, pasted])).toBe(' · Sri Surya Siddhanta')
    expect(pickerSystemSuffix(pasted, [drik, sss, pasted])).toBe('')
  })
})

describe('GET /api/account/calculation-system', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('ENABLE_SSS_CALCULATION', 'true')
  })
  afterEach(() => vi.unstubAllEnvs())

  it('returns 401 without a signed-in user', async () => {
    vi.mocked(resolveRequestUser).mockResolvedValue(null)
    const res = await GET(request('GET'))
    expect(res.status).toBe(401)
  })

  it('returns the app default when the user never chose one', async () => {
    vi.mocked(resolveRequestUser).mockResolvedValue(USER_ID)
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ defaultCalculationSystem: null } as never)
    const body = await (await GET(request('GET'))).json()
    expect(body.preset).toBe(DRIK_LAHIRI_V1.id)
    expect(body.isDefault).toBe(true)
    expect(body.labels).toEqual({
      system: 'Drik (Swiss Ephemeris)',
      ayanamsa: 'Lahiri',
      vimshottariYearBasis: 'Gregorian mean year (365.2425 days)',
    })
    expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { id: USER_ID }, select: { defaultCalculationSystem: true } })
  })

  it('returns the stored SSS choice', async () => {
    vi.mocked(resolveRequestUser).mockResolvedValue(USER_ID)
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ defaultCalculationSystem: SSS_CHOICE } as never)
    const body = await (await GET(request('GET'))).json()
    expect(body.preset).toBe(SURYA_SIDDHANTA_MAKARANDA_V1.id)
    expect(body.isDefault).toBe(false)
    expect(body.options.combinations).toEqual([
      { planetaryModel: 'drik', ayanamsa: 'lahiri', unavailableFeatures: [] },
      {
        planetaryModel: 'sss_makaranda',
        ayanamsa: 'sss',
        unavailableFeatures: ['Chara Dasha', 'Varshaphal', 'Gochar for a date range', 'Duration Analyser', 'Duration Analysis', 'AI Analysis'],
      },
    ])
    expect(body.options.planetaryModels).toEqual([
      { id: 'drik', label: 'Drik (Swiss Ephemeris)', supportedAyanamsas: ['lahiri'] },
      { id: 'sss_makaranda', label: 'Sri Surya Siddhanta — Generalized Makaranda', supportedAyanamsas: ['sss'] },
    ])
  })

  it('falls back to the default, and says so, for an unreadable stored value', async () => {
    vi.mocked(resolveRequestUser).mockResolvedValue(USER_ID)
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      defaultCalculationSystem: { planetaryModel: 'drik', ayanamsa: { id: 'sss', adjustmentArcseconds: 0 } },
    } as never)
    const body = await (await GET(request('GET'))).json()
    expect(body.preset).toBe(DRIK_LAHIRI_V1.id)
    expect(body.storedValueInvalid).toBe(true)
  })
})

describe('PUT /api/account/calculation-system', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('ENABLE_SSS_CALCULATION', 'true')
  })
  afterEach(() => vi.unstubAllEnvs())

  it('returns 401 without a signed-in user', async () => {
    vi.mocked(resolveRequestUser).mockResolvedValue(null)
    const res = await PUT(request('PUT', { planetaryModel: 'sss_makaranda', ayanamsa: 'sss' }))
    expect(res.status).toBe(401)
    expect(prisma.user.update).not.toHaveBeenCalled()
  })

  it('saves a supported choice on the caller\'s own row', async () => {
    vi.mocked(resolveRequestUser).mockResolvedValue(USER_ID)
    vi.mocked(prisma.user.update).mockResolvedValue({} as never)
    const res = await PUT(request('PUT', { planetaryModel: 'sss_makaranda', ayanamsa: 'sss' }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.preset).toBe(SURYA_SIDDHANTA_MAKARANDA_V1.id)
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: USER_ID },
      data: { defaultCalculationSystem: SSS_CHOICE },
    })
  })

  it('rejects an unsupported combination with 400 naming the ayanamsa axis', async () => {
    vi.mocked(resolveRequestUser).mockResolvedValue(USER_ID)
    const res = await PUT(request('PUT', { planetaryModel: 'drik', ayanamsa: 'sss' }))
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.code).toBe('CALCULATION_SETTINGS_UNSUPPORTED')
    expect(body.axis).toBe('ayanamsa')
    expect(prisma.user.update).not.toHaveBeenCalled()
  })

  it('rejects an unknown model with 400 naming the planetary-model axis', async () => {
    vi.mocked(resolveRequestUser).mockResolvedValue(USER_ID)
    const res = await PUT(request('PUT', { planetaryModel: 'kp', ayanamsa: 'lahiri' }))
    expect(res.status).toBe(400)
    expect((await res.json()).axis).toBe('planetaryModel')
  })

  it('rejects a malformed body with 400', async () => {
    vi.mocked(resolveRequestUser).mockResolvedValue(USER_ID)
    const res = await PUT(request('PUT', { planetaryModel: 1 }))
    expect(res.status).toBe(400)
    expect(prisma.user.update).not.toHaveBeenCalled()
  })
})

describe('/api/account/calculation-system with SSS not enabled on the deployment', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('ENABLE_SSS_CALCULATION', '')
    vi.mocked(resolveRequestUser).mockResolvedValue(USER_ID)
  })
  afterEach(() => vi.unstubAllEnvs())

  it('GET leaves SSS out of the options and combinations', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ defaultCalculationSystem: null } as never)
    const body = await (await GET(request('GET'))).json()
    expect(body.options.planetaryModels).toEqual([
      { id: 'drik', label: 'Drik (Swiss Ephemeris)', supportedAyanamsas: ['lahiri'] },
    ])
    expect(body.options.ayanamsas.map((option: { id: string }) => option.id)).toEqual(['lahiri'])
    expect(body.options.combinations).toEqual([{ planetaryModel: 'drik', ayanamsa: 'lahiri', unavailableFeatures: [] }])
  })

  it('GET reads a stored SSS choice back as the Drik default, flagged', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ defaultCalculationSystem: SSS_CHOICE } as never)
    const body = await (await GET(request('GET'))).json()
    expect(body.preset).toBe(DRIK_LAHIRI_V1.id)
    expect(body.storedValueInvalid).toBe(true)
    expect(body.isDefault).toBe(false)
  })

  it('PUT rejects SSS with 400 naming the planetary-model axis and saves nothing', async () => {
    const res = await PUT(request('PUT', { planetaryModel: 'sss_makaranda', ayanamsa: 'sss' }))
    expect(res.status).toBe(400)
    expect(await res.json()).toMatchObject({ code: 'CALCULATION_SETTINGS_UNSUPPORTED', axis: 'planetaryModel' })
    expect(prisma.user.update).not.toHaveBeenCalled()
  })

  it('PUT still saves Drik', async () => {
    vi.mocked(prisma.user.update).mockResolvedValue({} as never)
    const res = await PUT(request('PUT', { planetaryModel: 'drik', ayanamsa: 'lahiri' }))
    expect(res.status).toBe(200)
    expect((await res.json()).preset).toBe(DRIK_LAHIRI_V1.id)
  })
})
