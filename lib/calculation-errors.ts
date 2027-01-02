/**
 * One mapping from calculation errors to HTTP responses, shared by every
 * route that computes under calculation settings.
 *
 * - Invalid preset/settings, range or latitude → 400.
 * - A registered model that does not support the feature → 422 with the typed
 *   code (requirements 1.10, 4.5, 5.7).
 * - A known preset whose model is not registered → 422.
 * - Two charts from different calculation systems → 422.
 */

import { NextResponse } from 'next/server'
import { assertFeatureSupported } from '@/engine/compute/astronomy'
import {
  CALCULATION_FEATURE_LABELS,
  CalculationFeatureUnsupportedError,
  CalculationProfileUnavailableError,
  CalculationProfileValidationError,
  type CalculationFeature,
  type CalculationSettings,
} from '@/engine/compute/profiles'
import { CalculationSystemMismatchError } from '@/lib/chart-settings'

export function calculationErrorResponse(error: unknown): NextResponse | null {
  if (error instanceof CalculationFeatureUnsupportedError) {
    return NextResponse.json(error.toResponseBody(), { status: 422 })
  }
  if (error instanceof CalculationSystemMismatchError) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: 422 })
  }
  if (error instanceof CalculationProfileUnavailableError) {
    return NextResponse.json(
      { error: error.message, code: error.code, calculationProfile: error.calculationProfile },
      { status: 422 }
    )
  }
  if (error instanceof CalculationProfileValidationError) {
    return NextResponse.json(
      {
        error: 'Invalid input',
        message: error.message,
        code: error.code,
        calculationProfile: error.calculationProfile,
        ...(error.axis ? { axis: error.axis } : {}),
        ...('range' in error && typeof error.range === 'string' ? { range: error.range } : {}),
      },
      { status: 400 }
    )
  }
  return null
}

type UnsupportedFeature = ReturnType<CalculationFeatureUnsupportedError['toResponseBody']>

/** Every feature these settings do not support, in the shape of the 422 body each would get. */
export function unsupportedFeaturesFor(settings: CalculationSettings): UnsupportedFeature[] {
  const unsupported: UnsupportedFeature[] = []
  for (const feature of Object.keys(CALCULATION_FEATURE_LABELS) as CalculationFeature[]) {
    computeOrUnsupported(() => assertFeatureSupported(settings, feature), unsupported)
  }
  return unsupported
}

/** Run `compute`; a capability-unsupported sub-feature becomes a structured entry instead of a value. */
export function computeOrUnsupported<T>(
  compute: () => T,
  unsupported: UnsupportedFeature[]
): T | null {
  try {
    return compute()
  } catch (error) {
    if (error instanceof CalculationFeatureUnsupportedError) {
      unsupported.push(error.toResponseBody())
      return null
    }
    throw error
  }
}
