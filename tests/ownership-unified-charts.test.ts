/**
 * tests/ownership-unified-charts.test.ts
 * Ownership-enforcement regression tests for GET/PATCH/DELETE
 * /api/unified-charts/[id] (Requirement 5) — cross-account access must
 * return 404, never 403 (Decision 5); the owner must still succeed.
 *
 * Also covers what DELETE removes along with the chart.
 *
 * Mocks: @/lib/auth (resolveRequestUser), @/lib/db, fs/promises (unlink).
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/auth', () => ({
  resolveRequestUser: vi.fn(),
}))

vi.mock('@/lib/db', () => ({
  prisma: {
    unifiedChart: {
      findUnique: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    durationMessage: { deleteMany: vi.fn() },
    durationAnalysis: { deleteMany: vi.fn() },
    waveOutput: { deleteMany: vi.fn() },
    runMessage: { deleteMany: vi.fn() },
    pipelineRun: { deleteMany: vi.fn(), findMany: vi.fn(), findFirst: vi.fn() },
    compatibilityMatch: { deleteMany: vi.fn() },
    $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
  },
}))

vi.mock('fs/promises', () => ({ default: { unlink: vi.fn() } }))

import path from 'path'
import fs from 'fs/promises'
import { GET, PATCH, DELETE } from '../app/api/unified-charts/[id]/route'
import { resolveRequestUser } from '@/lib/auth'
import { prisma } from '@/lib/db'

const OWNER_ID = 'owner-user-1'
const OTHER_USER_ID = 'other-user-2'
const CHART = {
  id: 'chart-1',
  userId: OWNER_ID,
  name: 'Test Chart',
  pipelineRuns: [],
}

function makeGetRequest(): NextRequest {
  return new NextRequest('http://localhost:3000/api/unified-charts/chart-1')
}

function makePatchRequest(body: Record<string, unknown>): NextRequest {
  return new NextRequest('http://localhost:3000/api/unified-charts/chart-1', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  ;(prisma.unifiedChart.findUnique as any).mockResolvedValue(CHART)
  ;(prisma.pipelineRun.findMany as any).mockResolvedValue([])
  ;(prisma.pipelineRun.findFirst as any).mockResolvedValue(null)
})

describe('GET /api/unified-charts/[id] — ownership', () => {
  it('returns 401 when the caller has no identity at all', async () => {
    ;(resolveRequestUser as any).mockResolvedValue(null)
    const res = await GET(makeGetRequest(), { params: { id: 'chart-1' } })
    expect(res.status).toBe(401)
  })

  it('returns 404 (never 403) when a DIFFERENT user requests the chart', async () => {
    ;(resolveRequestUser as any).mockResolvedValue(OTHER_USER_ID)
    const res = await GET(makeGetRequest(), { params: { id: 'chart-1' } })
    expect(res.status).toBe(404)
  })

  it('returns 200 when the OWNER requests the chart', async () => {
    ;(resolveRequestUser as any).mockResolvedValue(OWNER_ID)
    const res = await GET(makeGetRequest(), { params: { id: 'chart-1' } })
    expect(res.status).toBe(200)
  })
})

describe('PATCH /api/unified-charts/[id] — ownership', () => {
  it('returns 404 when a different user tries to rename the chart', async () => {
    ;(resolveRequestUser as any).mockResolvedValue(OTHER_USER_ID)
    const res = await PATCH(makePatchRequest({ name: 'Hijacked Name' }), { params: { id: 'chart-1' } })
    expect(res.status).toBe(404)
    expect(prisma.unifiedChart.update).not.toHaveBeenCalled()
  })

  it('allows the owner to rename the chart', async () => {
    ;(resolveRequestUser as any).mockResolvedValue(OWNER_ID)
    ;(prisma.unifiedChart.update as any).mockResolvedValue({ id: 'chart-1', name: 'New Name', updatedAt: new Date() })

    const res = await PATCH(makePatchRequest({ name: 'New Name' }), { params: { id: 'chart-1' } })
    expect(res.status).toBe(200)
    expect(prisma.unifiedChart.update).toHaveBeenCalled()
  })
})

describe('DELETE /api/unified-charts/[id] — ownership', () => {
  it('returns 404 when a different user tries to delete the chart', async () => {
    ;(resolveRequestUser as any).mockResolvedValue(OTHER_USER_ID)
    const res = await DELETE(makeGetRequest(), { params: { id: 'chart-1' } })
    expect(res.status).toBe(404)
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })

  it('allows the owner to delete the chart', async () => {
    ;(resolveRequestUser as any).mockResolvedValue(OWNER_ID)
    const res = await DELETE(makeGetRequest(), { params: { id: 'chart-1' } })
    expect(res.status).toBe(200)
    expect(prisma.$transaction).toHaveBeenCalled()
  })
})

// ─── CompatibilityMatch delete-cascade (task 7.6, NOT optional) ───────────
//
// The route only *mocks* compatibilityMatch.deleteMany above — these tests
// assert the cascade actually fires, on the correct FK, in the correct
// position relative to the chart delete.

describe('DELETE /api/unified-charts/[id] — CompatibilityMatch cascade', () => {
  it('deleting a chart that participates in a CompatibilityMatch succeeds (not 500)', async () => {
    ;(resolveRequestUser as any).mockResolvedValue(OWNER_ID)
    const res = await DELETE(makeGetRequest(), { params: { id: 'chart-1' } })
    expect(res.status).toBe(200)
  })

  it('calls compatibilityMatch.deleteMany with an OR covering both the bride-side and groom-side FK', async () => {
    ;(resolveRequestUser as any).mockResolvedValue(OWNER_ID)
    await DELETE(makeGetRequest(), { params: { id: 'chart-1' } })

    expect(prisma.compatibilityMatch.deleteMany).toHaveBeenCalledTimes(1)
    const call = (prisma.compatibilityMatch.deleteMany as any).mock.calls[0][0]
    expect(call.where.OR).toContainEqual({ brideChartId: 'chart-1' })
    expect(call.where.OR).toContainEqual({ groomChartId: 'chart-1' })
  })

  it('fires compatibilityMatch.deleteMany as one of the 7 ops passed to $transaction, before unifiedChart.delete in FK order', async () => {
    ;(resolveRequestUser as any).mockResolvedValue(OWNER_ID)
    await DELETE(makeGetRequest(), { params: { id: 'chart-1' } })

    // The op array is built by calling each mocked prisma method as an
    // array-literal element — so every element (durationMessage,
    // durationAnalysis, waveOutput, runMessage, pipelineRun,
    // compatibilityMatch, unifiedChart) is itself a call that already happened by the time $transaction runs.
    expect(prisma.$transaction).toHaveBeenCalledTimes(1)
    const ops = (prisma.$transaction as any).mock.calls[0][0]
    expect(ops).toHaveLength(7)

    const deleteManyOrder = (prisma.compatibilityMatch.deleteMany as any).mock.invocationCallOrder[0]
    const chartDeleteOrder = (prisma.unifiedChart.delete as any).mock.invocationCallOrder[0]
    expect(deleteManyOrder).toBeLessThan(chartDeleteOrder)
  })
})

// ─── Pipeline-run children and report files ───────────────────────────────
//
// wave_output.runId and run_message.runId are ON DELETE RESTRICT: without
// these two steps, deleting any chart that ever had an AI analysis is a 500.

describe('DELETE /api/unified-charts/[id] — pipeline run dependents', () => {
  beforeEach(() => {
    ;(resolveRequestUser as any).mockResolvedValue(OWNER_ID)
  })

  it.each(['waveOutput', 'runMessage'] as const)(
    "deletes the chart's %s rows before its pipeline runs",
    async (model) => {
      await DELETE(makeGetRequest(), { params: { id: 'chart-1' } })

      const deleteMany = prisma[model].deleteMany as any
      expect(deleteMany).toHaveBeenCalledWith({ where: { run: { unifiedChartId: 'chart-1' } } })
      expect(deleteMany.mock.invocationCallOrder[0]).toBeLessThan(
        (prisma.pipelineRun.deleteMany as any).mock.invocationCallOrder[0]
      )
    }
  )

  it('removes the report files of the deleted runs once the rows are gone', async () => {
    vi.stubEnv('REPORTS_DIR', '/reports')
    ;(prisma.pipelineRun.findMany as any).mockResolvedValue([
      { reportPath: 'data/reports/asha_2026-01-01_health.html' },
      { reportPath: 'data/reports/asha_2026-01-01_health.html' },
    ])
    await DELETE(makeGetRequest(), { params: { id: 'chart-1' } })
    vi.unstubAllEnvs()

    expect((fs.unlink as any).mock.calls).toEqual([[path.join('/reports', 'asha_2026-01-01_health.html')]])
    expect((prisma.$transaction as any).mock.invocationCallOrder[0]).toBeLessThan(
      (fs.unlink as any).mock.invocationCallOrder[0]
    )
  })

  it("keeps a report file that another chart's run still references", async () => {
    ;(prisma.pipelineRun.findMany as any).mockResolvedValue([{ reportPath: 'data/reports/shared.html' }])
    ;(prisma.pipelineRun.findFirst as any).mockResolvedValue({ id: 'other-run' })
    const res = await DELETE(makeGetRequest(), { params: { id: 'chart-1' } })
    expect(res.status).toBe(200)
    expect(fs.unlink).not.toHaveBeenCalled()
  })

  it('still succeeds when a report file is already missing', async () => {
    ;(prisma.pipelineRun.findMany as any).mockResolvedValue([{ reportPath: 'data/reports/gone.html' }])
    ;(fs.unlink as any).mockRejectedValue(Object.assign(new Error('missing'), { code: 'ENOENT' }))
    const res = await DELETE(makeGetRequest(), { params: { id: 'chart-1' } })
    expect(res.status).toBe(200)
  })

  it('returns 500 and touches no report file when the transaction fails', async () => {
    ;(prisma.pipelineRun.findMany as any).mockResolvedValue([{ reportPath: 'data/reports/a.html' }])
    ;(prisma.$transaction as any).mockRejectedValueOnce(new Error('FK violation'))
    const res = await DELETE(makeGetRequest(), { params: { id: 'chart-1' } })
    expect(res.status).toBe(500)
    expect(fs.unlink).not.toHaveBeenCalled()
  })
})
