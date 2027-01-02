/**
 * Settings → bound planetary model, and capability-driven feature guards.
 *
 * Models are looked up by the settings' `planetaryModel` axis. No preset ID is
 * compared anywhere here (requirements 1.9). A model that is not registered
 * fails closed with `CalculationProfileUnavailableError`.
 */

import {
  assertSupportedSettings,
  CalculationFeatureUnsupportedError,
  CalculationProfileUnavailableError,
  describeCalculationSettings,
  presetForSettings,
  resolveCalculationSettings,
  type CalculationFeature,
  type CalculationSettings,
  type PlanetaryModelId,
  type ResolvedCalculation,
} from '../profiles'
import type { BirthInput } from '../types'
import { drikPlanetaryModel } from './drikLahiri'
import { sssPlanetaryModel } from './sssModel'
import type { BoundAstronomy, ModelCapabilities, Observer, PlanetaryModel } from './types'

/**
 * Registered models. The SSS model is registered together with the
 * capability guards in every route and MCP-facing route (requirements 1.10).
 */
const PLANETARY_MODELS: Readonly<Partial<Record<PlanetaryModelId, PlanetaryModel>>> = Object.freeze({
  drik: drikPlanetaryModel,
  sss_makaranda: sssPlanetaryModel,
})

function modelFor(settings: CalculationSettings): PlanetaryModel {
  assertSupportedSettings(settings)
  const model = PLANETARY_MODELS[settings.planetaryModel]
  if (!model) {
    throw new CalculationProfileUnavailableError(
      presetForSettings(settings)?.id ?? null,
      `${describeCalculationSettings(settings).system} is defined but its planetary model is not registered.`
    )
  }
  return model
}

/** Bind the settings' planetary model to an observer. Every evaluation goes through the result. */
export function bindAstronomy(settings: CalculationSettings, observer: Observer): BoundAstronomy {
  return modelFor(settings).bind(settings, observer)
}

/** The chart's birth place as an observer. `BirthInput.longitude` is east-positive. */
export function observerFromBirthInput(
  input: Pick<BirthInput, 'latitude' | 'longitude' | 'timezone'>
): Observer {
  return Object.freeze({
    latitude: input.latitude,
    eastLongitude: input.longitude,
    timezoneHoursEast: input.timezone,
  })
}

/** Resolve a birth input's preset + sunrise mode and bind to its birth place. */
export function bindAstronomyForBirthInput(
  input: Pick<BirthInput, 'calculationProfile' | 'sunriseMode' | 'latitude' | 'longitude' | 'timezone'>
): { resolved: ResolvedCalculation; astronomy: BoundAstronomy } {
  const resolved = resolveCalculationSettings({
    calculationProfile: input.calculationProfile,
    sunriseMode: input.sunriseMode,
  })
  return { resolved, astronomy: bindAstronomy(resolved.settings, observerFromBirthInput(input)) }
}

/** The capabilities a binding of `settings` would have, without binding. */
export function capabilitiesForSettings(settings: CalculationSettings): ModelCapabilities {
  return modelFor(settings).capabilitiesFor(settings)
}

/**
 * Throws {@link CalculationFeatureUnsupportedError} (HTTP 422) when the model
 * behind `settings` does not support `feature`. Routes and MCP-facing routes
 * call this before computing, so an unsupported request never receives a
 * Drik-derived value (requirements 1.10).
 */
export function assertFeatureSupported(settings: CalculationSettings, feature: CalculationFeature): void {
  const capabilities = capabilitiesForSettings(settings)
  const system = describeCalculationSettings(settings).system
  const unsupported = (
    code: CalculationFeatureUnsupportedError['code'],
    message: string
  ): never => {
    throw new CalculationFeatureUnsupportedError(feature, code, settings, message)
  }

  switch (feature) {
    case 'vimshottari':
      if (!capabilities.vimshottariYearBases.includes(settings.vimshottariYearBasis)) {
        unsupported(
          'PROFILE_FEATURE_UNSUPPORTED',
          `${system}: Vimshottari with ${describeCalculationSettings(settings).vimshottariYearBasis} is not implemented yet.`
        )
      }
      return
    case 'vimshottari_subperiods':
      if (!capabilities.fractionalDashas) {
        unsupported(
          'PROFILE_FRACTIONAL_DASHA_UNVALIDATED',
          `${system}: antardasha and pratyantardasha boundaries are not yet validated against JHora fixtures.`
        )
      }
      return
    case 'chara_dasha':
      if (!capabilities.charaDasha) {
        unsupported(
          'PROFILE_TEMPORAL_CONVENTION_UNRESOLVED',
          `${system}: Chara Dasha is unavailable until its temporal convention is approved and verified.`
        )
      }
      return
    case 'varshaphal':
      if (!capabilities.varshaphal) {
        unsupported(
          'PROFILE_TEMPORAL_CONVENTION_UNRESOLVED',
          `${system}: Varshaphal / Varsha Pravesh is unavailable until its temporal convention is approved and verified.`
        )
      }
      return
    case 'gochar_range':
      if (!capabilities.gocharRange) {
        unsupported('PROFILE_FEATURE_UNSUPPORTED', `${system}: date-ranged Gochar is not implemented yet.`)
      }
      return
    case 'timeline':
    case 'duration_analysis':
      if (!capabilities.fractionalDashas) {
        unsupported(
          'PROFILE_FRACTIONAL_DASHA_UNVALIDATED',
          `${system}: dasha periods below Mahadasha are not yet validated, so period timelines are unavailable.`
        )
      }
      if (!capabilities.durationAnalysis) {
        unsupported(
          'PROFILE_FEATURE_UNSUPPORTED',
          `${system}: timeline scoring and Duration Analysis are not implemented yet (transit overlay and score calibration pending).`
        )
      }
      return
    case 'ai_analysis':
      if (!capabilities.aiAnalysis) {
        unsupported('PROFILE_FEATURE_UNSUPPORTED', `${system}: AI Analysis is not available yet.`)
      }
      return
  }
}

export type {
  Ascendant,
  AstronomyAscendant,
  AstronomyBody,
  AstronomyLongitudeSample,
  AstronomyProvider,
  BoundAstronomy,
  DayEvents,
  Graha,
  LongitudeSample,
  ModelCapabilities,
  Observer,
  PlanetaryModel,
} from './types'
export { drikLahiriProvider, drikLongitudeOnlyAstronomy, drikPlanetaryModel } from './drikLahiri'
export { sssPlanetaryModel } from './sssModel'
