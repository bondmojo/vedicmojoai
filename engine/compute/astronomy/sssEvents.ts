/**
 * SSS sunrise and sunset instants by JHora's event search (memo §11.1).
 *
 * Sunrise is the UT instant at which the SSS Lagna (memo §8, full chain)
 * reaches the SSS Sun (memo §2–§5, full chain); sunset is the instant it
 * reaches the Sun + 180°. The search is the shared §9 bracket search with its
 * 240/120 straddle thresholds, returning the later end of the final bracket.
 * The sunrise definition is the disc centre (h₀ = 0), which both fixtures
 * match. No Swiss Ephemeris call is made (requirements 2.7, 8.10).
 *
 * **Untraced parameters (memo §11.3).** JHora's start point, step and
 * tolerance for this mode were not traced; they set its 0–7 ms landing offset.
 * VedicMojoAI's documented choice below is *not* fitted to the fixtures: start
 * at the instant of interest, step back 10 minutes (small enough that the
 * Lagna–Sun angle moves < 120° per step away from the polar limit), and narrow
 * the bracket to 1e-9 day (≈ 86 µs), i.e. effectively the exact root of the
 * Lagna–Sun angle. Consequence: sunrise-based points reproduce JHora at its
 * *exact root*; where JHora's own search lands a few ms later (Mojo, memo
 * §11.2 table), the residuals listed there remain.
 */

import type { AyanamsaSetting } from '../profiles'
import { bracketSearch, reduceAngle } from './eventSearch'
import { sssAscendantAt } from './suryaSiddhantaMakaranda'
import type { DayEvents, Observer } from './types'

export const SSS_EVENT_SEARCH_PARAMETERS = Object.freeze({
  /** 10 minutes, in days. VedicMojoAI choice (untraced in JHora). */
  stepDays: 10 / 1440,
  /** ≈ 86 µs. VedicMojoAI choice (untraced in JHora). */
  toleranceDays: 1e-9,
  maxStepBacks: 400,
  maxRefinements: 200,
  /** Sunrise definition offset h₀ for the disc centre (memo §11.1). */
  sunriseOffsetDegrees: 0,
  provenance: 'memo §11.1 algorithm; start/step/tolerance are VedicMojoAI choices (memo §11.3)',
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

/** The Lagna–Sun angle whose wrap through 0 is the event, in [0, 360). */
export function sssEventAngle(
  kind: SssEventKind,
  julianDayUt: number,
  observer: Observer,
  ayanamsa: AyanamsaSetting
): number {
  const ascendant = sssAscendantAt(julianDayUt, observer, ayanamsa)
  const sun = ascendant.instant.longitudes.Sun
  const target = kind === 'sunrise' ? sun : sun + 180
  return reduceAngle(ascendant.lagna - target)
}

/** The latest SSS sunrise or sunset at or before `julianDayUt`. */
export function latestSssEventAtOrBefore(
  kind: SssEventKind,
  julianDayUt: number,
  observer: Observer,
  ayanamsa: AyanamsaSetting
): number {
  const angle = (t: number) => sssEventAngle(kind, t, observer, ayanamsa)
  const result = bracketSearch({
    d: angle,
    start: julianDayUt,
    step: SSS_EVENT_SEARCH_PARAMETERS.stepDays,
    tolerance: SSS_EVENT_SEARCH_PARAMETERS.toleranceDays,
    maxStepBacks: SSS_EVENT_SEARCH_PARAMETERS.maxStepBacks,
    maxRefinements: SSS_EVENT_SEARCH_PARAMETERS.maxRefinements,
    name: `${kind} event search`,
  })
  // Fail closed rather than return a bracket that missed the crossing.
  const landed = angle(result.instant)
  const residual = Math.min(landed, 360 - landed)
  if (!(residual < 1)) {
    throw new SssEventSearchError(
      `The SSS ${kind} search did not converge on a Lagna–Sun crossing (residual ${residual}°).`
    )
  }
  return result.instant
}

/**
 * The Vedic day containing `julianDayUt`: its sunrise (the latest sunrise at or
 * before the instant), that day's sunset, and the next sunrise.
 */
export function sssDayEvents(julianDayUt: number, observer: Observer, ayanamsa: AyanamsaSetting): DayEvents {
  const sunrise = latestSssEventAtOrBefore('sunrise', julianDayUt, observer, ayanamsa)
  const sunset = latestSssEventAtOrBefore('sunset', sunrise + 1, observer, ayanamsa)
  const nextSunrise = latestSssEventAtOrBefore('sunrise', sunrise + 1.5, observer, ayanamsa)
  if (!(sunrise <= julianDayUt && sunrise < sunset && sunset < nextSunrise && nextSunrise - sunrise < 1.5)) {
    throw new SssEventSearchError(
      `SSS day events are out of order: sunrise ${sunrise}, sunset ${sunset}, next sunrise ${nextSunrise}.`
    )
  }
  return Object.freeze({ sunrise, sunset, nextSunrise })
}
