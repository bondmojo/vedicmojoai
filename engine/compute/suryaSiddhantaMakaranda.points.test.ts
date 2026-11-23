import swisseph from 'swisseph-v2'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SURYA_SIDDHANTA_MAKARANDA_FIXTURES, type SssFixture } from './__fixtures__/suryaSiddhantaMakaranda'
import { computeFullChart } from './index'
import { revjul } from './astronomy/julianDay'
import { SSS_SUNRISE_BASED_POINTS, SSS_SUNRISE_POINT_TOLERANCE_ARCSECONDS } from './verification/sssOracleComparison'
import type { ComputedChart } from './types'

/**
 * Task 4.2–4.5: the SSS natal derivation through computeFullChart. Expected
 * longitudes are the JHora fixture values; residuals quoted in comments come
 * from memo §11.2. Tolerances: 0.1″ for sunrise-based points, 0.01″ for points
 * from SSS values only (requirements 8.4).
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

describe('SSS sunrise-based points (memo §11.2, tolerance 0.1″)', () => {
  it.each(['Bhava Lagna', 'Hora Lagna', 'Gulika', 'Mandi'])('India %s within 0.1″', (name) => {
    expect(Math.abs(residual(india, INDIA, name))).toBeLessThanOrEqual(SSS_SUNRISE_POINT_TOLERANCE_ARCSECONDS)
  })

  it.each(['Gulika', 'Mandi'])('Mojo %s within 0.1″', (name) => {
    expect(Math.abs(residual(mojo, MOJO, name))).toBeLessThanOrEqual(SSS_SUNRISE_POINT_TOLERANCE_ARCSECONDS)
  })

  /**
   * KNOWN GAP (memo §11.3): JHora's event-search start, step and tolerance in
   * sunrise mode are untraced. JHora lands ~6.2 ms after the exact root for
   * Mojo; this implementation converges to the root (sssEvents.ts). These
   * points therefore keep the memo's exact-root residuals, which exceed 0.1″
   * for the fast-moving points. Not tuned; reported.
   */
  it.fails.each(['Bhava Lagna', 'Hora Lagna', 'Ghati Lagna', 'Vighati Lagna', 'Pranapada'])(
    'Mojo %s within 0.1″ — blocked by the untraced search landing offset',
    (name) => {
      expect(Math.abs(residual(mojo, MOJO, name))).toBeLessThanOrEqual(SSS_SUNRISE_POINT_TOLERANCE_ARCSECONDS)
    }
  )

  it('Mojo residuals equal memo §11.2’s exact-root residuals (the rules are right; only the landing offset differs)', () => {
    const memoExactRoot: Record<string, number> = {
      'Bhava Lagna': 0.09,
      'Hora Lagna': 0.19,
      'Ghati Lagna': 0.48,
      'Vighati Lagna': 1.90,
      Pranapada: 1.91,
      Gulika: 0.10,
      Mandi: 0.09,
    }
    for (const [name, expected] of Object.entries(memoExactRoot)) {
      expect(Math.abs(Math.abs(residual(mojo, MOJO, name)) - expected), name).toBeLessThan(0.02)
    }
  })

  it('every sunrise-based fixture point is covered by the 0.1″ tolerance set', () => {
    for (const name of ['Bhava Lagna', 'Hora Lagna', 'Ghati Lagna', 'Vighati Lagna', 'Pranapada', 'Gulika', 'Mandi']) {
      expect(SSS_SUNRISE_BASED_POINTS.has(name)).toBe(true)
    }
  })

  it('India (a 00:00 birth) anchors to the previous day’s sunrise, with no +24 h recovery', () => {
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
  it.each(['Dhooma', 'Vyatipata', 'Sree Lagna', 'Bhrigu Bindu'])('Mojo %s within 0.01″', (name) => {
    expect(Math.abs(residual(mojo, MOJO, name))).toBeLessThanOrEqual(0.01)
  })

  /**
   * KNOWN GAP: memo §11.2 says Indu and Varnada are computed "as for Drik"
   * but does not state JHora's degree rule. The app's Drik formulas return the
   * start of the sign; JHora's display carries a degree within that sign. The
   * signs match; the longitudes do not. Not inferred from the fixtures; reported.
   */
  it.each(['Indu Lagna', 'Varnada Lagna'])('Mojo %s sign matches JHora', (name) => {
    const expected = MOJO.specialLagnas.find((point) => point.name === name)!.longitude
    expect(Math.floor(pointLongitude(mojo, name)! / 30)).toBe(Math.floor(expected / 30))
  })
  it.fails.each(['Indu Lagna', 'Varnada Lagna'])('Mojo %s within 0.01″ — blocked: degree rule not in the memo', (name) => {
    expect(Math.abs(residual(mojo, MOJO, name))).toBeLessThanOrEqual(0.01)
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
