/**
 * engine/compute/index.ts — Main entry point for the chart computation engine.
 */

import type { BirthInput, ComputedChart } from './types'
import { calculationSettingsSnapshot } from './profiles'
import { computeSunrisePoints } from './sunrisePoints'
import { bindAstronomyForBirthInput } from './astronomy'
import { resolveExternalSunriseReferences } from './sunrise'
import { parseBirthTime } from './time'
import { computeDivisionalCharts, vargaSignForLongitude } from './divisional'
import { computeNakshatras, computeNakshatraForLongitude } from './nakshatras'
import { computeCharaKarakas } from './karakas'
import { computeAshtakavarga } from './ashtakavarga'
import { computeUpagrahas } from './upagrahas'
import { computeSpecialLagnas } from './specialLagnas'
import { computeArudhaPadas } from './arudhaPadas'
import type { ArudhaPlanetInput } from './arudhaPadas'
import { computePindaStrength } from './pindaStrength'
import { computeTransits } from './transits'
import { computeRelationshipGeometry } from './relationships'
import { computeShadbala } from './shadbala'
import { computeNakshatraRelationships } from './nakshatraRelationships'
import { computeJaimini } from './jaimini'
import { computeBhavaBala } from './bhavaBala'
import { computeYogas } from './yogas'

// Re-export all types
export type { BirthInput, ComputedChart } from './types'
export type {
  CalculationFeature,
  CalculationPreset,
  CalculationPresetId,
  CalculationProfile,
  CalculationProfileId,
  CalculationSettings,
  CalculationSettingsSnapshot,
} from './profiles'
export {
  CalculationFeatureUnsupportedError,
  CalculationProfilePersistenceUnavailableError,
  CalculationProfileUnavailableError,
  CalculationProfileValidationError,
  CalculationSettingsValidationError,
  calculationSettingsSnapshot,
  DEFAULT_CALCULATION_PROFILE_ID,
  describeCalculationSettings,
  DRIK_LAHIRI_V1,
  resolveCalculationProfile,
  resolveCalculationSettings,
  SURYA_SIDDHANTA_MAKARANDA_V1,
} from './profiles'
export type { BoundAstronomy, ModelCapabilities, Observer } from './astronomy'
export { assertFeatureSupported, bindAstronomy, bindAstronomyForBirthInput, observerFromBirthInput } from './astronomy'
export type {
  PlanetPosition,
  NakshatraInfo,
  DivisionalChart,
  DivisionalPlacement,
  CharaKaraka,
  AshtakavargaResult,
  AshtakavargaHouseEntry,
  Upagraha,
  SpecialLagna,
  ArudhaPada,
  PindaStrengthEntry,
  TransitPlanet,
  TransitAnalysis,
  SadeSatiInfo,
  DegreeSadeSatiPeriod,
  DegreeSadeSatiInfo,
  RelationshipGeometry,
  ShadbalResult,
  NakshatraRelationships,
  JaiminiGeometry,
  BhavaBalaResult,
  CharaDashaResult,
  CharaDashaPeriod,
  CharaAntardasha,
  Yoga,
  YogaCategory,
  YogaStrength,
  YogaEvidence,
  MatchRole,
  KootaKey,
  Cancellation,
  KootaEvidence,
  KootaScore,
  MatchVerdict,
  BoundaryRisk,
  AshtakootaResult,
  MangalDoshaNative,
  MatchResult,
  MatchVersionInfo,
} from './types'
export { computeCharaDasha } from './charaDasha'
export { computeYogas } from './yogas'
export type { YogaInput } from './yogas'
export { MATCHMAKING_TABLES_VERSION } from './matchmakingTables'
export { MATCHMAKING_ENGINE_VERSION, describeMatchVersion } from './matchmakingVersion'
export type {
  GocharRangeInput,
  NatalGocharContext,
} from './gochar'
export type {
  GocharGraha,
  GocharOccupancyInterval,
  GocharRangeResult,
} from '@/lib/gocharRange'
export { DEFAULT_GOCHAR_GRAHAS, ALL_GOCHAR_GRAHAS, GOCHAR_BODY_IDS, computeGocharRange, GocharValidationError, resolveNatalGocharContext } from './gochar'

/**
 * Whose Moon and Lagna the chart's transit block (Gochar, Sade Sati) is read
 * from, and as of when. By default that is the chart's own Moon and Lagna, as
 * of now. A Varshaphal casts a chart for the solar-return instant but reads its
 * transits from the NATAL Moon and Lagna, as of the return.
 */
export interface TransitReference {
  moonSignNumber: number
  moonLongitude?: number
  lagnaSignNumber: number
  birthYear: number
  asOf: Date
}

export interface FullChartOptions {
  /** Overrides the default reference for the transit block (see TransitReference). */
  transitReference?: TransitReference
}

/**
 * Computes a complete Vedic chart from birth data.
 */
export function computeFullChart(input: BirthInput, options: FullChartOptions = {}): ComputedChart {
  // Resolve the settings once (preset + sunrise mode, validated against the
  // supported list) and bind the planetary model to the birth place. Every
  // astronomical value below comes from this one binding.
  const sunriseMode = input.sunriseMode ?? 'precise'
  const { resolved, astronomy } = bindAstronomyForBirthInput(input)
  const preset = resolved.preset
  // Step 1: Julian Day (UT)
  const julianDay = astronomy.julianDayFromCivil(input)

  // Step 2: Ayanamsa
  const ayanamsa = astronomy.ayanamsaAt(julianDay)

  // Step 3: Ascendant
  const ascendant = astronomy.ascendantAt(julianDay)

  // Step 4: Planetary positions
  const planets = astronomy.planetsAt(julianDay, ascendant.signNumber)

  // Step 4b: Sunrise-based points from the model-neutral rules (memo §11.2)
  // when the bound model owns its sunrise/sunset events (SSS: the §11.1 event
  // search). No Swiss sunrise is consulted on this path. Drik keeps its legacy
  // sunrise path and formulas below, unchanged (requirements 1.4, 4.2).
  const modelNeutralPoints = astronomy.capabilities.sunrisePoints === 'model_neutral'
  const dayEvents = modelNeutralPoints ? astronomy.dayEvents(julianDay) : undefined
  const sunrisePoints = dayEvents && computeSunrisePoints({
    birthJulianDayUt: julianDay,
    events: dayEvents,
    timezoneHoursEast: input.timezone,
    sunAtSunrise: astronomy.longitudeAt(dayEvents.sunrise, 'Sun').longitude,
    natalSun: planets.find((p) => p.planet === 'Sun')!.longitude,
    moon: planets.find((p) => p.planet === 'Moon')!.longitude,
    rahu: planets.find((p) => p.planet === 'Rahu')!.longitude,
    lagnaAt: (jd) => astronomy.ascendantAt(jd).longitude,
  })

  // Step 5: Nakshatras — EXACTLY one entry per graha (9 entries). Everything
  // downstream that reasons about planet-to-planet nakshatra geometry
  // (nakshatraRelationships.ts) depends on this array staying planets-only.
  const planetNakshatras = computeNakshatras(planets)

  // Step 5b: Ascendant (Lagna) Nakshatra — PVR/JHora methodology: the same
  // sidereal longitude→nakshatra arithmetic used for the grahas, applied to the
  // lagna degree. Kept OUT of `planetNakshatras` so it can never be mistaken for
  // a graha by the relationship/parivartana/cluster scans; it is exposed as its
  // own `ascendantNakshatra` field and appended to the display array below.
  const ascendantNakshatra = computeNakshatraForLongitude(ascendant.longitude, 'Ascendant')

  // Step 6: Divisional charts (D1, D2, D3, D4, D5, D6, D7, D9, D10, D12, D24, D30, D60)
  const divisionalCharts = computeDivisionalCharts(planets, ascendant.longitude)

  // Step 7: Chara Karakas
  const charaKarakas = computeCharaKarakas(planets)

  // Step 8: Ashtakavarga
  const ashtakavarga = computeAshtakavarga(planets, ascendant.signNumber)

  // Step 9: Upagrahas (birth time in seconds from midnight)
  const birthTimeSeconds = parseBirthTime(input.time).secondsSinceMidnight
  const [year, month, day] = input.date.split('-').map(Number)
  const birthDateLocal = new Date(year, month - 1, day)

  const upagrahas = computeUpagrahas(
    planets,
    ascendant.signNumber,
    ascendant.longitude,
    birthDateLocal,
    birthTimeSeconds,
    sunrisePoints && { gulika: sunrisePoints.gulika, mandi: sunrisePoints.mandi }
  )

  // Step 10: Special Lagnas
  // Get D9 lagna sign number from divisional charts
  const d9Chart = divisionalCharts.find((c) => c.division === 9)
  const d9LagnaSignNumber = d9Chart?.lagnaSignNumber ?? ascendant.signNumber

  // Atmakaraka is the first chara karaka (AK)
  const ak = charaKarakas[0]
  const akInD9 = d9Chart?.planets.find((p) => p.planet === ak?.planet)
  const d9AKSignNumber = akInD9?.signNumber ?? d9LagnaSignNumber

  let sunriseJulianDay: number
  let sunriseFallback: boolean
  let specialLagnas: ReturnType<typeof computeSpecialLagnas>
  if (sunrisePoints && dayEvents) {
    // Model-owned events: the Vedic day starts at the sunrise before the birth,
    // so the elapsed time is never negative and never gets +24 h.
    sunriseJulianDay = dayEvents.sunrise
    sunriseFallback = false
    const sunAtSunrise = astronomy.longitudeAt(dayEvents.sunrise, 'Sun').longitude
    specialLagnas = computeSpecialLagnas({
      planets,
      lagnaSignNumber: ascendant.signNumber,
      lagnaLongitude: ascendant.longitude,
      sunLongitudeAtSunrise: sunAtSunrise,
      elapsedHoursSinceSunrise: sunrisePoints.hoursSinceSunrise,
      sunLongitudeAtPreciseSunrise: sunAtSunrise,
      elapsedHoursFromPreciseSunrise: sunrisePoints.hoursSinceSunrise,
      d9AKSignNumber,
      modelNeutral: {
        horaLagna: sunrisePoints.horaLagna,
        ghatiLagna: sunrisePoints.ghatiLagna,
        bhavaLagna: sunrisePoints.bhavaLagna,
        vighatiLagna: sunrisePoints.vighatiLagna,
        pranapada: sunrisePoints.pranapada,
        bhriguBindu: sunrisePoints.bhriguBindu,
      },
    })
  } else {
    // The sunrise module returns only retained external instants. The selected
    // provider, not the native sunrise bridge, supplies every sidereal Sun value.
    const sunriseReferences = resolveExternalSunriseReferences({
      julianDay,
      latitude: input.latitude,
      longitude: input.longitude,
      timezone: input.timezone,
      sunriseMode,
    })
    const drikSunriseJulianDay = sunriseReferences.selected.sunriseJulianDay
    const drikSunriseFallback = sunriseReferences.selected.sunriseFallback
    const sunLongitudeAtSunrise = astronomy.longitudeAt(drikSunriseJulianDay, 'Sun').longitude
    let elapsedHoursSinceSunrise = (julianDay - drikSunriseJulianDay) * 24
    // Preserves the Drik/JHora pre-06:00 result: legacy mode intentionally keeps
    // same-day 06:00 as its raw anchor, then represents it as the prior civil-day
    // elapsed interval. The SSS profile cannot select this mode.
    if (elapsedHoursSinceSunrise < 0) elapsedHoursSinceSunrise += 24

    // Ghati Lagna always needs the precise astronomical sunrise regardless of
    // sunriseMode. In JHora mode the precise external instant is separate, but
    // its Sun longitude still comes from the active provider.
    const preciseSunriseJulianDay = sunriseReferences.precise.sunriseJulianDay
    const sunLongitudeAtPreciseSunrise = astronomy.longitudeAt(preciseSunriseJulianDay, 'Sun').longitude
    let elapsedHoursFromPreciseSunrise = (julianDay - preciseSunriseJulianDay) * 24
    if (elapsedHoursFromPreciseSunrise < 0) elapsedHoursFromPreciseSunrise += 24

    specialLagnas = computeSpecialLagnas({
      planets,
      lagnaSignNumber: ascendant.signNumber,
      lagnaLongitude: ascendant.longitude,
      sunLongitudeAtSunrise,
      elapsedHoursSinceSunrise,
      sunLongitudeAtPreciseSunrise,
      elapsedHoursFromPreciseSunrise,
      d9AKSignNumber,
    })

    sunriseJulianDay = drikSunriseJulianDay
    sunriseFallback = drikSunriseFallback
  }

  // Step 11: Arudha Padas
  const arudhaPadas = computeArudhaPadas(ascendant.signNumber, planets)

  // Step 11b: Per-varga arudhas + projected special lagnas/upagrahas.
  // Each divisional chart gets its own arudha padas (computed from that varga's
  // rashi positions) and the special lagnas / upagrahas projected via longitude.
  for (const dc of divisionalCharts) {
    const vargaArudhas = computeArudhaPadas(
      dc.lagnaSignNumber,
      dc.planets.map((p): ArudhaPlanetInput => ({
        planet: p.planet,
        signNumber: p.signNumber,
      }))
    )
    dc.arudhaPadas = vargaArudhas.map((a) => ({
      abbr: a.abbr,
      signNumber: a.signNumber,
      house_in_chart: a.house_in_chart,
    }))

    dc.specialLagnas = specialLagnas.map((sl) => {
      // Most special lagnas have a genuine ecliptic longitude and project
      // correctly into any varga. The exception is KS (Karakamsa), whose
      // longitude is stored as (d9AKSignNumber-1)×30 — a D9-derived pseudo-
      // longitude. For D9 the projection is coincidentally correct; for other
      // vargas the result has no classical basis and should be interpreted
      // with caution.
      const signNumber = vargaSignForLongitude(sl.longitude, dc.division)
      return {
        abbr: sl.abbr,
        signNumber,
        house: ((signNumber - dc.lagnaSignNumber + 12) % 12) + 1,
      }
    })

    dc.upagrahas = upagrahas.map((u) => {
      const signNumber = vargaSignForLongitude(u.longitude, dc.division)
      return {
        abbr: u.abbr,
        signNumber,
        house: ((signNumber - dc.lagnaSignNumber + 12) % 12) + 1,
      }
    })
  }

  // Step 12: Pinda Strength
  const pindaStrength = computePindaStrength(planets, divisionalCharts)

  // Step 13: Current transits (Gochar)
  const moon = planets.find((p) => p.planet === 'Moon')
  const transitReference: TransitReference = options.transitReference ?? {
    moonSignNumber: moon?.signNumber ?? 1,
    moonLongitude: moon?.longitude,
    lagnaSignNumber: ascendant.signNumber,
    birthYear: parseInt(input.date.split('-')[0]),
    asOf: new Date(),
  }
  const transits = computeTransits(
    transitReference.moonSignNumber,
    transitReference.lagnaSignNumber,
    transitReference.birthYear,
    transitReference.asOf,
    input.latitude,
    input.longitude,
    transitReference.moonLongitude,
    astronomy,
  )

  // Step 14: Deterministic relationship / strength modules (replaces LLM agents).
  const sunLon = planets.find((p) => p.planet === 'Sun')?.longitude ?? 0
  const moonLon = planets.find((p) => p.planet === 'Moon')?.longitude ?? 0
  const elongation = (((moonLon - sunLon) % 360) + 360) % 360
  const waxingMoon = elongation < 180

  // Local sunrise as seconds-from-midnight, derived from the sunrise Julian Day
  // (UT) already computed for the special lagnas: shift by the timezone to get
  // local JD, then take the day-fraction (+0.5 since JD days begin at noon).
  const localSunriseJD = sunriseJulianDay + input.timezone / 24
  const sunriseDayFraction = (((localSunriseJD + 0.5) % 1) + 1) % 1
  const sunriseSeconds = Math.round(sunriseDayFraction * 86400)
  // Drik APPROX: half-day day-length assumption (sunset = sunrise + 12h).
  // A model with sunrise/sunset events uses its sunset event instead.
  const sunsetSeconds = dayEvents
    ? Math.round(((((dayEvents.sunset + input.timezone / 24 + 0.5) % 1) + 1) % 1) * 86400)
    : sunriseSeconds + 43200

  const relationships = computeRelationshipGeometry(
    planets,
    ascendant.signNumber,
    divisionalCharts,
    upagrahas
  )

  const shadbala = computeShadbala(
    planets,
    divisionalCharts,
    birthDateLocal,
    birthTimeSeconds,
    sunriseSeconds,
    sunsetSeconds,
    ascendant.longitude,
    ayanamsa,
    relationships.combustion // FIX-F: single combustion source
  )

  // The lagna's sub-lord is exactly the Ascendant nakshatra entry's sub-lord
  // (same longitude, same computeSubLord call) — reuse it instead of
  // recomputing, and pass the PLANETS-ONLY array so the lagna appears exactly
  // once in `subLords` (as the 'Lagna' entry this function adds itself) and
  // never inside the planet-to-planet parivartana / cluster / sympathy scans.
  const lagnaSubLord = ascendantNakshatra.subLord
  const computedNakshatra = computeNakshatraRelationships(planetNakshatras, lagnaSubLord)

  const computedJaimini = computeJaimini(
    planets,
    ascendant.signNumber,
    specialLagnas,
    sunLon,
    moonLon,
    relationships.houseLords[1] ?? {}
  )

  const bhavaBala = computeBhavaBala(
    shadbala,
    relationships,
    planets,
    ascendant.signNumber,
    waxingMoon,
    relationships.combustion // FIX-F: same single combustion source
  )

  // Shadbala / Bhava Bala run their existing algorithms on the model's inputs
  // (positions, numeric speeds, śīghra flags, sunrise/sunset events). Where
  // the model's strength rules are untraced against JHora the results say so
  // (requirements 4.6); Drik output carries no label.
  if (astronomy.capabilities.strengthsJhoraVerification === 'unverified') {
    shadbala.jhoraVerification = 'unverified'
    bhavaBala.jhoraVerification = 'unverified'
  }

  // Step 15: Named-yoga catalogue (deterministic, no LLM) — runs after relationships
  // so it can consume houseLords/aspects/conjunctions/mutualReception/combustion as
  // the single source of truth (never re-derives them).
  const yogas = computeYogas({
    planets,
    lagnaSignNumber: ascendant.signNumber,
    houseLordsD1: relationships.houseLords[1] ?? {},
    aspects: relationships.aspects,
    conjunctions: relationships.conjunctions,
    mutualReception: relationships.mutualReception,
    combustion: relationships.combustion,
  })

  return {
    input,
    calculationProfile: preset?.id ?? null,
    calculationSettings: calculationSettingsSnapshot(resolved, astronomy.componentVersions),
    sunriseMode: sunriseFallback ? 'jhora' : sunriseMode,
    sunriseFallback,
    julianDay,
    ayanamsa,
    lagna: ascendant.sign,
    lagnaSignNumber: ascendant.signNumber,
    lagnaLongitude: ascendant.longitude,
    lagnaDegreeInSign: ascendant.degreeInSign,
    planets,
    // Display/serialization array: the 9 grahas followed by the Ascendant. The
    // Ascendant is LAST so any consumer that slices/zips the first 9 against
    // `planets` is unaffected. Readers that need grahas only must filter on
    // `planet !== 'Ascendant'` (or use `planets`); readers that want the lagna
    // nakshatra should prefer the `ascendantNakshatra` field below.
    nakshatras: [...planetNakshatras, ascendantNakshatra],
    ascendantNakshatra,
    divisionalCharts,
    charaKarakas,
    ashtakavarga,
    upagrahas,
    specialLagnas,
    arudhaPadas,
    pindaStrength,
    transits,
    relationships,
    shadbala,
    computedNakshatra,
    computedJaimini,
    bhavaBala,
    yogas,
    ...(astronomy.capabilities.kundaLagna
      ? {}
      : {
          unsupportedPoints: [{
            name: 'Kunda Lagna',
            abbr: 'KL',
            reason: 'Kunda Lagna has no traced rule for this planetary model (memo §11.3); it is omitted rather than copied from Ghati Lagna.',
          }],
        }),
    ...(dayEvents ? { dayEvents: { ...dayEvents } } : {}),
  }
}
