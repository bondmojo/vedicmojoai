/**
 * Vimshottari under calculation settings: the year-basis strategy is chosen by
 * `settings.vimshottariYearBasis` (requirements 1.7, 3.5–3.7; design
 * "Vimshottari Design").
 *
 * - `gregorian_mean`: the existing Drik tree (`YEAR_DAYS = 365.2425`), which is
 *   reachable only through this axis value and never reused for another basis.
 * - `true_sidereal_solar_revolution`: JHora year type 3 (memo §9) through the
 *   bound model, with its observer and time zone.
 *
 * The capability guard runs first, so a model without the year basis gets a
 * typed 422 instead of a tree.
 */

import type { DashaTree } from '@/lib/types'
import { computeVimshottari, computeVimshottariWithCalendar, type DashaCalendar } from '../computeVimshottari'
import { assertFeatureSupported } from './astronomy'
import { julianDayToDatePure } from './astronomy/julianDay'
import {
  trueSiderealSolarYearStrategy,
  type DashaYearContext,
} from './astronomy/trueSiderealSolarYear'
import type { CalculationSettings } from './profiles'
import { bindAstronomyForBirthInput } from './astronomy'
import type { BirthInput } from './types'

/** What a calendar year basis needs: the bound model, birth JD, natal Sun and a model-precision Moon. */
export interface CalendarDashaSeed extends DashaYearContext {
  /**
   * The model's own Moon at birth. A calendar basis is accurate to ±2 s only
   * with the model's ~10⁻⁸° Moon, never a rounded stored value.
   */
  readonly moonLongitude: number
}

export interface SettingsVimshottariInput {
  readonly settings: CalculationSettings
  /** Moon longitude for the `gregorian_mean` (Drik) tree. */
  readonly moonLongitude: number
  /** Birth instant as a UTC Date (fractional seconds to the millisecond). */
  readonly birthDate: Date
  /** Built only for a calendar year basis. */
  readonly calendarSeed?: () => CalendarDashaSeed
}

/** The calendar that maps dasha years to instants for `context`'s year basis. */
export function trueSiderealSolarYearCalendar(context: DashaYearContext): DashaCalendar {
  return {
    dateAtYears: (years) =>
      julianDayToDatePure(trueSiderealSolarYearStrategy.instantAtDashaYears(context, years), 'millisecond'),
  }
}

export function computeVimshottariForSettings(input: SettingsVimshottariInput): DashaTree {
  assertFeatureSupported(input.settings, 'vimshottari')
  switch (input.settings.vimshottariYearBasis) {
    case 'gregorian_mean':
      return computeVimshottari(input.moonLongitude, input.birthDate)
    case 'true_sidereal_solar_revolution': {
      if (!input.calendarSeed) {
        throw new Error('A true-sidereal-solar-year Vimshottari needs the bound model, birth Sun and Moon.')
      }
      const seed = input.calendarSeed()
      return computeVimshottariWithCalendar(
        seed.moonLongitude,
        input.birthDate,
        trueSiderealSolarYearCalendar(seed),
        // AD/PD only once validated against the JHora expansions (requirements 5.7).
        { subperiods: seed.astronomy.capabilities.fractionalDashas }
      )
    }
  }
}

/** The calendar seed for a birth input: bind to the birth place, then the model's JD, Sun and Moon. */
export function calendarSeedForBirthInput(input: BirthInput): CalendarDashaSeed {
  const { astronomy } = bindAstronomyForBirthInput(input)
  const birthJulianDayUt = astronomy.julianDayFromCivil(input)
  return {
    astronomy,
    birthJulianDayUt,
    natalSun: astronomy.longitudeAt(birthJulianDayUt, 'Sun').longitude,
    moonLongitude: astronomy.longitudeAt(birthJulianDayUt, 'Moon').longitude,
  }
}
