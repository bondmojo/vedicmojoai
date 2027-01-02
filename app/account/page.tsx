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
import PageHeader from '@/app/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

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
  storedValueInvalid?: boolean
  options: {
    planetaryModels: { id: string; label: string; supportedAyanamsas: string[] }[]
    ayanamsas: { id: string; label: string }[]
    combinations: { planetaryModel: string; ayanamsa: string; unavailableFeatures: string[] }[]
  }
}

// ─── Page ───────────────────────────────────────────────────────────

export default function AccountPage() {
  const router = useRouter()

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.push('/login')
    router.refresh()
  }

  return (
    <main className="min-h-screen p-4 sm:p-8">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-start justify-between gap-4">
          <PageHeader title="Account" subtitle="How your new charts are calculated, and access for Claude Desktop." />
          <Button variant="outline" onClick={handleLogout}>Log out</Button>
        </div>
        <div className="space-y-6">
          <CalculationSystemCard />
          <McpTokenCard />
        </div>
      </div>
    </main>
  )
}

// ─── Calculation system ─────────────────────────────────────────────

/** Long system names wrap to a second line instead of being cut off. */
const WRAPPING_TRIGGER = 'h-auto min-h-10 whitespace-normal text-left [&>span]:line-clamp-2'

function CalculationSystemCard() {
  const [system, setSystem] = useState<CalculationSystemResponse | null>(null)
  const [modelDraft, setModelDraft] = useState('')
  const [ayanamsaDraft, setAyanamsaDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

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
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load your calculation system.'))
  }, [applySystem])

  const supportedBy = (planetaryModel: string) =>
    system?.options.planetaryModels.find((model) => model.id === planetaryModel)?.supportedAyanamsas ?? []

  const handleModelChange = (planetaryModel: string) => {
    setModelDraft(planetaryModel)
    setSaved(false)
    const supported = supportedBy(planetaryModel)
    if (!supported.includes(ayanamsaDraft) && supported.length > 0) setAyanamsaDraft(supported[0])
  }

  const draftEdited =
    system !== null &&
    (modelDraft !== system.choice.planetaryModel || ayanamsaDraft !== system.choice.ayanamsa.id)
  // An unreadable stored choice must be replaceable even with the default selected.
  const canSave = draftEdited || system?.storedValueInvalid === true

  const unavailableFeatures =
    system?.options.combinations.find(
      (combination) => combination.planetaryModel === modelDraft && combination.ayanamsa === ayanamsaDraft,
    )?.unavailableFeatures ?? []

  const handleSave = async () => {
    setBusy(true)
    setError(null)
    setSaved(false)
    try {
      const res = await fetch('/api/account/calculation-system', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planetaryModel: modelDraft, ayanamsa: ayanamsaDraft }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'Failed to save the calculation system.')
        return
      }
      applySystem(data)
      setSaved(true)
    } catch {
      setError('Network error. Your choice was not saved.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card role="region" aria-labelledby="calc-system-heading">
      <CardHeader>
        <h2 id="calc-system-heading" className="font-semibold leading-none tracking-tight">Calculation system</h2>
        <CardDescription>
          Used for every new chart. Charts you have already saved keep the system they were computed with.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {error && <Notice tone="error">{error}</Notice>}
        {system?.storedValueInvalid && (
          <Notice tone="warning">
            Your saved choice is no longer supported, so the default is shown. Save a new choice.
          </Notice>
        )}

        {system === null ? (
          !error && <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <>
            <dl className="grid gap-x-6 gap-y-3 rounded-lg bg-muted px-4 py-3 text-sm sm:grid-cols-3">
              <Fact term={system.isDefault ? 'In use now (app default)' : 'In use now'}>{system.labels.system}</Fact>
              <Fact term="Ayanamsa">{system.labels.ayanamsa}</Fact>
              <Fact term="Vimshottari years">{system.labels.vimshottariYearBasis}</Fact>
            </dl>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="account-model" className="mb-1 block text-sm font-medium">Planetary model</label>
                <Select value={modelDraft} onValueChange={handleModelChange} disabled={busy}>
                  <SelectTrigger id="account-model" className={WRAPPING_TRIGGER}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {system.options.planetaryModels.map((model) => (
                      <SelectItem key={model.id} value={model.id}>{model.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label htmlFor="account-ayanamsa" className="mb-1 block text-sm font-medium">Ayanamsa</label>
                <Select
                  value={ayanamsaDraft}
                  onValueChange={(ayanamsa) => { setAyanamsaDraft(ayanamsa); setSaved(false) }}
                  disabled={busy}
                >
                  <SelectTrigger id="account-ayanamsa" className={WRAPPING_TRIGGER}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {system.options.ayanamsas.map((ayanamsa) => {
                      const supported = supportedBy(modelDraft).includes(ayanamsa.id)
                      return (
                        <SelectItem key={ayanamsa.id} value={ayanamsa.id} disabled={!supported}>
                          {supported ? ayanamsa.label : `${ayanamsa.label} (not available with this model)`}
                        </SelectItem>
                      )
                    })}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {unavailableFeatures.length > 0 && (
              <Notice tone="warning">
                You can compute and save charts in this system. Not available with it yet:{' '}
                {unavailableFeatures.join(', ')}.
              </Notice>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={handleSave} disabled={busy || !canSave}>{busy ? 'Saving…' : 'Save'}</Button>
              <p role="status" className="text-sm text-muted-foreground">
                {saved
                  ? 'Saved. New charts will use this system.'
                  : draftEdited && !busy
                    ? 'Not saved yet.'
                    : ''}
              </p>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}

// ─── MCP token ──────────────────────────────────────────────────────

function McpTokenCard() {
  const [tokenMeta, setTokenMeta] = useState<TokenMeta | null>(null)
  const [loading, setLoading] = useState(true)
  const [revealedToken, setRevealedToken] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadMeta = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/account/mcp-token')
      if (res.ok) {
        const data = await res.json()
        setTokenMeta(data.token)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadMeta()
  }, [loadMeta])

  const handleGenerate = async () => {
    setBusy(true)
    setError(null)
    setRevealedToken(null)
    setCopied(false)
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

  const handleCopy = async (token: string) => {
    try {
      await navigator.clipboard.writeText(token)
      setCopied(true)
    } catch {
      setError('Could not copy. Select the token and copy it yourself.')
    }
  }

  return (
    <Card role="region" aria-labelledby="mcp-token-heading">
      <CardHeader>
        <h2 id="mcp-token-heading" className="font-semibold leading-none tracking-tight">MCP token</h2>
        <CardDescription>
          Lets Claude Desktop use this app as you. Only one token works at a time: generating a new one
          revokes the old one.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {error && <Notice tone="error">{error}</Notice>}

        {revealedToken && (
          <Notice tone="warning">
            <p className="font-medium">Copy this now. It won&apos;t be shown again.</p>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
              <code className="min-w-0 flex-1 break-all rounded-md border border-border bg-card px-3 py-2 text-xs text-foreground">
                {revealedToken}
              </code>
              <Button variant="outline" className="text-foreground" onClick={() => handleCopy(revealedToken)}>
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
          </Notice>
        )}

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : tokenMeta ? (
          <dl className="grid gap-x-6 gap-y-3 rounded-lg bg-muted px-4 py-3 text-sm sm:grid-cols-3">
            <Fact term="Active token">{tokenMeta.label || 'No label'}</Fact>
            <Fact term="Created">{new Date(tokenMeta.createdAt).toLocaleString()}</Fact>
            <Fact term="Last used">
              {tokenMeta.lastUsedAt ? new Date(tokenMeta.lastUsedAt).toLocaleString() : 'Never'}
            </Fact>
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">No active token.</p>
        )}

        <div>
          <label htmlFor="mcp-token-label" className="mb-1 block text-sm font-medium">
            Label for a new token (optional)
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="mcp-token-label"
              type="text"
              placeholder="e.g. laptop"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="sm:flex-1"
            />
            <Button onClick={handleGenerate} disabled={busy}>
              {tokenMeta ? 'Generate new token' : 'Generate token'}
            </Button>
            {tokenMeta && (
              <Button
                variant="outline"
                onClick={handleRevoke}
                disabled={busy}
                className="text-red-700 hover:text-red-700 dark:text-red-400 dark:hover:text-red-400"
              >
                Revoke
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

// ─── Shared pieces ──────────────────────────────────────────────────

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{term}</dt>
      <dd className="mt-0.5 break-words font-medium">{children}</dd>
    </div>
  )
}

const NOTICE_TONES = {
  error: 'border-unfavorable/40 bg-unfavorable-muted text-unfavorable',
  warning: 'border-cautionary/40 bg-cautionary-muted text-cautionary',
}

function Notice({ tone, children }: { tone: keyof typeof NOTICE_TONES; children: React.ReactNode }) {
  return (
    <div role={tone === 'error' ? 'alert' : undefined} className={`rounded-lg border px-4 py-3 text-sm ${NOTICE_TONES[tone]}`}>
      {children}
    </div>
  )
}
