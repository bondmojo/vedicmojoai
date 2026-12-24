import { describe, expect, it } from 'vitest'
import { DRIK_LAHIRI_V1, resolveCalculationSettings } from '../profiles'
import { bindAstronomy, bindAstronomyForBirthInput } from './index'
import { drikLahiriProvider, drikLongitudeOnlyAstronomy, drikPlanetaryModel } from './drikLahiri'
import type { AstronomyBody } from './types'

/**
 * Task 3.0: the observer-bound Drik adapter must return exactly the numbers of
 * the location-free Drik provider it wraps (requirements 1.4). Every
 * comparison is `Object.is`, i.e. bit-identical.
 */
const BIRTHS = [
  { date: '1984-05-26', time: '07:00:00', timezone: 5.5, latitude: 24.9048313, longitude: 74.5803945 },
  { date: '1947-08-15', time: '00:00:01.002', timezone: 5.5, latitude: 28 + 40 / 60, longitude: 77 + 13 / 60 },
  { date: '2001-12-31', time: '23:59:59', timezone: -5, latitude: 40.7128, longitude: -74.006 },
]
const BODIES: AstronomyBody[] = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu']

describe('Drik planetary-model adapter', () => {
  for (const birth of BIRTHS) {
    it(`is bit-identical to the location-free provider for ${birth.date}`, () => {
      const { astronomy } = bindAstronomyForBirthInput(birth)
      expect(astronomy.settings).toBe(DRIK_LAHIRI_V1.settings)
      const jd = astronomy.julianDayFromCivil(birth)
      expect(Object.is(jd, drikLahiriProvider.birthInputToJulianDay(birth))).toBe(true)
      expect(Object.is(astronomy.ayanamsaAt(jd), drikLahiriProvider.getAyanamsa(jd))).toBe(true)
      const ascendant = astronomy.ascendantAt(jd)
      expect(ascendant).toEqual(drikLahiriProvider.computeAscendant(jd, birth.latitude, birth.longitude))
      expect(Object.is(ascendant.longitude, drikLahiriProvider.computeAscendant(jd, birth.latitude, birth.longitude).longitude)).toBe(true)
      const bound = astronomy.planetsAt(jd, ascendant.signNumber)
      const legacy = drikLahiriProvider.computePlanets(jd, ascendant.signNumber)
      expect(bound).toEqual(legacy)
      bound.forEach((planet, index) => expect(Object.is(planet.longitude, legacy[index].longitude)).toBe(true))
      for (const body of BODIES) {
        const sample = astronomy.longitudeAt(jd + 1.25, body)
        const legacySample = drikLahiriProvider.longitudeAt(jd + 1.25, body)
        expect(Object.is(sample.longitude, legacySample.longitude)).toBe(true)
        expect(Object.is(sample.longitudeSpeed, legacySample.longitudeSpeed)).toBe(true)
        expect(sample.retrograde).toBe(legacySample.longitudeSpeed < 0)
        expect(Object.is(drikLongitudeOnlyAstronomy.longitudeAt(jd + 1.25, body).longitude, legacySample.longitude)).toBe(true)
      }
    })
  }

  it('declares Drik capabilities and keeps its sunrise on the legacy path', () => {
    const astronomy = bindAstronomy(resolveCalculationSettings({ sunriseMode: 'jhora' }).settings, {
      latitude: 28.6,
      eastLongitude: 77.2,
      timezoneHoursEast: 5.5,
    })
    expect(astronomy.capabilities).toMatchObject({
      retrogradeRule: 'speed_sign',
      sunriseEvents: 'swiss_rise',
      vimshottariYearBases: ['gregorian_mean'],
      charaDasha: true,
      varshaphal: true,
      sunrisePoints: 'legacy_drik_formulas',
    })
    expect(() => astronomy.dayEvents(2_445_846.5)).toThrow(/legacy sunrise path/)
    expect(() => drikLongitudeOnlyAstronomy.ascendantAt(2_445_846.5)).toThrow(/no observer/)
  })

  it('refuses settings it does not implement', () => {
    expect(() => drikPlanetaryModel.bind(
      { ...DRIK_LAHIRI_V1.settings, ayanamsa: { id: 'sss', adjustmentArcseconds: 0 } },
      { latitude: 0, eastLongitude: 0, timezoneHoursEast: 0 }
    )).toThrow(RangeError)
  })
})
