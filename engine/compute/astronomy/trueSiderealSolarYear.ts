/**
 * Vimshottari "true sidereal solar years" — JHora year type 3 (memo §9).
 *
 * One dasha year is one complete sidereal revolution of the bound model's Sun:
 * the instant for `years` from birth is where the Sun reaches
 * natalSun + 360° × years. Each instant is an independent search from the
 * birth instant: JHora's guess (birth + years × 365.24219 + 30 days, stored
 * and read back as local time), a 10-day step back until the target is
 * straddled, then the shared bracket refinement down to a 1-second bracket,
 * returning the **later** end (memo §9 step 7). No fixed day count is used.
 *
 * The Sun at every trial instant goes through the bound model's full chain
 * (SSS: day count → equation of time with the ayanamsa at that instant → true
 * Sun), with the chart's observer and time zone (requirements 2.10, 3.5).
 */

import { bracketSearch, reduceAngle } from './eventSearch'
import { julday, revjul } from './julianDay'
import type { BoundAstronomy } from './types'

/** memo §9: stop once the bracket is ≤ 1 s. */
export const TRUE_SIDEREAL_YEAR_SEARCH = Object.freeze({
  guessDaysPerYear: 365.24219,
  guessOffsetDays: 30,
  stepDays: 10,
  toleranceDays: 1.1574074074074073e-05,
  maxStepBacks: 50,
  maxRefinements: 200,
})

export interface DashaYearContext {
  /** The seed is always the birth instant (UT JD). */
  readonly birthJulianDayUt: number
  /** The bound model's Sun at birth, full chain. */
  readonly natalSun: number
  /** Carries the birth observer and time zone. */
  readonly astronomy: BoundAstronomy
}

export interface DashaYearStrategy {
  readonly yearBasis: 'true_sidereal_solar_revolution'
  /** UT JD at `signedYearsFromBirth` dasha years from the birth instant. */
  instantAtDashaYears(context: DashaYearContext, signedYearsFromBirth: number): number
}

/** memo §9 step 1: the guess, stored and read back through local time. */
export function trueSiderealYearGuess(context: DashaYearContext, years: number): number {
  const corr = -context.astronomy.observer.timezoneHoursEast
  const guess = (context.birthJulianDayUt + years * TRUE_SIDEREAL_YEAR_SEARCH.guessDaysPerYear) + TRUE_SIDEREAL_YEAR_SEARCH.guessOffsetDays
  const local = revjul(guess - corr * 0.041666666666666664)
  return julday(local.year, local.month, local.day, corr + local.hour)
}

export const trueSiderealSolarYearStrategy: DashaYearStrategy = Object.freeze({
  yearBasis: 'true_sidereal_solar_revolution' as const,
  instantAtDashaYears(context: DashaYearContext, years: number): number {
    const target = years * 360 + context.natalSun
    const d = (julianDayUt: number) => reduceAngle(context.astronomy.longitudeAt(julianDayUt, 'Sun').longitude - target)
    return bracketSearch({
      d,
      start: trueSiderealYearGuess(context, years),
      step: TRUE_SIDEREAL_YEAR_SEARCH.stepDays,
      tolerance: TRUE_SIDEREAL_YEAR_SEARCH.toleranceDays,
      maxStepBacks: TRUE_SIDEREAL_YEAR_SEARCH.maxStepBacks,
      maxRefinements: TRUE_SIDEREAL_YEAR_SEARCH.maxRefinements,
      name: 'true sidereal solar year',
    }).instant
  },
})
