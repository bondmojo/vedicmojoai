import { describe, expect, it } from 'vitest'
import { SURYA_SIDDHANTA_MAKARANDA_FIXTURES } from './__fixtures__/suryaSiddhantaMakaranda'
import { SSS_ORACLE_ACCEPTANCE_TOLERANCES } from './verification/sssOracleComparison'
import { sssPlanetaryModel } from './astronomy/sssModel'
import { computeNakshatraForLongitude } from './nakshatras'
import { SURYA_SIDDHANTA_MAKARANDA_V1 } from './profiles'
import type { SssFixture } from './__fixtures__/suryaSiddhantaMakaranda'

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
 * The natal gates run against the standalone SSS model (Task 3.5). The dasha
 * gates remain pending until Task 5 supplies the SSS-Sun root-finding calendar. These tests import the audited test fixture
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
  it.todo('Requirement 8.5 / Task 5.3: JHora year-type-3 search reproduces every India/Mojo MD boundary within 2 seconds when seeded with the fixture balance')
  it.todo('Requirement 8.6 / Task 5.3: Moon-to-Dasha boundaries are within 2 seconds end to end, and fixed YEAR_DAYS=365.2425 misses India by at least 60 hours')
  it.todo('Requirement 8.12 / Task 5.5: all India/Mojo AD and PD fixture boundaries, parent identities, lord order, and contiguity pass before lifting the fractional-dasha gate')
})
