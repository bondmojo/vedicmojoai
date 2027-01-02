/**
 * lib/unified-chart-create.ts — shared UnifiedChart creation from birth data.
 *
 * The single implementation of "Path A": compute the full chart and its
 * Vimshottari dasha tree in the requested calculation system, map to the
 * UnifiedChart shape, dedup on chartHash, persist. Used by:
 *   - POST /api/unified-charts/from-compute (route is a thin wrapper)
 *   - scripts/migrate-saved-to-unified.ts (SavedChart → UnifiedChart promotion)
 */

import { prisma } from '@/lib/db'
import { computeFullChart } from '@/engine/compute'
import { calendarSeedForBirthInput, computeVimshottariForSettings } from '@/engine/compute/vimshottariCalendar'
import {
  mapComputedToUnified,
  serializeDashaTree,
  type BirthPlace,
} from '@/lib/chart-mapper'
import { birthInputToUtcDate, normalizeBirthTime } from '@/engine/compute/time'
import { resolveCalculationSettings, type CalculationProfileId } from '@/engine/compute/profiles'
import { CHART_SETTINGS_SELECT, resolveStoredChartSettings, sameCalculationSystem } from '@/lib/chart-settings'

export interface BirthDataInput {
  name: string
  date: string // YYYY-MM-DD
  time: string // HH:MM, HH:MM:SS, or HH:MM:SS.s
  timezone: number
  latitude: number
  longitude: number
  sunriseMode: 'precise' | 'jhora'
  calculationProfile?: CalculationProfileId
  /** Optional UI-resolved metadata persisted inside birthInput, not used by the engine. */
  place?: BirthPlace
  /** When set, re-saving edited birth data updates this chart in place
   *  instead of creating a new row (see handleSaveChart in app/page.tsx). */
  existingChartId?: string
  /** Owning user (Requirement 5.2) — stamped on create, never trusted from the request body. */
  userId: string
}

export interface CreateUnifiedResult {
  /** `system_changed`: `existingChartId` belongs to another calculation system; nothing was written. */
  status: 'created' | 'updated' | 'duplicate' | 'not_found' | 'system_changed'
  id: string
  name: string
  lagna?: string
  birthDatetime?: Date
  createdAt?: Date
}

/**
 * Computes and persists a UnifiedChart (source="compute") from birth data.
 * Returns status="duplicate" with the EXISTING chart when the same birth
 * data (chartHash) is already stored under a *different* id — the name is
 * not updated in that case. When `input.existingChartId` is set, the birth
 * data is instead written onto that existing row (status="updated"),
 * enabling in-place edits of a previously saved chart. An edit never changes
 * the chart's calculation system: that is always a new chart (requirements 6.6).
 *
 * @throws when the ephemeris computation fails (e.g. Moon position missing).
 */
export async function createUnifiedChartFromBirthData(
  input: BirthDataInput
): Promise<CreateUnifiedResult> {
  const { settings } = resolveCalculationSettings({
    calculationProfile: input.calculationProfile,
    sunriseMode: input.sunriseMode,
  })

  const time = normalizeBirthTime(input.time)

  // Compute the full chart
  const chart = computeFullChart({
    date: input.date,
    time,
    timezone: input.timezone,
    latitude: input.latitude,
    longitude: input.longitude,
    name: input.name,
    sunriseMode: input.sunriseMode,
    calculationProfile: input.calculationProfile,
  })

  // Compute Vimshottari Dasha from Moon longitude
  const moonPlanet = chart.planets.find((p) => p.planet === 'Moon')
  if (!moonPlanet) {
    throw new Error('Moon position could not be computed')
  }

  // Build birth datetime (UTC) without truncating a supplied fractional second.
  const birthDate = birthInputToUtcDate({
    date: input.date,
    time,
    timezone: input.timezone,
  })

  // The year basis comes from the settings, as in POST /api/compute.
  const dashaTree = computeVimshottariForSettings({
    settings,
    moonLongitude: moonPlanet.longitude,
    birthDate,
    calendarSeed: () => calendarSeedForBirthInput(chart.input),
  })
  const serializedDasha = serializeDashaTree(dashaTree)

  // Map to UnifiedChart create input
  const mapped = mapComputedToUnified(chart, serializedDasha, input.name, input.place)
  const createInput = { ...mapped, userId: input.userId }

  // Dedup on chartHash, scoped to this user — the same birth data may
  // legitimately be saved by two different practitioners (e.g. a shared
  // client), so the uniqueness constraint (and this lookup) is per-user,
  // never global.
  const existing = await prisma.unifiedChart.findUnique({
    where: { userId_chartHash: { userId: input.userId, chartHash: createInput.chartHash } },
    select: { id: true, name: true },
  })

  // A different chart already has this exact birth data — refuse to save
  // over it, whether this is a fresh save or an in-place edit.
  if (existing && existing.id !== input.existingChartId) {
    return { status: 'duplicate', id: existing.id, name: existing.name }
  }

  if (input.existingChartId) {
    // 404 (never 403, Decision 5) if the caller doesn't own the chart being edited.
    const owned = await prisma.unifiedChart.findFirst({
      where: { id: input.existingChartId, userId: input.userId },
      select: { id: true, name: true, ...CHART_SETTINGS_SELECT },
    })
    if (!owned) {
      return { status: 'not_found', id: input.existingChartId, name: input.name }
    }
    if (!sameCalculationSystem(resolveStoredChartSettings(owned).settings, settings)) {
      return { status: 'system_changed', id: owned.id, name: owned.name }
    }

    const updated = await prisma.unifiedChart.update({
      where: { id: input.existingChartId },
      data: createInput,
      select: {
        id: true,
        name: true,
        lagna: true,
        birthDatetime: true,
        createdAt: true,
      },
    })

    return {
      status: 'updated',
      id: updated.id,
      name: updated.name,
      lagna: updated.lagna,
      birthDatetime: updated.birthDatetime,
      createdAt: updated.createdAt,
    }
  }

  const saved = await prisma.unifiedChart.create({
    data: createInput,
    select: {
      id: true,
      name: true,
      lagna: true,
      birthDatetime: true,
      createdAt: true,
    },
  })

  return {
    status: 'created',
    id: saved.id,
    name: saved.name,
    lagna: saved.lagna,
    birthDatetime: saved.birthDatetime,
    createdAt: saved.createdAt,
  }
}
