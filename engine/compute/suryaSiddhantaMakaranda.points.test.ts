import swisseph from 'swisseph-v2'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SURYA_SIDDHANTA_MAKARANDA_FIXTURES, type SssFixture } from './__fixtures__/suryaSiddhantaMakaranda'
import { computeFullChart } from './index'
import { revjul } from './astronomy/julianDay'
import { SSS_ORACLE_ACCEPTANCE_TOLERANCES } from './verification/sssOracleComparison'
import type { ComputedChart } from './types'

/**
 * Task 4.2–4.5: the SSS natal derivation through computeFullChart. Expected
 * longitudes are the JHora fixture values; residuals quoted in comments come
 * from memo §11.2. Every point is held to 0.01″ (requirements 8.4), the
 * sunrise-based ones through the traced memo §11.1 search.
 */
const [INDIA, MOJO] = SURYA_SIDDHANTA_MAKARANDA_FIXTURES
const SSS = 'surya_siddhanta_makaranda_v1' as const

const ENGINE_NAMES: Readonly<Record<string, string>> = { Dhooma: 'Dhuma', Pranapada: 'Prana Lagna' }

function chartFor(fixture: SssFixture): ComputedChart {
  return computeFullChart({ ...fixture.birth, calculationProfile: SSS })
}

function pointLongitude(chart: ComputedChart, fixtureName: string): number | undefined {
  const name = ENGINE_NAMES[fixtureName] ?? fixtureName
  return [...chart.upagrahas, ...chart.specialLagnas].find((point) => point.name === name)?.longitude
}

function deltaArcseconds(actual: number, expected: number): number {
  return ((((actual - expected) % 360) + 540) % 360 - 180) * 3600
}

function residual(chart: ComputedChart, fixture: SssFixture, name: string): number {
  const expected = [...fixture.upagrahas, ...fixture.specialLagnas, ...fixture.additionalPoints].find((point) => point.name === name)
  if (!expected) throw new Error(`No fixture point ${name}`)
  const actual = pointLongitude(chart, name)
  if (actual === undefined) throw new Error(`No computed point ${name}`)
  return deltaArcseconds(actual, expected.longitude)
}

const india = chartFor(INDIA)
const mojo = chartFor(MOJO)

const TOLERANCE = SSS_ORACLE_ACCEPTANCE_TOLERANCES.natalArcseconds

/**
 * memo §11.2 residuals of the traced §11.1 search against the fixtures'
 * natal-screen values (″). This implementation must reproduce them, not just
 * stay inside the tolerance.
 */
const MEMO_11_2_RESIDUALS: Readonly<Record<'india' | 'mojo', Readonly<Record<string, number>>>> = {
  india: { 'Bhava Lagna': -0.0007, 'Hora Lagna': -0.0048, Gulika: -0.0016, Mandi: 0.0036 },
  mojo: {
    'Bhava Lagna': 0.0064,
    'Hora Lagna': 0.0074,
    'Ghati Lagna': 0.0004,
    'Vighati Lagna': -0.0046,
    Pranapada: -0.0024,
    Gulika: 0.0002,
    Mandi: 0.0051,
  },
}

describe('SSS sunrise-based points (memo §11.1–§11.2, tolerance 0.01″)', () => {
  for (const [fixture, chart] of [[INDIA, india], [MOJO, mojo]] as const) {
    it.each(Object.keys(MEMO_11_2_RESIDUALS[fixture.id]))(`${fixture.id} %s within 0.01″ and equal to the memo §11.2 residual`, (name) => {
      const delta = residual(chart, fixture, name)
      expect(Math.abs(delta)).toBeLessThanOrEqual(TOLERANCE)
      expect(Math.abs(delta - MEMO_11_2_RESIDUALS[fixture.id][name]), `${name}: ${delta.toFixed(4)}″`).toBeLessThan(0.0005)
    })
  }

  it('India (a 00:00 birth) anchors to the previous day\u2019s sunrise, with no +24 h recovery', () => {
    const sunrise = india.dayEvents!.sunrise
    const local = revjul(sunrise + 5.5 / 24)
    expect([local.year, local.month, local.day]).toEqual([1947, 8, 14])
    const elapsedHours = (india.julianDay - sunrise) * 24
    expect(elapsedHours).toBeGreaterThan(18)
    expect(elapsedHours).toBeLessThan(19)
    expect(india.sunriseFallback).toBe(false)
  })
})

describe('SSS points from SSS values only (tolerance 0.01″)', () => {
  it.each(['Dhooma', 'Vyatipata', 'Sree Lagna', 'Bhrigu Bindu', 'Indu Lagna', 'Varnada Lagna'])('Mojo %s within 0.01″', (name) => {
    expect(Math.abs(residual(mojo, MOJO, name))).toBeLessThanOrEqual(TOLERANCE)
  })

  it('Indu keeps the Moon\u2019s degree and Varnada the Lagna\u2019s, within their usual signs (memo §11.2)', () => {
    const moon = mojo.planets.find((planet) => planet.planet === 'Moon')!
    const indu = mojo.specialLagnas.find((point) => point.name === 'Indu Lagna')!
    const varnada = mojo.specialLagnas.find((point) => point.name === 'Varnada Lagna')!
    expect(indu.degreeInSign).toBeCloseTo(moon.degreeInSign, 10)
    expect(varnada.degreeInSign).toBeCloseTo(mojo.lagnaDegreeInSign, 10)
    // Drik keeps the sign-start rule (requirements 1.4).
    const drik = computeFullChart({ ...MOJO.birth })
    expect(drik.specialLagnas.find((point) => point.name === 'Indu Lagna')!.degreeInSign).toBe(0)
    expect(drik.specialLagnas.find((point) => point.name === 'Varnada Lagna')!.degreeInSign).toBe(0)
  })
})

describe('SSS natal derivation contract', () => {
  it('omits Kunda Lagna with a stated reason instead of copying Ghati Lagna', () => {
    expect(mojo.specialLagnas.some((point) => point.name === 'Kunda Lagna')).toBe(false)
    expect(mojo.unsupportedPoints).toEqual([
      expect.objectContaining({ name: 'Kunda Lagna', abbr: 'KL', reason: expect.stringContaining('memo §11.3') }),
    ])
  })

  it('runs Shadbala and Bhava Bala on SSS inputs and labels them unverified', () => {
    expect(mojo.shadbala.jhoraVerification).toBe('unverified')
    expect(mojo.bhavaBala.jhoraVerification).toBe('unverified')
    expect(mojo.shadbala.planets.length).toBeGreaterThan(0)
    const drik = computeFullChart({ ...MOJO.birth })
    expect(drik.shadbala.jhoraVerification).toBeUndefined()
    expect(drik.bhavaBala.jhoraVerification).toBeUndefined()
    expect(drik.unsupportedPoints).toBeUndefined()
    expect(drik.dayEvents).toBeUndefined()
  })

  it('carries the SSS settings, ayanamsa and śīghra retrograde flags through to transits', () => {
    expect(mojo.calculationProfile).toBe(SSS)
    expect(mojo.calculationSettings.settings.planetaryModel).toBe('sss_makaranda')
    expect(mojo.ayanamsa).toBeCloseTo(22 + 16 / 60 + 35.99 / 3600, 5)
    expect(mojo.planets.filter((planet) => planet.retrograde).map((planet) => planet.planet))
      .toEqual(['Mars', 'Jupiter', 'Saturn', 'Rahu', 'Ketu'])
    for (const transit of mojo.transits.transits.filter((entry) => entry.planet === 'Rahu' || entry.planet === 'Ketu')) {
      expect(transit.retrograde).toBe(true)
    }
  })
})

describe('SSS natal path makes no Swiss Ephemeris call', () => {
  afterEach(() => vi.restoreAllMocks())

  it('computeFullChart under SSS settings never calls the native module, sunrise included', () => {
    const names = [
      'swe_calc_ut', 'swe_houses_ex', 'swe_rise_trans', 'swe_julday', 'swe_revjul',
      'swe_get_ayanamsa_ut', 'swe_set_sid_mode', 'swe_set_ephe_path',
    ] as const
    const spies = names.map((name) => vi.spyOn(swisseph as unknown as Record<string, (...args: unknown[]) => unknown>, name))
    computeFullChart({ ...MOJO.birth, calculationProfile: SSS })
    for (const [index, spy] of spies.entries()) expect(spy, names[index]).not.toHaveBeenCalled()
    // Sanity: the same spies do see the Drik path.
    computeFullChart({ ...MOJO.birth })
    expect(spies[0]).toHaveBeenCalled()
  })
})
