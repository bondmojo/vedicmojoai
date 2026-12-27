/**
 * /account — account settings: log out, the default calculation system for
 * new charts (planetary model + ayanamsa), and MCP token management
 * (Requirement 7). Shows the active token's label/createdAt/lastUsedAt
 * (Decision 8) without ever re-displaying the raw value — a freshly
 * generated token is shown exactly once (reveal-once UX).
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

interface TokenMeta {
  label: string | null
  createdAt: string
  lastUsedAt: string | null
}

/** GET/PUT /api/account/calculation-system response. */
interface CalculationSystemResponse {
  choice: { planetaryModel: string; ayanamsa: { id: string; adjustmentArcseconds: number } }
  labels: { system: string; ayanamsa: string; vimshottariYearBasis: string }
  isDefault: boolean
  canSaveCharts: boolean
  storedValueInvalid?: boolean
  options: {
    planetaryModels: { id: string; label: string; supportedAyanamsas: string[] }[]
    ayanamsas: { id: string; label: string }[]
    combinations: { planetaryModel: string; ayanamsa: string; canSaveCharts: boolean }[]
  }
}

export default function AccountPage() {
  const router = useRouter()
  const [tokenMeta, setTokenMeta] = useState<TokenMeta | null>(null)
  const [loadingMeta, setLoadingMeta] = useState(true)
  const [revealedToken, setRevealedToken] = useState<string | null>(null)
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Default calculation system for new charts.
  const [system, setSystem] = useState<CalculationSystemResponse | null>(null)
  const [modelDraft, setModelDraft] = useState('')
  const [ayanamsaDraft, setAyanamsaDraft] = useState('')
  const [systemBusy, setSystemBusy] = useState(false)
  const [systemMessage, setSystemMessage] = useState<string | null>(null)
  const [systemError, setSystemError] = useState<string | null>(null)

  const applySystem = useCallback((data: CalculationSystemResponse) => {
    setSystem(data)
    setModelDraft(data.choice.planetaryModel)
    setAyanamsaDraft(data.choice.ayanamsa.id)
  }, [])

  useEffect(() => {
    fetch('/api/account/calculation-system')
      .then(async (res) => {
        if (!res.ok) throw new Error('Could not load your calculation system.')
        applySystem(await res.json())
      })
      .catch((err) => setSystemError(err instanceof Error ? err.message : 'Could not load your calculation system.'))
  }, [applySystem])

  const supportedAyanamsas =
    system?.options.planetaryModels.find((model) => model.id === modelDraft)?.supportedAyanamsas ?? []

  const handleModelChange = (planetaryModel: string) => {
    setModelDraft(planetaryModel)
    setSystemMessage(null)
    const supported = system?.options.planetaryModels.find((model) => model.id === planetaryModel)?.supportedAyanamsas ?? []
    if (!supported.includes(ayanamsaDraft) && supported.length > 0) setAyanamsaDraft(supported[0])
  }

  const draftViewOnly =
    system?.options.combinations.find(
      (combination) => combination.planetaryModel === modelDraft && combination.ayanamsa === ayanamsaDraft,
    )?.canSaveCharts === false

  // An unreadable stored choice must be replaceable even with the default selected.
  const systemChanged =
    system !== null &&
    (system.storedValueInvalid === true ||
      modelDraft !== system.choice.planetaryModel || ayanamsaDraft !== system.choice.ayanamsa.id)

  const handleSaveSystem = async () => {
    setSystemBusy(true)
    setSystemError(null)
    setSystemMessage(null)
    try {
      const res = await fetch('/api/account/calculation-system', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planetaryModel: modelDraft, ayanamsa: ayanamsaDraft }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setSystemError(data.error || 'Failed to save the calculation system.')
        return
      }
      applySystem(data)
      setSystemMessage('Saved. New charts on the Chart Computation page will use this system.')
    } finally {
      setSystemBusy(false)
    }
  }

  const loadMeta = useCallback(async () => {
    setLoadingMeta(true)
    try {
      const res = await fetch('/api/account/mcp-token')
      if (res.ok) {
        const data = await res.json()
        setTokenMeta(data.token)
      }
    } finally {
      setLoadingMeta(false)
    }
  }, [])

  useEffect(() => {
    loadMeta()
  }, [loadMeta])

  const handleGenerate = async () => {
    setBusy(true)
    setError(null)
    setRevealedToken(null)
    try {
      const res = await fetch('/api/account/mcp-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: label || undefined }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.message || 'Failed to generate token.')
        return
      }
      setRevealedToken(data.token)
      await loadMeta()
    } finally {
      setBusy(false)
    }
  }

  const handleRevoke = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/account/mcp-token/revoke', { method: 'POST' })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.message || 'Failed to revoke token.')
        return
      }
      setRevealedToken(null)
      await loadMeta()
    } finally {
      setBusy(false)
    }
  }

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.push('/login')
    router.refresh()
  }

  return (
    <main className="min-h-screen p-8">
      <div className="max-w-2xl mx-auto space-y-8">
        <h1 className="text-3xl font-bold">Account</h1>

        <section className="rounded-lg border border-gray-700 bg-gray-800/50 p-6">
          <button
            onClick={handleLogout}
            className="rounded-lg bg-gray-700 px-4 py-2 text-sm font-semibold text-gray-100 hover:bg-gray-600 transition-colors"
          >
            Log out
          </button>
        </section>

        <section className="rounded-lg border border-gray-700 bg-gray-800/50 p-6 space-y-4" aria-labelledby="calc-system-heading">
          <div>
            <h2 id="calc-system-heading" className="text-lg font-semibold">Calculation system</h2>
            <p className="text-sm text-gray-400 mt-1">
              The planetary model and ayanamsa that new charts use. Charts you have already
              saved keep the system they were computed with.
            </p>
          </div>

          {systemError && (
            <div role="alert" className="rounded-lg border border-red-800 bg-red-900/30 px-3 py-2 text-sm text-red-300">
              {systemError}
            </div>
          )}
          {system?.storedValueInvalid && (
            <div className="rounded-lg border border-amber-700 bg-amber-900/20 px-3 py-2 text-sm text-amber-200">
              Your saved choice is no longer supported, so the default is shown. Save a new choice.
            </div>
          )}

          {system === null ? (
            !systemError && <p className="text-sm text-gray-400">Loading…</p>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="text-gray-300">Planetary model</span>
                  <select
                    value={modelDraft}
                    onChange={(e) => handleModelChange(e.target.value)}
                    disabled={systemBusy}
                    className="mt-1 block w-full rounded-lg bg-gray-900 border border-gray-700 px-3 py-2 text-sm text-gray-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                  >
                    {system.options.planetaryModels.map((model) => (
                      <option key={model.id} value={model.id}>{model.label}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="text-gray-300">Ayanamsa</span>
                  <select
                    value={ayanamsaDraft}
                    onChange={(e) => { setAyanamsaDraft(e.target.value); setSystemMessage(null) }}
                    disabled={systemBusy}
                    className="mt-1 block w-full rounded-lg bg-gray-900 border border-gray-700 px-3 py-2 text-sm text-gray-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                  >
                    {system.options.ayanamsas.map((ayanamsa) => {
                      const supported = supportedAyanamsas.includes(ayanamsa.id)
                      return (
                        <option key={ayanamsa.id} value={ayanamsa.id} disabled={!supported}>
                          {supported ? ayanamsa.label : `${ayanamsa.label} (not yet available with this model)`}
                        </option>
                      )
                    })}
                  </select>
                </label>
              </div>

              <p className="text-xs text-gray-400">
                Current: <span className="text-gray-200">{system.labels.system}</span> ·{' '}
                <span className="text-gray-200">{system.labels.ayanamsa}</span> ayanamsa ·
                Vimshottari years: {system.labels.vimshottariYearBasis}
                {system.isDefault && ' (app default)'}
              </p>
              {draftViewOnly && (
                <p className="text-xs text-amber-300">
                  Charts in this system can be computed and viewed. Saving them, and AI Analysis
                  on them, are not available yet.
                </p>
              )}

              <div className="flex items-center gap-3">
                <button
                  onClick={handleSaveSystem}
                  disabled={systemBusy || !systemChanged}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors"
                >
                  {systemBusy ? 'Saving…' : 'Save'}
                </button>
                {systemMessage && <p role="status" className="text-sm text-emerald-400">{systemMessage}</p>}
              </div>
            </>
          )}
        </section>

        <section className="rounded-lg border border-gray-700 bg-gray-800/50 p-6 space-y-4">
          <div>
            <h2 className="text-lg font-semibold">MCP Token</h2>
            <p className="text-sm text-gray-400 mt-1">
              Lets Claude Desktop authenticate to this app as you (see mcp/README.md).
              Only one active token at a time — generating a new one revokes the old one.
            </p>
          </div>

          {error && (
            <div className="rounded-lg border border-red-800 bg-red-900/30 px-3 py-2 text-sm text-red-300">
              {error}
            </div>
          )}

          {revealedToken && (
            <div className="rounded-lg border border-amber-700 bg-amber-900/20 px-3 py-3 text-sm space-y-2">
              <p className="text-amber-200 font-medium">
                Copy this now — it won&apos;t be shown again.
              </p>
              <code className="block break-all rounded bg-gray-900 px-3 py-2 text-xs text-gray-200">
                {revealedToken}
              </code>
            </div>
          )}

          {loadingMeta ? (
            <p className="text-sm text-gray-400">Loading…</p>
          ) : tokenMeta ? (
            <div className="text-sm text-gray-300 space-y-1">
              <p><span className="text-gray-500">Label:</span> {tokenMeta.label || '(none)'}</p>
              <p><span className="text-gray-500">Created:</span> {new Date(tokenMeta.createdAt).toLocaleString()}</p>
              <p>
                <span className="text-gray-500">Last used:</span>{' '}
                {tokenMeta.lastUsedAt ? new Date(tokenMeta.lastUsedAt).toLocaleString() : 'Never'}
              </p>
            </div>
          ) : (
            <p className="text-sm text-gray-400">No active token.</p>
          )}

          <div className="flex flex-col sm:flex-row gap-2 pt-2">
            <input
              type="text"
              placeholder="Label (optional, e.g. laptop)"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="flex-1 rounded-lg bg-gray-900 border border-gray-700 px-3 py-2 text-sm text-gray-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none"
            />
            <button
              onClick={handleGenerate}
              disabled={busy}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {tokenMeta ? 'Generate new token' : 'Generate token'}
            </button>
            {tokenMeta && (
              <button
                onClick={handleRevoke}
                disabled={busy}
                className="rounded-lg border border-red-800 px-4 py-2 text-sm font-semibold text-red-300 hover:bg-red-900/30 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                Revoke
              </button>
            )}
          </div>
        </section>
      </div>
    </main>
  )
}
