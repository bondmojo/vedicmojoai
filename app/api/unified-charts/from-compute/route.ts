/**
 * POST /api/unified-charts/from-compute — Path A: Compute from birth data.
 *
 * Accepts birth data (date, time, timezone, lat/lng) and an optional
 * calculation profile, runs the deterministic compute engine, computes the
 * Vimshottari dasha tree, and persists the result as a UnifiedChart with
 * source="compute" and the calculation settings that produced it.
 *
 * Since all foundation data is computed deterministically, Wave 1 is
 * skipped when AI analysis is later triggered on this chart.
 */

import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { createUnifiedChartFromBirthData } from '@/lib/unified-chart-create'
import { resolveRequestUser } from '@/lib/auth'
import { PLACE_KINDS } from '@/lib/place-form'
import type { PlaceKind } from '@/lib/places-normalize'
import { resolveCalculationSettings } from '@/engine/compute/profiles'
import { assertCalculationSettingsEnabled } from '@/lib/calculation-availability'
import { calculationErrorResponse } from '@/lib/calculation-errors'

// ─── Input Validation ───────────────────────────────────────────────

/**
 * The settlement kinds, from the same list the picker and the client validator
 * use (`PLACE_KINDS`, derived from `KIND_RANK`), so a new kind cannot be
 * searchable yet rejected here.
 */
const PLACE_KIND_ENUM = [...PLACE_KINDS] as [PlaceKind, ...PlaceKind[]]

/**
 * Display metadata resolved by PlacePicker. Coordinates deliberately do not
 * belong here: they remain the canonical top-level compute inputs.
 */
const BirthPlaceSchema = z
  .object({
    id: z.string().uuid(),
    name: z.string().trim().min(1),
    kind: z.enum(PLACE_KIND_ENUM),
    state: z.string().trim().min(1),
    district: z.string().trim().min(1),
    county: z.string().trim().min(1).nullable(),
    label: z.string().trim().min(1),
  })
  .strict()

const ComputeInputSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  existingChartId: z.string().uuid().optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD format'),
  time: z
    .string()
    .regex(/^\d{2}:\d{2}(:\d{2}(?:\.\d{1,6})?)?$/, 'Time must be HH:MM, HH:MM:SS, or HH:MM:SS.s format'),
  timezone: z
    .number()
    .min(-12)
    .max(14)
    .describe('Timezone offset in hours (e.g., 5.5 for IST)'),
  latitude: z
    .number()
    .min(-90)
    .max(90),
  longitude: z
    .number()
    .min(-180)
    .max(180),
  place: BirthPlaceSchema.optional(),
  sunriseMode: z
    .enum(['precise', 'jhora'])
    .optional()
    .default('precise'),
  calculationProfile: z.enum(['drik_lahiri_v1', 'surya_siddhanta_makaranda_v1']).optional(),
})

// ─── Route Handler ──────────────────────────────────────────────────

export async function POST(request: NextRequest) {
  try {
    const userId = await resolveRequestUser(request)
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized', message: 'Sign in required.' }, { status: 401 })
    }

    const body = await request.json()

    // Validate input
    const parsed = ComputeInputSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      )
    }

    // A calculation system this deployment has not enabled is a 400, as in
    // POST /api/compute (lib/calculation-availability.ts).
    assertCalculationSettingsEnabled(resolveCalculationSettings(parsed.data).settings)

    // Shared Path A implementation — also used by the SavedChart migration.
    const result = await createUnifiedChartFromBirthData({ ...parsed.data, userId })

    if (result.status === 'not_found') {
      return NextResponse.json({ error: 'Chart not found' }, { status: 404 })
    }

    if (result.status === 'system_changed') {
      return NextResponse.json(
        {
          error: `"${result.name}" was saved in another calculation system, and saved charts keep their system. Save this as a new chart instead.`,
          code: 'CALCULATION_SYSTEM_CHANGED',
        },
        { status: 422 }
      )
    }

    if (result.status === 'duplicate') {
      return NextResponse.json(
        {
          id: result.id,
          name: result.name,
          message: `Chart already exists for "${result.name}"`,
          isDuplicate: true,
        },
        { status: 409 }
      )
    }

    if (result.status === 'updated') {
      return NextResponse.json(
        {
          id: result.id,
          name: result.name,
          source: 'compute',
          lagna: result.lagna,
          birthDatetime: result.birthDatetime,
          createdAt: result.createdAt,
          message: 'Chart updated successfully',
        },
        { status: 200 }
      )
    }

    return NextResponse.json(
      {
        id: result.id,
        name: result.name,
        source: 'compute',
        lagna: result.lagna,
        birthDatetime: result.birthDatetime,
        createdAt: result.createdAt,
        message: 'Chart computed and saved successfully',
      },
      { status: 201 }
    )
  } catch (error) {
    const calculationResponse = calculationErrorResponse(error)
    if (calculationResponse) return calculationResponse
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2025'
    ) {
      return NextResponse.json(
        {
          error: 'Chart to update was not found — it may have been deleted. Save it as a new chart instead.',
        },
        { status: 404 }
      )
    }

    console.error('Compute unified chart error:', error)
    return NextResponse.json(
      {
        error: 'Chart computation failed',
        message: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    )
  }
}
