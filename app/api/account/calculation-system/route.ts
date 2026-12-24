/**
 * GET /api/account/calculation-system — the signed-in user's default
 *     calculation system (planetary model + ayanamsa) for new charts, with
 *     its preset and display labels. A user who never chose one gets the app
 *     default (Drik + Lahiri).
 * PUT /api/account/calculation-system — save a new default. Body:
 *     { planetaryModel, ayanamsa } (axis IDs). Only supported combinations
 *     are accepted (requirements 1.8); anything else is a 400 naming the axis.
 *
 * Systems not enabled on this deployment (lib/calculation-availability.ts,
 * e.g. SSS without ENABLE_SSS_CALCULATION) are left out of the options, a
 * stored choice of one reads back as the default with `storedValueInvalid`,
 * and saving one is a 400 naming the planetary-model axis.
 *
 * Saved charts keep their own settings; this only changes what the chart form
 * uses for new computations. Ownership: a user only ever reads or writes their
 * own row (resolveRequestUser).
 */

import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { resolveRequestUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import {
  DEFAULT_CALCULATION_SYSTEM,
  PLANETARY_MODEL_OPTIONS,
  calculationSystemView,
  parseCalculationSystemChoice,
  type CalculationSystemChoice,
} from '@/lib/calculation-system'
import { enabledCalculationSystemOptions, isPlanetaryModelEnabled } from '@/lib/calculation-availability'

const UNAUTHORIZED = { error: 'Unauthorized', message: 'Sign in required.' }

const PutSchema = z.object({
  planetaryModel: z.string(),
  ayanamsa: z.string(),
})

function options() {
  return enabledCalculationSystemOptions()
}

/** A supported choice whose planetary model this deployment offers. */
function parseEnabledChoice(value: unknown): CalculationSystemChoice | null {
  const choice = parseCalculationSystemChoice(value)
  return choice && isPlanetaryModelEnabled(choice.planetaryModel) ? choice : null
}

export async function GET(request: NextRequest) {
  const userId = await resolveRequestUser(request)
  if (!userId) return NextResponse.json(UNAUTHORIZED, { status: 401 })

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { defaultCalculationSystem: true },
  })
  if (!user) return NextResponse.json(UNAUTHORIZED, { status: 401 })

  const stored = user.defaultCalculationSystem
  const parsed = stored === null ? null : parseEnabledChoice(stored)
  // An unreadable stored value (for example a combination that was withdrawn,
  // or a system not enabled on this deployment) falls back to the default, and
  // says so rather than hiding it.
  const choice = parsed ?? DEFAULT_CALCULATION_SYSTEM
  return NextResponse.json({
    ...calculationSystemView(choice),
    isDefault: stored === null,
    ...(stored !== null && parsed === null ? { storedValueInvalid: true } : {}),
    options: options(),
  })
}

export async function PUT(request: NextRequest) {
  const userId = await resolveRequestUser(request)
  if (!userId) return NextResponse.json(UNAUTHORIZED, { status: 401 })

  const body = PutSchema.safeParse(await request.json().catch(() => null))
  if (!body.success) {
    return NextResponse.json(
      { error: 'Invalid input', details: body.error.flatten().fieldErrors },
      { status: 400 },
    )
  }

  const candidate = {
    planetaryModel: body.data.planetaryModel,
    ayanamsa: { id: body.data.ayanamsa, adjustmentArcseconds: 0 },
  }
  const choice: CalculationSystemChoice | null = parseCalculationSystemChoice(candidate)
  if (choice && !isPlanetaryModelEnabled(choice.planetaryModel)) {
    return NextResponse.json(
      {
        error: `Planetary model "${choice.planetaryModel}" is not enabled on this deployment.`,
        code: 'CALCULATION_SETTINGS_UNSUPPORTED',
        axis: 'planetaryModel',
      },
      { status: 400 },
    )
  }
  if (!choice) {
    const knownModel = PLANETARY_MODEL_OPTIONS.some((option) => option.id === body.data.planetaryModel)
    return NextResponse.json(
      {
        error: knownModel
          ? `Ayanamsa "${body.data.ayanamsa}" is not supported with planetary model "${body.data.planetaryModel}" yet.`
          : `Unknown planetary model "${body.data.planetaryModel}".`,
        code: 'CALCULATION_SETTINGS_UNSUPPORTED',
        axis: knownModel ? 'ayanamsa' : 'planetaryModel',
      },
      { status: 400 },
    )
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      defaultCalculationSystem: {
        planetaryModel: choice.planetaryModel,
        ayanamsa: { id: choice.ayanamsa.id, adjustmentArcseconds: choice.ayanamsa.adjustmentArcseconds },
      },
    },
  })

  return NextResponse.json({ ...calculationSystemView(choice), isDefault: false, options: options() })
}
