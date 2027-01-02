/**
 * Which calculation systems this deployment offers.
 *
 * Some planetary models need an explicit opt-in before users can reach them,
 * independent of `NODE_ENV`. Sri Surya Siddhanta is computed and verified
 * (spec Tasks 1–5) but stays hidden until the practitioner fixture sign-off
 * (spec Task 9.4) and the owner's JHora licence decision:
 *
 *   ENABLE_SSS_CALCULATION=true   # default off
 *
 * Server-only (reads `process.env` at request time). The gate is enforced at
 * the HTTP entry points that accept a calculation choice, so the MCP tools,
 * which call those routes, inherit it. It is keyed on the planetary-model
 * axis, never on a preset ID (requirements 1.9). The engine itself is not
 * gated, so tests and development tools keep computing every model.
 */

import {
  CALCULATION_FEATURE_LABELS,
  CalculationSettingsValidationError,
  describeCalculationSettings,
  presetForSettings,
  type CalculationSettings,
  type PlanetaryModelId,
} from '@/engine/compute/profiles'
import {
  AYANAMSA_OPTIONS,
  CALCULATION_SYSTEM_COMBINATIONS,
  PLANETARY_MODEL_OPTIONS,
  presetForCalculationSystem,
  supportedAyanamsasFor,
  type CalculationSystemCombination,
} from '@/lib/calculation-system'
import { unsupportedFeaturesFor } from '@/lib/calculation-errors'

/** Planetary models that a deployment must opt into, by environment variable. */
const OPT_IN_PLANETARY_MODELS: Readonly<Partial<Record<PlanetaryModelId, string>>> = Object.freeze({
  sss_makaranda: 'ENABLE_SSS_CALCULATION',
})

export function isPlanetaryModelEnabled(
  planetaryModel: PlanetaryModelId,
  env: Readonly<Record<string, string | undefined>> = process.env
): boolean {
  const variable = OPT_IN_PLANETARY_MODELS[planetaryModel]
  if (!variable) return true
  return /^(1|true)$/i.test((env[variable] ?? '').trim())
}

/**
 * Throws the usual 400 validation error, naming the planetary-model axis, when
 * the settings' model is not offered on this deployment.
 */
export function assertCalculationSettingsEnabled(settings: CalculationSettings): void {
  if (isPlanetaryModelEnabled(settings.planetaryModel)) return
  throw new CalculationSettingsValidationError(
    'planetaryModel',
    `${describeCalculationSettings(settings).system} is not enabled on this deployment.`,
    presetForSettings(settings)?.id ?? null
  )
}

/** The names of the features a model + ayanamsa pair does not support yet. */
function unavailableFeatures({ planetaryModel, ayanamsa }: CalculationSystemCombination): string[] {
  const preset = presetForCalculationSystem({ planetaryModel, ayanamsa: { id: ayanamsa, adjustmentArcseconds: 0 } })
  return preset
    ? unsupportedFeaturesFor(preset.settings).map(({ feature }) => CALCULATION_FEATURE_LABELS[feature])
    : []
}

/** The Account page's selector options, restricted to enabled models. */
export function enabledCalculationSystemOptions() {
  const combinations = CALCULATION_SYSTEM_COMBINATIONS.filter((combination) =>
    isPlanetaryModelEnabled(combination.planetaryModel)
  ).map((combination) => ({ ...combination, unavailableFeatures: unavailableFeatures(combination) }))
  return {
    planetaryModels: PLANETARY_MODEL_OPTIONS.filter((option) => isPlanetaryModelEnabled(option.id)).map((option) => ({
      ...option,
      supportedAyanamsas: supportedAyanamsasFor(option.id),
    })),
    ayanamsas: AYANAMSA_OPTIONS.filter((option) => combinations.some((combination) => combination.ayanamsa === option.id)),
    combinations,
  }
}
