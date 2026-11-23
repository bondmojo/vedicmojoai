/**
 * Calculation settings of a stored chart.
 *
 * Saved-chart routes take the chart's own settings as the source of truth
 * (requirements 5.1). Until Task 6 adds persisted settings provenance, the
 * only record is `birthInput.calculationProfile` (written by the compute save
 * path); charts without it pre-date presets and are explicitly legacy
 * Drik/Lahiri records. Invalid stored provenance is an error, never a guess.
 */

import {
  CalculationProfileValidationError,
  resolveCalculationSettings,
  type ResolvedCalculation,
  type SunriseMode,
} from '@/engine/compute/profiles'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function storedSunriseMode(value: unknown): SunriseMode | undefined {
  if (value === undefined || value === null) return undefined
  if (value === 'precise' || value === 'jhora') return value
  throw new CalculationProfileValidationError(value, `Stored sunriseMode is invalid: ${String(value)}`)
}

/** `chart` is any stored chart row; only `birthInput` and `sunriseMode` are read. */
export function resolveStoredChartSettings(chart: object): ResolvedCalculation {
  const row = chart as { birthInput?: unknown; sunriseMode?: unknown }
  const birthInput = isRecord(row.birthInput) ? row.birthInput : {}
  return resolveCalculationSettings({
    calculationProfile: birthInput.calculationProfile ?? undefined,
    sunriseMode: storedSunriseMode(birthInput.sunriseMode ?? row.sunriseMode),
  })
}
