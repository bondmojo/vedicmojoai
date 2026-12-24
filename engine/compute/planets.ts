/**
 * Compatibility façade for the historic Drik/Lahiri helpers.
 *
 * New settings-aware code must use a bound model from `astronomy/` directly.
 * This module remains so Drik-only modules (notably Varshaphal, which is
 * capability-gated for other models) retain their public imports while the
 * Swiss-Ephemeris implementation lives in one provider module. Pure zodiac
 * helpers moved to `./zodiac`, so importing them no longer loads Swiss.
 */

import {
  computeDrikSunrise,
  drikBirthInputToJulianDay,
  drikJulianDayToLocalCivil,
  drikLahiriProvider,
  findDrikSolarReturnJulianDay,
  siderealDrikSunLongitude,
} from './astronomy/drikLahiri'
import type { BirthInput, PlanetPosition } from './types'

// Pure helpers live in ./zodiac (no native module). Re-exported for old imports.
export { getSignName, longitudeToSign, SIGNS } from './zodiac'

export function birthInputToJulianDay(input: BirthInput): number {
  return drikBirthInputToJulianDay(input)
}

export function computeAscendant(
  julianDay: number,
  latitude: number,
  longitude: number
): { longitude: number; sign: string; signNumber: number; degreeInSign: number } {
  return drikLahiriProvider.computeAscendant(julianDay, latitude, longitude)
}

export function computePlanetPositions(julianDay: number, lagnaSignNumber: number): PlanetPosition[] {
  return drikLahiriProvider.computePlanets(julianDay, lagnaSignNumber)
}

export const computeSunrise = computeDrikSunrise

export const siderealSunLongitude = siderealDrikSunLongitude

export const findSolarReturnJulianDay = findDrikSolarReturnJulianDay

/**
 * Converts an arbitrary UT Julian day to civil local time. The legacy public
 * contract intentionally rounds to nearest second and emits HH:MM:SS.
 */
export function julianDayToLocalCivil(
  julianDay: number,
  timezoneHours: number
): {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
  date: string
  time: string
  weekday: number
} {
  return drikJulianDayToLocalCivil(julianDay, timezoneHours)
}

export function getAyanamsa(julianDay: number): number {
  return drikLahiriProvider.getAyanamsa(julianDay)
}

