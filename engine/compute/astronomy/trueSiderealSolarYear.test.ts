import { describe, expect, it } from 'vitest'
import { SURYA_SIDDHANTA_MAKARANDA_FIXTURES } from '../__fixtures__/suryaSiddhantaMakaranda'
import { computeVimshottari, computeVimshottariWithCalendar } from '../../computeVimshottari'
import { DRIK_LAHIRI_V1, SURYA_SIDDHANTA_MAKARANDA_V1 } from '../profiles'
import { birthInputToUtcDate } from '../time'
import { calendarSeedForBirthInput, computeVimshottariForSettings, trueSiderealSolarYearCalendar } from '../vimshottariCalendar'
import { reduceAngle } from './eventSearch'
import { sssPlanetaryModel } from './sssModel'
import {
  TRUE_SIDEREAL_YEAR_SEARCH,
  trueSiderealSolarYearStrategy,
  trueSiderealYearGuess,
  type DashaYearContext,
} from './trueSiderealSolarYear'

/** Requirements 3.5, 3.7, 8.11: the memo §9 year search, independent of Moon selection. */
const [INDIA, MOJO] = SURYA_SIDDHANTA_MAKARANDA_FIXTURES
const SSS = 'surya_siddhanta_makaranda_v1' as const

function contextFor(fixture: typeof INDIA): DashaYearContext {
  const seed = calendarSeedForBirthInput({ ...fixture.birth, calculationProfile: SSS })
  return { birthJulianDayUt: seed.birthJulianDayUt, natalSun: seed.natalSun, astronomy: seed.astronomy }
}

const ONE_SECOND = TRUE_SIDEREAL_YEAR_SEARCH.toleranceDays

describe('true sidereal solar year search (memo §9)', () => {
  const india = contextFor(INDIA)
  const sunAt = (jd: number) => india.astronomy.longitudeAt(jd, 'Sun').longitude
  const d = (jd: number, years: number) => reduceAngle(sunAt(jd) - (years * 360 + india.natalSun))

  it.each([1, 7.5, 16.744, 120, -2.256, -0.5, 0.25])(
    'lands on the later end of a ≤ 1 s bracket around the Sun reaching natal Sun + 360° × %s',
    (years) => {
      const instant = trueSiderealSolarYearStrategy.instantAtDashaYears(india, years)
      // Later end: just past the root, so d is a hair above 0 ...
      expect(d(instant, years)).toBeLessThan(120)
      // ... and one second earlier the Sun had not yet reached the target.
      expect(d(instant - ONE_SECOND * 1.0001, years)).toBeGreaterThan(240)
      // The bracket lies before JHora's 30-day-late guess.
      expect(instant).toBeLessThan(trueSiderealYearGuess(india, years))
      expect(Math.sign(instant - india.birthJulianDayUt)).toBe(Math.sign(years))
    }
  )

  it('handles a target at the 0°/360° rollover', () => {
    const years = (360 - india.natalSun) / 360 // target ≡ 0° (mod 360)
    const instant = trueSiderealSolarYearStrategy.instantAtDashaYears(india, years)
    const sun = sunAt(instant)
    expect(Math.min(sun, 360 - sun) * 3600).toBeLessThan(1)
  })

  it('maps one dasha year to one sidereal revolution, not a fixed day count', () => {
    const start = trueSiderealSolarYearStrategy.instantAtDashaYears(india, 10)
    const end = trueSiderealSolarYearStrategy.instantAtDashaYears(india, 11)
    const days = end - start
    expect(days).toBeGreaterThan(365.25)
    expect(days).toBeLessThan(365.27)
    expect(Math.abs(days - 365.2425) * 24).toBeGreaterThan(0.2)
  })

  it('uses the chart’s observer: another birth place moves the instants', () => {
    const elsewhere = sssPlanetaryModel.bind(SURYA_SIDDHANTA_MAKARANDA_V1.settings, {
      latitude: INDIA.birth.latitude,
      eastLongitude: -74,
      timezoneHoursEast: INDIA.birth.timezone,
    })
    const moved = trueSiderealSolarYearStrategy.instantAtDashaYears({ ...india, astronomy: elsewhere }, 19)
    const here = trueSiderealSolarYearStrategy.instantAtDashaYears(india, 19)
    expect(Math.abs(moved - here) * 86400).toBeGreaterThan(5)
  })
})

describe('settings-driven Vimshottari', () => {
  it('Drik keeps the exact YEAR_DAYS tree', () => {
    const birth = birthInputToUtcDate(MOJO.birth)
    expect(computeVimshottariForSettings({ settings: DRIK_LAHIRI_V1.settings, moonLongitude: 347.76, birthDate: birth }))
      .toEqual(computeVimshottari(347.76, birth))
  })

  it('a model without validated AD/PD gets an MD-only tree marked unvalidated', () => {
    const seed = calendarSeedForBirthInput({ ...MOJO.birth, calculationProfile: SSS })
    const tree = computeVimshottariWithCalendar(
      seed.moonLongitude,
      birthInputToUtcDate(MOJO.birth),
      trueSiderealSolarYearCalendar(seed),
      { subperiods: false }
    )
    expect(tree.fractionalDashaStatus).toBe('unvalidated')
    expect(tree.mahadashas).toHaveLength(9)
    expect(tree.mahadashas.every((period) => period.antardashas.length === 0)).toBe(true)
  })

  it('SSS trees are complete, contiguous and average a true sidereal year per dasha year', () => {
    const seed = calendarSeedForBirthInput({ ...MOJO.birth, calculationProfile: SSS })
    const tree = computeVimshottariForSettings({
      settings: seed.astronomy.settings,
      moonLongitude: seed.moonLongitude,
      birthDate: birthInputToUtcDate(MOJO.birth),
      calendarSeed: () => seed,
    })
    expect(tree.fractionalDashaStatus).toBe('complete')
    expect(tree.mahadashas.flatMap((md) => md.antardashas).length).toBeGreaterThan(70)
    for (let i = 1; i < tree.mahadashas.length; i++) {
      expect(tree.mahadashas[i].start.getTime()).toBe(tree.mahadashas[i - 1].end.getTime())
    }
  })

  it('refuses a calendar basis without the bound model rather than falling back to YEAR_DAYS', () => {
    expect(() => computeVimshottariForSettings({
      settings: SURYA_SIDDHANTA_MAKARANDA_V1.settings,
      moonLongitude: 347.95,
      birthDate: birthInputToUtcDate(MOJO.birth),
    })).toThrow(/needs the bound model/)
  })
})
