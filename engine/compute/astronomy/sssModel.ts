/**
 * The SSS/Makaranda planetary model behind the observer-bound interface.
 *
 * Composes the pure memo formulas (`suryaSiddhantaMakaranda.ts`), the event
 * search (`sssEvents.ts`) and the pure Julian Day (`julianDay.ts`). Nothing
 * here imports Swiss Ephemeris, the Drik provider or `planets.ts`.
 *
 * VedicMojoAI choices (not JHora rules), documented per requirements 2.5:
 * - speeds are a central difference of the model over ±{@link SSS_SPEED_HALF_STEP_DAYS};
 *   JHora reports 0 for every SSS speed;
 * - ecliptic latitude is not part of the SSS model here and is reported as 0.
 */

import type { CalculationSettings } from '../profiles'
import { parseBirthTime } from '../time'
import type { BirthInput, PlanetPosition } from '../types'
import { SIGNS, signNumberForLongitudeExact } from '../zodiac'
import { dateToJulianDayPure, julday, julianDayToDatePure } from './julianDay'
import { sssDayEvents } from './sssEvents'
import {
  assertSssBirthDate,
  assertSssLatitude,
  sssAscendantAt,
  sssStateAt,
  type SssGraha,
} from './suryaSiddhantaMakaranda'
import type {
  Ascendant,
  BoundAstronomy,
  Graha,
  LongitudeSample,
  ModelCapabilities,
  Observer,
  PlanetaryModel,
} from './types'

export const SSS_MODEL_VERSION = '1.0.0'
export const SSS_FORMULA_SOURCE = 'jhora-8.0-sss-formula-memo-2026-11-22'
/** Half-step of the central-difference speed, in days (VedicMojoAI choice). */
export const SSS_SPEED_HALF_STEP_DAYS = 1 / 48

const GRAHA_ORDER: readonly SssGraha[] = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu']

export const SSS_CAPABILITIES: ModelCapabilities = Object.freeze({
  retrogradeRule: 'sss_shighra_limit',
  speeds: 'numeric_derivative',
  sunriseEvents: 'sss_event_search',
  // JHora year type 3 (memo §9), validated at ±2 s on every India and Mojo
  // MD/AD/PD boundary (suryaSiddhantaMakaranda.dasha.test.ts).
  vimshottariYearBases: Object.freeze(['true_sidereal_solar_revolution'] as const),
  fractionalDashas: true,
  charaDasha: false,
  varshaphal: false,
  gocharRange: false,
  durationAnalysis: false,
  aiAnalysis: false,
  sunrisePoints: 'model_neutral',
  kundaLagna: false,
  strengthsJhoraVerification: 'unverified',
  houseCusps: false,
})

function assertSssSettings(settings: CalculationSettings): void {
  if (settings.planetaryModel !== 'sss_makaranda') {
    throw new RangeError(`The SSS model cannot bind planetary model ${settings.planetaryModel}`)
  }
  if (settings.ayanamsa.id !== 'sss') {
    throw new RangeError(`The SSS model has no ${settings.ayanamsa.id} ayanamsa implementation (memo §11.3)`)
  }
  if (settings.nodeModel !== 'mean') {
    throw new RangeError('SSS nodes come from the mean revolution count (memo §3–§4)')
  }
  if (settings.sunrise !== 'sss_disc_centre') {
    throw new RangeError(`The SSS model implements the disc-centre sunrise only, not ${settings.sunrise}`)
  }
}

function signedArc(to: number, from: number): number {
  const delta = (((to - from) % 360) + 540) % 360 - 180
  return delta
}

function placement(planet: string, longitude: number, lagnaSignNumber: number) {
  const signNumber = signNumberForLongitudeExact(longitude)
  return {
    planet,
    sign: SIGNS[signNumber - 1],
    signNumber,
    degreeInSign: longitude % 30,
    house: ((signNumber - lagnaSignNumber + 12) % 12) + 1,
  }
}

export const sssPlanetaryModel: PlanetaryModel = Object.freeze({
  id: 'sss_makaranda' as const,
  version: SSS_MODEL_VERSION,
  capabilitiesFor(settings: CalculationSettings): ModelCapabilities {
    assertSssSettings(settings)
    return SSS_CAPABILITIES
  },
  bind(settings: CalculationSettings, observer: Observer): BoundAstronomy {
    assertSssSettings(settings)
    assertSssLatitude(observer.latitude)
    const boundObserver: Observer = Object.freeze({ ...observer })
    const ayanamsa = settings.ayanamsa
    const state = (jd: number) => sssStateAt(jd, boundObserver, ayanamsa)
    const speedOf = (jd: number, body: SssGraha): number => {
      const h = SSS_SPEED_HALF_STEP_DAYS
      return signedArc(state(jd + h).longitudes[body], state(jd - h).longitudes[body]) / (2 * h)
    }

    const bound: BoundAstronomy = {
      settings,
      observer: boundObserver,
      capabilities: SSS_CAPABILITIES,
      componentVersions: Object.freeze({
        planetaryModel: `sss_makaranda@${SSS_MODEL_VERSION}`,
        ayanamsa: `sss@${SSS_MODEL_VERSION}`,
        formulaSource: SSS_FORMULA_SOURCE,
      }),
      julianDayFromCivil(input: Pick<BirthInput, 'date' | 'time' | 'timezone'>): number {
        assertSssBirthDate(input.date)
        const [year, month, day] = input.date.split('-').map(Number)
        const hour = parseBirthTime(input.time).secondsSinceMidnight / 3600
        const corr = -input.timezone
        return julday(year, month, day, corr + hour)
      },
      dateToJulianDay: dateToJulianDayPure,
      julianDayToDate: julianDayToDatePure,
      ayanamsaAt(jd: number): number {
        return state(jd).activeAyanamsa
      },
      ascendantAt(jd: number): Ascendant {
        const longitude = sssAscendantAt(jd, boundObserver, ayanamsa).lagna
        const { sign, signNumber, degreeInSign } = placement('Lagna', longitude, 1)
        return { longitude, sign, signNumber, degreeInSign }
      },
      planetsAt(jd: number, lagnaSignNumber: number): PlanetPosition[] {
        const now = state(jd)
        const before = state(jd - SSS_SPEED_HALF_STEP_DAYS)
        const after = state(jd + SSS_SPEED_HALF_STEP_DAYS)
        return GRAHA_ORDER.map((body) => {
          const longitude = now.longitudes[body]
          return {
            ...placement(body, longitude, lagnaSignNumber),
            longitude,
            latitude: 0,
            speed: signedArc(after.longitudes[body], before.longitudes[body]) / (2 * SSS_SPEED_HALF_STEP_DAYS),
            retrograde: now.retrograde[body],
          }
        })
      },
      longitudeAt(jd: number, body: Graha): LongitudeSample {
        const now = state(jd)
        let speed: number | undefined
        return {
          longitude: now.longitudes[body],
          latitude: 0,
          retrograde: now.retrograde[body],
          // Lazy: scans that only need longitude and the flag skip two evaluations.
          get longitudeSpeed(): number {
            if (speed === undefined) speed = speedOf(jd, body)
            return speed
          },
        }
      },
      dayEvents(jd: number) {
        return sssDayEvents(jd, boundObserver, ayanamsa)
      },
    }
    return Object.freeze(bound)
  },
})
