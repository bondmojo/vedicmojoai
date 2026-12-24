/**
 * Model-neutral sunrise-based points (memo §11.2; requirements 4.2).
 *
 * Every rule takes the sunrise/sunset instants, the Sun and a "Lagna at
 * instant" function as inputs, so it does not know which planetary model
 * produced them. The SSS model uses these now; Drik keeps its existing
 * formulas in `specialLagnas.ts` / `upagrahas.ts` until the separate Drik
 * review (requirements 1.4).
 *
 * Notation: `S` is the Sun at the sunrise instant, `e` the clock hours from
 * that sunrise to the birth. The Vedic day starts at the sunrise before the
 * birth, so `e` is never negative; a negative value is an invariant failure
 * and is never normalized by adding 24 hours.
 */

import { reduceAngle } from './astronomy/eventSearch'
import type { DayEvents } from './astronomy/types'

/** Weekday lords, Sunday = 0. */
export const WEEKDAY_LORDS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'] as const

export class SunrisePointInvariantError extends Error {
  readonly code = 'SUNRISE_POINT_INVARIANT'

  constructor(message: string) {
    super(message)
    this.name = 'SunrisePointInvariantError'
  }
}

/** Clock hours from the Vedic day's sunrise to the birth. */
export function hoursSinceSunrise(birthJulianDayUt: number, sunriseJulianDayUt: number): number {
  const hours = (birthJulianDayUt - sunriseJulianDayUt) * 24
  if (!(hours >= 0)) {
    throw new SunrisePointInvariantError(
      `The birth precedes its Vedic day's sunrise by ${-hours} h; the sunrise anchor must be the sunrise before the birth.`
    )
  }
  return hours
}

/** Bhava Lagna: S + 15°·e. */
export function bhavaLagna(sunAtSunrise: number, e: number): number {
  return reduceAngle(sunAtSunrise + 15 * e)
}

/** Hora Lagna: S + 30°·e. */
export function horaLagna(sunAtSunrise: number, e: number): number {
  return reduceAngle(sunAtSunrise + 30 * e)
}

/** Ghati Lagna: S + 75°·e. */
export function ghatiLagna(sunAtSunrise: number, e: number): number {
  return reduceAngle(sunAtSunrise + 75 * e)
}

/** Vighati Lagna: S + 300°·e (2° per vighati). */
export function vighatiLagna(sunAtSunrise: number, e: number): number {
  return reduceAngle(sunAtSunrise + 300 * e)
}

/**
 * Pranapada: natal Sun + 300°·e + 0°, 240° or 120° when the natal Sun is in a
 * movable, fixed or dual sign.
 */
export function pranapada(natalSun: number, e: number): number {
  const sign = Math.floor(reduceAngle(natalSun) / 30) // 0 = Aries
  const modality = sign % 3 // 0 movable, 1 fixed, 2 dual
  const offset = modality === 0 ? 0 : modality === 1 ? 240 : 120
  return reduceAngle(natalSun + 300 * e + offset)
}

/** Bhrigu Bindu: the forward midpoint Rahu + N(Moon − Rahu)/2. */
export function bhriguBindu(rahu: number, moon: number): number {
  return reduceAngle(rahu + reduceAngle(moon - rahu) / 2)
}

export interface SaturnPart {
  readonly isDay: boolean
  /** Weekday of the Vedic day (its sunrise), Sunday = 0. */
  readonly weekday: number
  /** 0-based index of Saturn's eighth within the day or night. */
  readonly partIndex: number
  readonly partStart: number
  readonly partMiddle: number
  readonly partLength: number
}

/**
 * Saturn's eighth of the day or night containing the birth. Day parts start
 * from the weekday lord; night parts start from the fifth lord, counting the
 * weekday lord as first.
 */
export function saturnPart(birthJulianDayUt: number, events: DayEvents, weekday: number): SaturnPart {
  if (!(events.sunrise <= birthJulianDayUt && birthJulianDayUt < events.nextSunrise)) {
    throw new SunrisePointInvariantError('The birth lies outside the Vedic day of the supplied sunrise events.')
  }
  const isDay = birthJulianDayUt < events.sunset
  const start = isDay ? events.sunrise : events.sunset
  const length = isDay ? events.sunset - events.sunrise : events.nextSunrise - events.sunset
  const firstLord = isDay ? weekday : (weekday + 4) % 7
  const saturn = WEEKDAY_LORDS.indexOf('Saturn')
  const partIndex = (saturn - firstLord + 7) % 7
  const partLength = length / 8
  return {
    isDay,
    weekday,
    partIndex,
    partStart: start + partIndex * partLength,
    partMiddle: start + (partIndex + 0.5) * partLength,
    partLength,
  }
}

/** Weekday (Sunday = 0) of the local civil date of a UT instant. */
export function localWeekday(julianDayUt: number, timezoneHoursEast: number): number {
  return (Math.floor(julianDayUt + timezoneHoursEast / 24 + 0.5) + 1) % 7
}

export interface SunrisePointsInput {
  readonly birthJulianDayUt: number
  readonly events: DayEvents
  /** Time zone of the chart's place, for the Vedic day's civil weekday. */
  readonly timezoneHoursEast: number
  readonly sunAtSunrise: number
  readonly natalSun: number
  readonly moon: number
  readonly rahu: number
  /** The model's Lagna at a UT instant. */
  readonly lagnaAt: (julianDayUt: number) => number
}

export interface SunrisePoints {
  readonly hoursSinceSunrise: number
  readonly bhavaLagna: number
  readonly horaLagna: number
  readonly ghatiLagna: number
  readonly vighatiLagna: number
  readonly pranapada: number
  readonly gulika: number
  readonly mandi: number
  readonly bhriguBindu: number
  readonly saturnPart: SaturnPart
}

/** All memo §11.2 sunrise-based points for one birth. */
export function computeSunrisePoints(input: SunrisePointsInput): SunrisePoints {
  const e = hoursSinceSunrise(input.birthJulianDayUt, input.events.sunrise)
  const part = saturnPart(
    input.birthJulianDayUt,
    input.events,
    localWeekday(input.events.sunrise, input.timezoneHoursEast)
  )
  return {
    hoursSinceSunrise: e,
    bhavaLagna: bhavaLagna(input.sunAtSunrise, e),
    horaLagna: horaLagna(input.sunAtSunrise, e),
    ghatiLagna: ghatiLagna(input.sunAtSunrise, e),
    vighatiLagna: vighatiLagna(input.sunAtSunrise, e),
    pranapada: pranapada(input.natalSun, e),
    gulika: input.lagnaAt(part.partStart),
    mandi: input.lagnaAt(part.partMiddle),
    bhriguBindu: bhriguBindu(input.rahu, input.moon),
    saturnPart: part,
  }
}
