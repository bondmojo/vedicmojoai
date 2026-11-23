import { describe, expect, it } from 'vitest'
import { SURYA_SIDDHANTA_MAKARANDA_FIXTURES } from './__fixtures__/suryaSiddhantaMakaranda'
import { SSS_ORACLE_ACCEPTANCE_TOLERANCES } from './verification/sssOracleComparison'
import { sssPlanetaryModel } from './astronomy/sssModel'
import { computeNakshatraForLongitude } from './nakshatras'
import { SURYA_SIDDHANTA_MAKARANDA_V1 } from './profiles'
import type { SssFixture, SssFixtureDashaPeriod } from './__fixtures__/suryaSiddhantaMakaranda'
import { computeVimshottari } from '../computeVimshottari'
import { sssPlanetaryModel as model } from './astronomy/sssModel'
import { trueSiderealSolarYearCalendar } from './vimshottariCalendar'
import { calendarSeedForBirthInput } from './vimshottariCalendar'
import { birthInputToUtcDate } from './time'
import { computeSssFixtureDashas } from './verification/sssFixtureCandidate'
import { DASHA_SEQUENCE, DASHA_YEARS } from '../constants'
import type { Planet } from '@/lib/types'

const deltaSeconds = (actual: Date, expected: string): number => (actual.getTime() - Date.parse(expected)) / 1000

function expectBoundary(label: string, actual: Date, expected: string): void {
  const delta = deltaSeconds(actual, expected)
  expect(Math.abs(delta), `${label}: expected ${expected}, got ${actual.toISOString()} (Δ ${delta.toFixed(3)} s)`)
    .toBeLessThanOrEqual(SSS_ORACLE_ACCEPTANCE_TOLERANCES.endToEndDashaSeconds)
}

function expectPeriods(
  label: string,
  expected: readonly SssFixtureDashaPeriod[],
  actual: ReadonlyArray<{ lord: string; start: Date; end: Date }>
): void {
  expect(actual.map((period) => period.lord), `${label} lord order`).toEqual(expected.map((period) => period.lord))
  expected.forEach((period, index) => {
    expectBoundary(`${label} ${period.lord} start`, actual[index].start, period.start)
    expectBoundary(`${label} ${period.lord} end`, actual[index].end, period.end)
    if (index > 0) expect(actual[index].start.getTime(), `${label} contiguity`).toBe(actual[index - 1].end.getTime())
  })
}

/** JHora and engine spellings of the same nakshatra. */
const NAKSHATRA_ALIASES: Readonly<Record<string, string>> = { asresha: 'ashlesha', visakha: 'vishakha' }
const nakshatraKey = (name: string): string => {
  const token = name.toLowerCase().replaceAll(/[^a-z]/g, '')
  return NAKSHATRA_ALIASES[token] ?? token
}

/**
 * Transcribed padas that contradict the fixture's own transcribed longitude.
 * Fixtures are read-only, so the inconsistency is pinned and reported here:
 * Mojo Rahu is transcribed as Taurus 15°28′31.31″ (45.4754°), which is Rohini
 * pada 2 (43°20′–46°40′), but its pada is transcribed as 3. Its Ketu
 * (Anuradha 4) is consistent with forward pada counting.
 */
const FIXTURE_PADA_INCONSISTENCIES = ['mojo:Rahu']

function expectNatalGolden(fixture: SssFixture): string[] {
  const padaInconsistencies: string[] = []
  const astronomy = sssPlanetaryModel.bind(SURYA_SIDDHANTA_MAKARANDA_V1.settings, {
    latitude: fixture.birth.latitude,
    eastLongitude: fixture.birth.longitude,
    timezoneHoursEast: fixture.birth.timezone,
  })
  const jd = astronomy.julianDayFromCivil(fixture.birth)
  const ascendant = astronomy.ascendantAt(jd)
  const planets = astronomy.planetsAt(jd, ascendant.signNumber)
  for (const expected of fixture.natal) {
    const actual = expected.body === 'Lagna'
      ? { longitude: ascendant.longitude, retrograde: false }
      : planets.find((planet) => planet.planet === expected.body)!
    const deltaArcseconds = ((((actual.longitude - expected.longitude) % 360) + 540) % 360 - 180) * 3600
    expect(Math.abs(deltaArcseconds), `${fixture.id} ${expected.body}: ${deltaArcseconds.toFixed(4)}″`)
      .toBeLessThanOrEqual(SSS_ORACLE_ACCEPTANCE_TOLERANCES.natalArcseconds)
    const nakshatra = computeNakshatraForLongitude(actual.longitude, expected.body)
    expect(nakshatraKey(nakshatra.nakshatra), `${fixture.id} ${expected.body} nakshatra`).toBe(nakshatraKey(expected.nakshatra))
    // The pada implied by the fixture's own longitude must match ours exactly.
    expect(nakshatra.pada, `${fixture.id} ${expected.body} pada`)
      .toBe(computeNakshatraForLongitude(expected.longitude, expected.body).pada)
    if (nakshatra.pada !== expected.pada) padaInconsistencies.push(`${fixture.id}:${expected.body}`)
    expect(actual.retrograde, `${fixture.id} ${expected.body} retrograde`).toBe(expected.retrograde)
  }
  return padaInconsistencies
}

/**
 * The natal gates run against the standalone SSS model (Task 3.5); the dasha
 * gates against the true-sidereal-solar-year calendar (Task 5). These tests import the audited test fixture
 * now so the intended source data, tolerances, and scope cannot be replaced by
 * ad-hoc literals or silently forgotten.
 *
 * They are never allowed to pass by routing through the Drik provider.
 */
describe('Sri Surya Siddhanta — Generalized Makaranda JHora goldens', () => {
  const [india, mojo] = SURYA_SIDDHANTA_MAKARANDA_FIXTURES

  it('keeps explicit pending acceptance tolerances and the complete oracle scope', () => {
    expect(india.natal).toHaveLength(10)
    expect(mojo.natal).toHaveLength(10)
    expect(india.antardasha).toHaveLength(9)
    expect(india.pratyantardasha).toHaveLength(9)
    expect(mojo.antardasha).toHaveLength(9)
    expect(mojo.pratyantardasha).toHaveLength(9)
    expect(SSS_ORACLE_ACCEPTANCE_TOLERANCES).toEqual({
      natalArcseconds: 0.01,
      seededMahadashaSeconds: 2,
      endToEndDashaSeconds: 2,
      fixedYearDaysDifferentialHours: 60,
    })
  })

  it('Requirement 8.4 / Task 3.5: matches India natal Lagna and nine grahas, nakshatra/pada and retrograde flags within 0.01 arcsecond', () => {
    expect(expectNatalGolden(india)).toEqual([])
  })
  it('Requirement 8.4 / Task 3.5: matches Mojo natal Lagna and nine grahas, nakshatra/pada and retrograde flags within 0.01 arcsecond', () => {
    expect(expectNatalGolden(mojo)).toEqual(FIXTURE_PADA_INCONSISTENCIES)
  })
  it('Requirement 8.5 / Task 5.3: JHora year-type-3 search reproduces every India/Mojo MD boundary within 2 seconds when seeded with the fixture balance', () => {
    // Seeded: anchor the solar-year calendar at the fixture's displayed first
    // MD start, independent of the Moon (requirements 3.7).
    for (const fixture of [india, mojo]) {
      const astronomy = model.bind(SURYA_SIDDHANTA_MAKARANDA_V1.settings, {
        latitude: fixture.birth.latitude,
        eastLongitude: fixture.birth.longitude,
        timezoneHoursEast: fixture.birth.timezone,
      })
      const seedJulianDay = astronomy.dateToJulianDay(new Date(fixture.mahadasha[0].start))
      const calendar = trueSiderealSolarYearCalendar({
        birthJulianDayUt: seedJulianDay,
        natalSun: astronomy.longitudeAt(seedJulianDay, 'Sun').longitude,
        astronomy,
      })
      let years = 0
      for (const period of fixture.mahadasha) {
        years += DASHA_YEARS[period.lord as Planet]
        expectBoundary(`${fixture.id} seeded ${period.lord} end`, calendar.dateAtYears(years), period.end)
      }
    }
  })

  it('Requirement 8.6 / Task 5.3: Moon-to-Dasha boundaries are within 2 seconds end to end, and fixed YEAR_DAYS=365.2425 misses India by at least 60 hours', () => {
    for (const fixture of [india, mojo]) {
      const { tree, firstMahadashaStart } = computeSssFixtureDashas(fixture)
      expect(tree.fractionalDashaStatus).toBe('complete')
      expectPeriods(
        `${fixture.id} MD`,
        fixture.mahadasha,
        tree.mahadashas.map((period, index) => (index === 0 ? { ...period, start: firstMahadashaStart } : period))
      )
      // The tree's birth MD is clipped at birth, like the Drik tree.
      expect(tree.mahadashas[0].start.getTime()).toBe(birthInputToUtcDate(fixture.birth).getTime())
    }
    // India's fractional Saturn balance: a fixed 365.2425-day year from the same
    // SSS Moon misses JHora's balance end by ≥ 60 h (design: ≈ 69.7 h).
    const seed = calendarSeedForBirthInput({ ...india.birth, calculationProfile: 'surya_siddhanta_makaranda_v1' })
    const fixedDay = computeVimshottari(seed.moonLongitude, birthInputToUtcDate(india.birth))
    const missHours = Math.abs(deltaSeconds(fixedDay.mahadashas[0].end, india.mahadasha[0].end)) / 3600
    expect(missHours).toBeGreaterThanOrEqual(SSS_ORACLE_ACCEPTANCE_TOLERANCES.fixedYearDaysDifferentialHours)
    expect(DASHA_SEQUENCE[0].lord).toBe('Ketu')
  })

  it('Requirement 8.12 / Task 5.5: all India/Mojo AD and PD fixture boundaries, parent identities, lord order, and contiguity pass before lifting the fractional-dasha gate', () => {
    for (const fixture of [india, mojo]) {
      const { tree } = computeSssFixtureDashas(fixture)
      const mdLord = /^MD:([^:]+):/.exec(fixture.antardasha[0].parentId!)![1]
      const adLord = /\/AD:([^:]+):/.exec(fixture.pratyantardasha[0].parentId!)![1]
      const md = tree.mahadashas.find((period) => period.lord === mdLord)!
      const ad = md.antardashas.find((period) => period.lord === adLord)!
      expect(fixture.antardasha.every((period) => period.parentId!.startsWith(`MD:${md.lord}:`))).toBe(true)
      expectPeriods(`${fixture.id} ${md.lord} AD`, fixture.antardasha, md.antardashas)
      expectPeriods(`${fixture.id} ${md.lord}/${ad.lord} PD`, fixture.pratyantardasha, ad.pratyantardashas)
      expect(md.antardashas[0].start.getTime()).toBe(md.start.getTime())
      expect(md.antardashas.at(-1)!.end.getTime()).toBe(md.end.getTime())
    }
  })
})
