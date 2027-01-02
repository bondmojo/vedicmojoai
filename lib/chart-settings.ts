/**
 * Calculation settings of a stored chart.
 *
 * Saved-chart routes take the chart's own settings as the source of truth
 * (requirements 5.1). The record is `UnifiedChart.calculationSettings`: the
 * closed settings record plus the component versions that computed the chart.
 * Rows without it (written by a release that pre-dates the column) fall back
 * to `birthInput.calculationProfile`, and rows without that pre-date presets
 * and are legacy Drik/Lahiri records. Invalid stored provenance is an error,
 * never a guess.
 */

import {
  CalculationProfileValidationError,
  calculationSettingsEqual,
  describeCalculationSettings,
  parseCalculationSettings,
  presetForSettings,
  resolveCalculationProfile,
  resolveCalculationSettings,
  type CalculationSettings,
  type CalculationSettingsSnapshot,
  type ResolvedCalculation,
  type SunriseMode,
} from '@/engine/compute/profiles'

/**
 * The stored columns that decide a chart's settings. Every key is required, so
 * a Prisma `select` that forgets one is a type error instead of an SSS chart
 * silently read as Drik. Spread `CHART_SETTINGS_SELECT` into the select.
 */
export interface StoredChartProvenance {
  readonly calculationPreset: string | null
  readonly calculationSettings: unknown
  readonly birthInput: unknown
  readonly sunriseMode: string
}

export const CHART_SETTINGS_SELECT = {
  calculationPreset: true,
  calculationSettings: true,
  birthInput: true,
  sunriseMode: true,
} as const

/** The JSON stored in `UnifiedChart.calculationSettings`. */
export interface StoredCalculationSettings {
  readonly settings: CalculationSettings
  /** Empty for charts saved before versions were recorded. */
  readonly componentVersions: Readonly<Record<string, string>>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function storedSunriseMode(value: unknown): SunriseMode | undefined {
  if (value === undefined || value === null) return undefined
  if (value === 'precise' || value === 'jhora') return value
  throw new CalculationProfileValidationError(value, `Stored sunriseMode is invalid: ${String(value)}`)
}

/** The provenance columns to write for a computed chart. */
export function calculationColumns(snapshot: CalculationSettingsSnapshot): {
  calculationPreset: string | null
  calculationPresetVersion: string | null
  calculationSettings: StoredCalculationSettings
} {
  return {
    calculationPreset: snapshot.preset,
    calculationPresetVersion: snapshot.presetVersion,
    calculationSettings: {
      settings: snapshot.settings,
      componentVersions: snapshot.componentVersions,
    },
  }
}

export function resolveStoredChartSettings(chart: StoredChartProvenance): ResolvedCalculation {
  const stored = chart.calculationSettings
  if (stored !== null && stored !== undefined) {
    const settings = parseCalculationSettings(isRecord(stored) ? stored.settings : stored)
    const preset = chart.calculationPreset == null
      ? presetForSettings(settings)
      : resolveCalculationProfile(chart.calculationPreset)
    return Object.freeze({ preset, settings })
  }

  const birthInput = isRecord(chart.birthInput) ? chart.birthInput : {}
  return resolveCalculationSettings({
    calculationProfile: birthInput.calculationProfile ?? undefined,
    sunriseMode: storedSunriseMode(birthInput.sunriseMode ?? chart.sunriseMode),
  })
}

/**
 * Whether the chart's Vimshottari tree uses the Gregorian mean year. The
 * dasha-tree backfill scripts rebuild periods with that year length only, so
 * they must leave every other chart alone.
 */
export function usesGregorianMeanDasha(chart: StoredChartProvenance): boolean {
  return resolveStoredChartSettings(chart).settings.vimshottariYearBasis === 'gregorian_mean'
}

// ─── Labels ─────────────────────────────────────────────────────────

/** What the chart list, detail and MCP payloads say about a chart's system. */
export interface ChartCalculationSystem {
  readonly preset: string | null
  readonly system: string
  readonly ayanamsa: string
}

/**
 * The stored chart's system for display, or null when it is not known: pasted
 * charts carry someone else's numbers, and an unreadable record must not break
 * a whole chart list.
 */
export function chartCalculationSystem(
  chart: StoredChartProvenance & { readonly source: string }
): ChartCalculationSystem | null {
  if (chart.source !== 'compute') return null
  try {
    const { preset, settings } = resolveStoredChartSettings(chart)
    const { system, ayanamsa } = describeCalculationSettings(settings)
    return { preset: preset?.id ?? null, system, ayanamsa }
  } catch (error) {
    if (error instanceof CalculationProfileValidationError) return null
    throw error
  }
}

// ─── Comparing two charts ───────────────────────────────────────────

/**
 * Whether two settings place planets in the same way. The sunrise definition is
 * left out: it only moves the sunrise-based points, it is an input option of a
 * saved chart rather than another system, and Drik charts saved with either
 * sunrise mode have always been matched with each other.
 */
export function sameCalculationSystem(a: CalculationSettings, b: CalculationSettings): boolean {
  return calculationSettingsEqual({ ...a, sunrise: b.sunrise }, b)
}

function storedComponentVersions(chart: StoredChartProvenance): Record<string, unknown> {
  const stored = isRecord(chart.calculationSettings) ? chart.calculationSettings.componentVersions : undefined
  return isRecord(stored) ? stored : {}
}

/** Two charts cannot be scored against each other: their systems or formula versions differ. */
export class CalculationSystemMismatchError extends Error {
  readonly code = 'CALCULATION_SYSTEM_MISMATCH'

  constructor(message: string) {
    super(message)
    this.name = 'CalculationSystemMismatchError'
  }
}

/**
 * Throws {@link CalculationSystemMismatchError} unless both charts come from
 * the same system and formula versions (requirements 6.7). A version one side
 * never recorded is unknown, not different.
 */
export function assertSameCalculationSystem(
  a: StoredChartProvenance & { readonly name: string },
  b: StoredChartProvenance & { readonly name: string }
): void {
  const [first, second] = [a, b].map((chart) => resolveStoredChartSettings(chart).settings)
  if (!sameCalculationSystem(first, second)) {
    throw new CalculationSystemMismatchError(
      `These charts use different calculation systems: "${a.name}" is ${describeCalculationSettings(first).system}, ` +
        `"${b.name}" is ${describeCalculationSettings(second).system}. Save both in the same system to match them.`
    )
  }
  const [versionsA, versionsB] = [storedComponentVersions(a), storedComponentVersions(b)]
  const changed = Object.keys(versionsA).some((key) => key in versionsB && versionsA[key] !== versionsB[key])
  if (changed) {
    throw new CalculationSystemMismatchError(
      `"${a.name}" and "${b.name}" were computed with different versions of the same calculation system. ` +
        'Save the older one again to match them.'
    )
  }
}
