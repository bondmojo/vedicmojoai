/**
 * API: /api/health
 * GET — Health check endpoint for Docker/Cloud Run readiness probes
 */

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { ensureDrikEphemerisPath } from '@/engine/compute/astronomy/drikLahiri'
import fs from 'fs/promises'
import path from 'path'

// Next would otherwise run this once at build time and serve that answer forever.
export const dynamic = 'force-dynamic'

export async function GET() {
  const checks: Record<string, 'ok' | 'error'> = {}

  // Check DB connection
  try {
    await prisma.$queryRaw`SELECT 1`
    checks.database = 'ok'
  } catch {
    checks.database = 'error'
  }

  // Check reports directory is writable — not applicable on Vercel, where reports are
  // stored in the database and the filesystem is read-only (see PipelineRun.reportHtml/
  // reportMarkdown in engine/renderer.ts).
  if (process.env.VERCEL) {
    checks.reports_dir = 'ok'
  } else {
    try {
      const reportsDir = process.env.REPORTS_DIR || path.join(process.cwd(), 'data', 'reports')
      await fs.access(reportsDir, fs.constants.W_OK)
      checks.reports_dir = 'ok'
    } catch {
      checks.reports_dir = 'error'
    }
  }

  // Only the checks above decide readiness (503).
  const ready = Object.values(checks).every((v) => v === 'ok')

  // Is the ephemeris reading its data files? Reported as degraded but still 200:
  // the fallback is less precise, not a reason to take the app out of service.
  try {
    checks.ephemeris = ensureDrikEphemerisPath() === 'swiss' ? 'ok' : 'error'
  } catch {
    checks.ephemeris = 'error'
  }

  const healthy = Object.values(checks).every((v) => v === 'ok')

  return NextResponse.json(
    { status: healthy ? 'healthy' : 'degraded', checks },
    { status: ready ? 200 : 503 }
  )
}
