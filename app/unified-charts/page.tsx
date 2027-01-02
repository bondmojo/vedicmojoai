/**
 * /unified-charts — Unified chart list + dual-path ingestion UI.
 *
 * Two tabs:
 *   "Compute" — birth data form (Path A, `./ComputeForm`)
 *   "Paste"   — ChartInputV1 JSON textarea (Path B)
 *
 * Below the ingestion UI: chart list with rename, delete and "Run AI Analysis".
 *
 * A page module may only export `default` plus Next's reserved names, so no
 * component here is exported for tests — `ComputeForm` lives in its own module.
 */

'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import ComputeForm from './ComputeForm'
import DeleteChartButton from './DeleteChartButton'
import { shortSystemLabel, type ChartSystemLabels } from '@/lib/calculation-system'

// ─── Types ──────────────────────────────────────────────────────────

interface UnifiedChartSummary {
  id: string
  name: string
  source: 'compute' | 'paste'
  lagna: string
  birthDatetime: string
  sunriseMode: string
  calculationSystem?: ChartSystemLabels
  runCount: number
  lastRun: { id: string; status: string; createdAt: string } | null
  createdAt: string
  updatedAt: string
}

type Tab = 'compute' | 'paste'

// ─── Page Component ─────────────────────────────────────────────────

export default function UnifiedChartsPage() {
  const router = useRouter()
  const [charts, setCharts] = useState<UnifiedChartSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<Tab>('compute')
  const [lastDeleted, setLastDeleted] = useState<UnifiedChartSummary | null>(null)
  const listHeadingRef = useRef<HTMLHeadingElement>(null)

  const loadCharts = useCallback(async () => {
    try {
      const res = await fetch('/api/unified-charts')
      if (res.ok) {
        setCharts(await res.json())
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadCharts()
  }, [loadCharts])

  // The deleted card took the focused button with it; keep keyboard and
  // screen-reader users at the list instead of the top of the page.
  useEffect(() => {
    if (lastDeleted) listHeadingRef.current?.focus()
  }, [lastDeleted])

  function handleDeleted(deleted: UnifiedChartSummary) {
    setCharts((current) => current.filter((chart) => chart.id !== deleted.id))
    setLastDeleted(deleted)
  }

  return (
    <main className="min-h-screen p-8">
      <div className="max-w-5xl mx-auto">
        <h1 className="text-3xl font-bold mb-8">Unified Charts</h1>

        {/* ─── Ingestion Tabs ───────────────────────────────────── */}
        <div className="rounded-lg border border-gray-700 bg-gray-800/50 mb-8">
          <div className="flex border-b border-gray-700">
            <button
              onClick={() => setActiveTab('compute')}
              className={`flex-1 px-4 py-3 text-sm font-medium transition-colors ${
                activeTab === 'compute'
                  ? 'text-indigo-400 border-b-2 border-indigo-400 bg-gray-800'
                  : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              Compute from Birth Data
            </button>
            <button
              onClick={() => setActiveTab('paste')}
              className={`flex-1 px-4 py-3 text-sm font-medium transition-colors ${
                activeTab === 'paste'
                  ? 'text-indigo-400 border-b-2 border-indigo-400 bg-gray-800'
                  : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              Paste ChartInputV1 JSON
            </button>
          </div>

          <div className="p-6">
            {activeTab === 'compute' ? (
              <ComputeForm onSuccess={loadCharts} />
            ) : (
              <PasteForm onSuccess={loadCharts} />
            )}
          </div>
        </div>

        {/* ─── Chart List ──────────────────────────────────────── */}
        <h2 ref={listHeadingRef} tabIndex={-1} className="text-xl font-semibold mb-4 outline-none">
          Saved Charts
        </h2>
        <p role="status" className={lastDeleted ? 'mb-4 text-sm text-gray-400' : 'sr-only'}>
          {lastDeleted && <>Deleted &ldquo;{lastDeleted.name}&rdquo;.</>}
        </p>

        {loading ? (
          <p className="text-gray-500">Loading...</p>
        ) : charts.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            <p>No charts yet. Use the form above to create one.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {charts.map((chart) => (
              <ChartCard
                key={chart.id}
                chart={chart}
                onAnalyze={() => router.push(`/unified-charts/${chart.id}/analyze`)}
                onView={() => router.push(`/unified-charts/${chart.id}`)}
                onChanged={loadCharts}
                onDeleted={() => handleDeleted(chart)}
              />
            ))}
          </div>
        )}
      </div>
    </main>
  )
}

// ─── Paste Form (Path B) ────────────────────────────────────────────

function PasteForm({ onSuccess }: { onSuccess: () => void }) {
  const [json, setJson] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSuccess(null)

    // Validate JSON locally first
    let parsed: unknown
    try {
      parsed = JSON.parse(json)
    } catch {
      setError('Invalid JSON — check for syntax errors')
      return
    }

    setSubmitting(true)

    try {
      const res = await fetch('/api/unified-charts/from-paste', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      })

      const data = await res.json()

      if (res.status === 201) {
        setSuccess(`Chart "${data.name}" saved (${data.lagna} Lagna)`)
        setJson('')
        onSuccess()
      } else if (res.status === 409) {
        setError(`Duplicate: ${data.message}`)
      } else {
        const details = data.fieldErrors
          ? Object.entries(data.fieldErrors).map(([k, v]) => `${k}: ${v}`).join(', ')
          : ''
        setError(`${data.error}${details ? ` — ${details}` : ''}`)
      }
    } catch {
      setError('Network error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-sm text-gray-400 mb-1">
          ChartInputV1 JSON
        </label>
        <textarea
          value={json}
          onChange={(e) => setJson(e.target.value)}
          rows={10}
          required
          className="w-full rounded-lg bg-gray-900 border border-gray-700 px-3 py-2 text-sm text-gray-200 font-mono focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none resize-y"
          placeholder='{"meta": {"client_name": "...", "birth_datetime": "...", ...}, "natal_nakshatras": [...], ...}'
        />
        <p className="text-xs text-gray-500 mt-1">
          Paste the complete ChartInputV1 JSON. Full Wave 1–4 pipeline will run on analysis.
        </p>
      </div>

      {error && (
        <div className="rounded-lg bg-red-900/30 border border-red-700 p-3 text-red-400 text-sm">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-lg bg-green-900/30 border border-green-700 p-3 text-green-400 text-sm">
          {success}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        {submitting ? 'Validating...' : 'Save Chart (Paste)'}
      </button>
    </form>
  )
}

// ─── Chart Card ─────────────────────────────────────────────────────

function ChartCard({
  chart,
  onAnalyze,
  onView,
  onChanged,
  onDeleted,
}: {
  chart: UnifiedChartSummary
  onAnalyze: () => void
  onView: () => void
  onChanged: () => void
  onDeleted: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [nameDraft, setNameDraft] = useState(chart.name)
  const [saving, setSaving] = useState(false)

  const saveRename = async () => {
    const trimmed = nameDraft.trim()
    if (!trimmed || trimmed === chart.name) {
      setEditing(false)
      setNameDraft(chart.name)
      return
    }
    setSaving(true)
    try {
      const res = await fetch(`/api/unified-charts/${chart.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmed }),
      })
      if (res.ok) {
        setEditing(false)
        onChanged()
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rounded-lg border border-gray-700 bg-gray-800/50 p-4 hover:border-gray-600 transition-all">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex-1 min-w-0">
          {editing ? (
            <div className="flex items-center gap-2">
              <input
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') saveRename()
                  if (e.key === 'Escape') { setEditing(false); setNameDraft(chart.name) }
                }}
                autoFocus
                className="rounded bg-gray-900 border border-indigo-500 px-2 py-1 text-lg font-medium text-ink focus:outline-none"
              />
              <button
                onClick={saveRename}
                disabled={saving}
                className="rounded px-2 py-1 text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
              <button
                onClick={() => { setEditing(false); setNameDraft(chart.name) }}
                className="rounded px-2 py-1 text-xs font-medium text-gray-400 hover:text-ink"
              >
                Cancel
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={onView}
                className="text-lg font-medium hover:text-indigo-400 transition-colors text-left"
              >
                {chart.name}
              </button>
              <button
                onClick={() => { setNameDraft(chart.name); setEditing(true) }}
                title="Rename chart"
                className="text-xs text-gray-500 hover:text-indigo-400 transition-colors"
              >
                ✎ Rename
              </button>
            </div>
          )}
          <div className="flex items-center gap-4 mt-1 text-sm text-gray-400">
            <span className="flex items-center gap-1">
              <SourceBadge source={chart.source} />
            </span>
            <span>Lagna: {chart.lagna}</span>
            {chart.calculationSystem && <span>{shortSystemLabel(chart.calculationSystem)}</span>}
            <span>{chart.runCount} run{chart.runCount !== 1 ? 's' : ''}</span>
            {chart.lastRun && (
              <span className="flex items-center gap-1">
                <StatusBadge status={chart.lastRun.status} />
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 self-end sm:ml-4 sm:self-auto">
          <DeleteChartButton
            chartId={chart.id}
            chartName={chart.name}
            systemLabel={chart.calculationSystem ? shortSystemLabel(chart.calculationSystem) : undefined}
            onDeleted={onDeleted}
            className="rounded px-3 py-2 text-sm font-medium text-gray-400 hover:text-unfavorable transition-colors"
          />
          <button
            onClick={onAnalyze}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 transition-colors whitespace-nowrap"
          >
            Run AI Analysis
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Badges ─────────────────────────────────────────────────────────

function SourceBadge({ source }: { source: string }) {
  const styles = source === 'compute'
    ? 'bg-cyan-900/50 text-cyan-400'
    : 'bg-purple-900/50 text-purple-400'

  return (
    <span className={`px-2 py-0.5 rounded text-xs font-medium ${styles}`}>
      {source}
    </span>
  )
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    done: 'bg-green-900/50 text-green-400',
    running: 'bg-blue-900/50 text-blue-400',
    queued: 'bg-gray-700/50 text-gray-400',
    failed: 'bg-red-900/50 text-red-400',
    halted_for_review: 'bg-amber-900/50 text-amber-400',
  }

  return (
    <span className={`px-2 py-0.5 rounded text-xs font-medium ${colors[status] ?? colors.queued}`}>
      {status}
    </span>
  )
}
