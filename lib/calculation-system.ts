/**
 * A user's default calculation system: the planetary model and ayanamsa that
 * new charts use, chosen on /account and stored in `User.defaultCalculationSystem`.
 *
 * Pure and client-safe (it only imports the pure `engine/compute/profiles.ts`),
 * so the account page, the chart form and the API route share one contract.
 *
 * The choice covers the two user-facing settings axes. It maps to a supported
 * preset, which fixes the other axes (node model, houses, sunrise, Vimshottari
 * year basis). Options are derived from the presets, so a combination admitted
 * later (requirements 1.8) appears here without code changes, and nothing here
 * compares a preset ID (requirements 1.9).
 */

import {
  CALCULATION_PRESETS,
  DEFAULT_CALCULATION_PROFILE_ID,
  describeCalculationSettings,
  resolveCalculationProfile,
  type AyanamsaId,
  type CalculationLabels,
  type CalculationPreset,
  type CalculationPresetId,
  type PlanetaryModelId,
} from '@/engine/compute/profiles'

export interface CalculationSystemChoice {
  readonly planetaryModel: PlanetaryModelId
  readonly ayanamsa: { readonly id: AyanamsaId; readonly adjustmentArcseconds: number }
}

export interface CalculationSystemOption<Id extends string> {
  readonly id: Id
  readonly label: string
}

function uniqueOptions<Id extends string>(
  pick: (preset: CalculationPreset) => CalculationSystemOption<Id>,
): readonly CalculationSystemOption<Id>[] {
  const seen = new Map<Id, CalculationSystemOption<Id>>()
  for (const preset of CALCULATION_PRESETS) {
    const option = pick(preset)
    if (!seen.has(option.id)) seen.set(option.id, Object.freeze(option))
  }
  return Object.freeze([...seen.values()])
}

/** Every planetary model some preset uses, with its display label. */
export const PLANETARY_MODEL_OPTIONS = uniqueOptions<PlanetaryModelId>((preset) => ({
  id: preset.settings.planetaryModel,
  label: describeCalculationSettings(preset.settings).system,
}))

/** Every ayanamsa some preset uses, with its display label. */
export const AYANAMSA_OPTIONS = uniqueOptions<AyanamsaId>((preset) => ({
  id: preset.settings.ayanamsa.id,
  label: describeCalculationSettings({
    ...preset.settings,
    ayanamsa: { ...preset.settings.ayanamsa, adjustmentArcseconds: 0 },
  }).ayanamsa,
}))

/** The preset this choice selects, or null when the combination is not supported. */
export function presetForCalculationSystem(choice: CalculationSystemChoice): CalculationPreset | null {
  return (
    CALCULATION_PRESETS.find(
      (preset) =>
        preset.settings.planetaryModel === choice.planetaryModel &&
        preset.settings.ayanamsa.id === choice.ayanamsa.id &&
        preset.settings.ayanamsa.adjustmentArcseconds === choice.ayanamsa.adjustmentArcseconds,
    ) ?? null
  )
}

export function calculationSystemOfPreset(preset: CalculationPreset): CalculationSystemChoice {
  return Object.freeze({
    planetaryModel: preset.settings.planetaryModel,
    ayanamsa: Object.freeze({ ...preset.settings.ayanamsa }),
  })
}

/** The app default (Drik + Lahiri), used when a user has not chosen one. */
export const DEFAULT_CALCULATION_SYSTEM: CalculationSystemChoice = calculationSystemOfPreset(
  resolveCalculationProfile(DEFAULT_CALCULATION_PROFILE_ID),
)

/** Ayanamsas that form a supported combination with `planetaryModel`. */
export function supportedAyanamsasFor(planetaryModel: PlanetaryModelId): readonly AyanamsaId[] {
  return AYANAMSA_OPTIONS.map((option) => option.id).filter(
    (ayanamsa) =>
      presetForCalculationSystem({ planetaryModel, ayanamsa: { id: ayanamsa, adjustmentArcseconds: 0 } }) !== null,
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Validate an untyped value (stored JSON or a request body) as a supported
 * choice. Returns null for anything else; callers decide whether that is a
 * 400 (request) or a fall-back to the default (an unreadable stored value).
 */
export function parseCalculationSystemChoice(value: unknown): CalculationSystemChoice | null {
  if (!isRecord(value) || !isRecord(value.ayanamsa)) return null
  const { planetaryModel } = value
  const { id, adjustmentArcseconds } = value.ayanamsa
  if (!PLANETARY_MODEL_OPTIONS.some((option) => option.id === planetaryModel)) return null
  if (!AYANAMSA_OPTIONS.some((option) => option.id === id)) return null
  if (typeof adjustmentArcseconds !== 'number' || !Number.isFinite(adjustmentArcseconds)) return null
  const choice: CalculationSystemChoice = Object.freeze({
    planetaryModel: planetaryModel as PlanetaryModelId,
    ayanamsa: Object.freeze({ id: id as AyanamsaId, adjustmentArcseconds }),
  })
  return presetForCalculationSystem(choice) ? choice : null
}

export interface CalculationSystemView {
  readonly choice: CalculationSystemChoice
  readonly preset: CalculationPresetId
  readonly labels: CalculationLabels
}

/** What GET/PUT /api/account/calculation-system return for a valid choice. */
export function calculationSystemView(choice: CalculationSystemChoice): CalculationSystemView {
  const preset = presetForCalculationSystem(choice)
  if (!preset) throw new Error('calculationSystemView called with an unsupported choice')
  return Object.freeze({
    choice,
    preset: preset.id,
    labels: describeCalculationSettings(preset.settings),
  })
}

export interface CalculationSystemCombination {
  readonly planetaryModel: PlanetaryModelId
  readonly ayanamsa: AyanamsaId
}

/** Every supported model + ayanamsa combination, for building the selectors. */
export const CALCULATION_SYSTEM_COMBINATIONS: readonly CalculationSystemCombination[] = Object.freeze(
  CALCULATION_PRESETS.map((preset) =>
    Object.freeze({
      planetaryModel: preset.settings.planetaryModel,
      ayanamsa: preset.settings.ayanamsa.id,
    }),
  ),
)

// ─── Naming a saved chart's system in lists ─────────────────────────

/** `calculationSystem` in the chart list and detail responses; null when unknown (pasted charts). */
export type ChartSystemLabels = Pick<CalculationLabels, 'system' | 'ayanamsa'> | null | undefined

/** One short name for lists and badges: "Drik · Lahiri", "Sri Surya Siddhanta". */
export function shortSystemLabel(labels: NonNullable<ChartSystemLabels>): string {
  const model = labels.system.split(/ — | \(/)[0]
  return model === labels.ayanamsa ? model : `${model} · ${labels.ayanamsa}`
}

/**
 * The short system name for one entry of a chart picker, or null when every
 * chart in it uses the same system and the name would only add noise.
 */
export function pickerSystemLabel(
  chart: { readonly calculationSystem?: ChartSystemLabels },
  charts: readonly { readonly calculationSystem?: ChartSystemLabels }[],
): string | null {
  if (!chart.calculationSystem) return null
  const names = new Set(charts.flatMap(({ calculationSystem }) =>
    calculationSystem ? [shortSystemLabel(calculationSystem)] : []))
  return names.size > 1 ? shortSystemLabel(chart.calculationSystem) : null
}

/** {@link pickerSystemLabel} as text to append to a plain picker entry: " · Drik · Lahiri" or "". */
export function pickerSystemSuffix(...args: Parameters<typeof pickerSystemLabel>): string {
  const label = pickerSystemLabel(...args)
  return label === null ? '' : ` · ${label}`
}
