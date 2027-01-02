import type {
  CalculationSettings,
  VimshottariYearBasis,
} from '../profiles'
import type { BirthInput, PlanetPosition } from '../types'

export type AstronomyBody =
  | 'Sun'
  | 'Moon'
  | 'Mars'
  | 'Mercury'
  | 'Jupiter'
  | 'Venus'
  | 'Saturn'
  | 'Rahu'
  | 'Ketu'
/** The nine grahas, as the bound-model interface names them. */
export type Graha = AstronomyBody

export interface AstronomyLongitudeSample {
  readonly longitude: number
  readonly longitudeSpeed: number
  readonly latitude: number
}

export interface AstronomyAscendant {
  readonly longitude: number
  readonly sign: string
  readonly signNumber: number
  readonly degreeInSign: number
}
export type Ascendant = AstronomyAscendant

/**
 * One sidereal longitude sample from a bound model. `retrograde` is the
 * model's own flag (Drik: speed sign; SSS: śīghra limits, memo §4). Consumers
 * never derive it from `longitudeSpeed` (requirements 2.5).
 */
export interface LongitudeSample extends AstronomyLongitudeSample {
  readonly retrograde: boolean
}

/** Latitude (north +), east longitude and time zone of the chart's place. */
export interface Observer {
  readonly latitude: number
  readonly eastLongitude: number
  readonly timezoneHoursEast: number
}

/** Sunrise, sunset and next sunrise of the Vedic day containing an instant (UT JD). */
export interface DayEvents {
  readonly sunrise: number
  readonly sunset: number
  readonly nextSunrise: number
}

/** What a bound model can do. Features gate on this, never on a preset ID. */
export interface ModelCapabilities {
  readonly retrogradeRule: 'speed_sign' | 'sss_shighra_limit'
  readonly speeds: 'ephemeris' | 'numeric_derivative'
  readonly sunriseEvents: 'swiss_rise' | 'sss_event_search'
  /** Year bases this model can map Vimshottari years to instants with. */
  readonly vimshottariYearBases: readonly VimshottariYearBasis[]
  /**
   * Whether AD/PD boundaries under this model are validated against JHora
   * fixtures (requirements 5.7, 8.12). When false, Vimshottari is MD-only.
   */
  readonly fractionalDashas: boolean
  readonly charaDasha: boolean
  readonly varshaphal: boolean
  /** Date-ranged Gochar ingress scanning (POST /api/gochar). */
  readonly gocharRange: boolean
  /** Timeline scoring and Duration Analysis over a saved chart. */
  readonly durationAnalysis: boolean
  /** The LLM wave pipeline over a saved chart (POST /api/unified-charts/[id]/analyze). */
  readonly aiAnalysis: boolean
  /** Special lagnas / upagrahas from the model-neutral `sunrisePoints.ts` rules. */
  readonly sunrisePoints: 'legacy_drik_formulas' | 'model_neutral'
  /** Kunda Lagna has a traced rule for this model. */
  readonly kundaLagna: boolean
  /**
   * JHora verification label for Shadbala / Bhava Bala. `unverified`: the rules
   * for this model are untraced, so results carry `jhoraVerification:
   * 'unverified'` (requirements 4.6). Drik keeps its existing unlabelled output.
   */
  readonly strengthsJhoraVerification: 'unlabelled_legacy' | 'unverified'
  readonly houseCusps: false
}

/** One settings record + one observer. Every evaluation goes through this. */
export interface BoundAstronomy {
  readonly settings: CalculationSettings
  readonly observer: Observer
  readonly capabilities: ModelCapabilities
  /** Component versions that took part in this binding (model, ayanamsa, …). */
  readonly componentVersions: Readonly<Record<string, string>>
  /** Local civil birth input → UT Julian day (memo §1 `julday` for SSS). */
  julianDayFromCivil(input: Pick<BirthInput, 'date' | 'time' | 'timezone'>): number
  /** UTC Date → UT Julian day, with the model's historical precision contract. */
  dateToJulianDay(date: Date): number
  julianDayToDate(julianDayUt: number, precision: 'second' | 'millisecond'): Date
  ayanamsaAt(julianDayUt: number): number
  ascendantAt(julianDayUt: number): Ascendant
  planetsAt(julianDayUt: number, lagnaSignNumber: number): PlanetPosition[]
  longitudeAt(julianDayUt: number, body: Graha): LongitudeSample
  /** Sunrise, sunset and next sunrise around an instant (SSS: memo §11.1). */
  dayEvents(julianDayUt: number): DayEvents
}

export interface PlanetaryModel {
  readonly id: CalculationSettings['planetaryModel']
  readonly version: string
  capabilitiesFor(settings: CalculationSettings): ModelCapabilities
  bind(settings: CalculationSettings, observer: Observer): BoundAstronomy
}

/**
 * Legacy location-free Drik provider shape. Kept only for the extracted Drik
 * object (`drikLahiriProvider`) and its regression tests; feature code uses a
 * {@link BoundAstronomy}. SSS cannot be expressed with this shape (memo §2).
 */
export interface AstronomyProvider {
  birthInputToJulianDay(input: BirthInput): number
  dateToJulianDay(date: Date): number
  julianDayToDate(julianDayUt: number, precision: 'second' | 'millisecond'): Date
  getAyanamsa(julianDayUt: number): number
  computeAscendant(
    julianDayUt: number,
    latitude: number,
    longitude: number
  ): AstronomyAscendant
  computePlanets(julianDayUt: number, lagnaSignNumber: number): PlanetPosition[]
  longitudeAt(julianDayUt: number, body: AstronomyBody): AstronomyLongitudeSample
}
