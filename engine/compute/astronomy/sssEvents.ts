/**
 * SSS sunrise and sunset instants by JHora's event search (memo §11.1,
 * `FUN_004a1350` → `FUN_0049c0d0` → `FUN_0049c130`, fully traced).
 *
 * At a trial UT instant `J` the searched quantity is
 * `d(J) = N(Lagna(J) − (Sun(J) + offset))`, with the SSS Lagna (memo §8) and
 * the SSS Sun (memo §2–§5) both through the full chain. Three searches run in
 * order:
 * 1. sunrise (offset −h₀): from the birth instant, scanning **backward**;
 * 2. sunset (offset 180 + h₀): from the stored sunrise, scanning forward;
 * 3. next sunrise (offset −h₀): from the stored sunset, scanning forward.
 *
 * Each scans in 2-hour steps to the §9 straddle (240/120), refines with the §9
 * refinement down to a 1/15-second bracket, and takes the **later** end. The
 * result is stored as a local date and time (`revjul(result − corr/24)`, hour
 * at full precision) and read back as `julday(date, hour + corr)`; the
 * read-back value starts the next search and is the event instant used for the
 * elapsed time. The disc centre (h₀ = 0) is this preset's sunrise definition.
 * No Swiss Ephemeris call is made (requirements 2.7, 8.10).
 */

import type { AyanamsaSetting } from '../profiles'
import { bracketSearch, reduceAngle } from './eventSearch'
import { julday, revjul } from './julianDay'
import { sssAscendantAt } from './suryaSiddhantaMakaranda'
import type { DayEvents, Observer } from './types'

export const SSS_EVENT_SEARCH_PARAMETERS = Object.freeze({
  /** 2 hours, in days (memo §11.1 step 2). */
  stepDays: 0.08333333333333333,
  /** 1/15 s, in days (memo §11.1 step 3). */
  toleranceDays: 7.716049382716049e-07,
  /** VedicMojoAI caps (JHora has none). */
  maxStepBacks: 400,
  maxRefinements: 200,
  /** Sunrise definition offset h₀ for the disc centre (memo §11.1). */
  sunriseOffsetDegrees: 0,
  provenance: 'memo §11.1 (FUN_004a1350 → FUN_0049c0d0 → FUN_0049c130)',
})

/** Typed failure: the event search did not land on a Lagna–Sun crossing. */
export class SssEventSearchError extends Error {
  readonly code = 'SSS_EVENT_SEARCH_FAILED'

  constructor(message: string) {
    super(message)
    this.name = 'SssEventSearchError'
  }
}

export type SssEventKind = 'sunrise' | 'sunset'

/** memo §11.1 offsets: sunrise −h₀, sunset 180 + h₀. */
function eventOffset(kind: SssEventKind, h0: number): number {
  return kind === 'sunrise' ? -h0 : 180 + h0
}

/** d(J) = N(Lagna(J) − (Sun(J) + offset)), in [0, 360). */
export function sssEventAngle(
  kind: SssEventKind,
  julianDayUt: number,
  observer: Observer,
  ayanamsa: AyanamsaSetting,
  h0: number = SSS_EVENT_SEARCH_PARAMETERS.sunriseOffsetDegrees
): number {
  const ascendant = sssAscendantAt(julianDayUt, observer, ayanamsa)
  const sun = ascendant.instant.longitudes.Sun
  return reduceAngle(ascendant.lagna - (sun + eventOffset(kind, h0)))
}

/**
 * memo §11.1 step 4: store as local date and time, read back as UT JD.
 * `corr = −timezone`.
 */
export function roundTripThroughLocalTime(julianDayUt: number, timezoneHoursEast: number): number {
  const corr = -timezoneHoursEast
  const local = revjul(julianDayUt - corr / 24)
  return julday(local.year, local.month, local.day, local.hour + corr)
}

/** One §11.1 search: scan from `start`, refine, take the later end, round-trip. */
export function searchSssEvent(
  kind: SssEventKind,
  start: number,
  direction: 'backward' | 'forward',
  observer: Observer,
  ayanamsa: AyanamsaSetting
): number {
  const angle = (t: number) => sssEventAngle(kind, t, observer, ayanamsa)
  const result = bracketSearch({
    d: angle,
    start,
    step: SSS_EVENT_SEARCH_PARAMETERS.stepDays,
    direction,
    tolerance: SSS_EVENT_SEARCH_PARAMETERS.toleranceDays,
    maxStepBacks: SSS_EVENT_SEARCH_PARAMETERS.maxStepBacks,
    maxRefinements: SSS_EVENT_SEARCH_PARAMETERS.maxRefinements,
    name: `${kind} event search`,
  })
  const stored = roundTripThroughLocalTime(result.instant, observer.timezoneHoursEast)
  // Fail closed rather than return a bracket that missed the crossing
  // (a VedicMojoAI sanity check; it never alters a value).
  const landed = angle(stored)
  const residual = Math.min(landed, 360 - landed)
  if (!(residual < 1)) {
    throw new SssEventSearchError(
      `The SSS ${kind} search did not converge on a Lagna–Sun crossing (residual ${residual}°).`
    )
  }
  return stored
}

/**
 * The Vedic day of a birth: its sunrise (searched backward from the birth),
 * that day's sunset and the next sunrise (each searched forward from the
 * previous stored result). `birthJulianDayUt` must be the birth's
 * `julday(date, hour + corr)`.
 */
export function sssDayEvents(birthJulianDayUt: number, observer: Observer, ayanamsa: AyanamsaSetting): DayEvents {
  const sunrise = searchSssEvent('sunrise', birthJulianDayUt, 'backward', observer, ayanamsa)
  const sunset = searchSssEvent('sunset', sunrise, 'forward', observer, ayanamsa)
  const nextSunrise = searchSssEvent('sunrise', sunset, 'forward', observer, ayanamsa)
  if (!(sunrise <= birthJulianDayUt && sunrise < sunset && sunset < nextSunrise && nextSunrise - sunrise < 1.5)) {
    throw new SssEventSearchError(
      `SSS day events are out of order: sunrise ${sunrise}, sunset ${sunset}, next sunrise ${nextSunrise}.`
    )
  }
  return Object.freeze({ sunrise, sunset, nextSunrise })
}
