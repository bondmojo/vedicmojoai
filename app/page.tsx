/**
 * / — Chart Computation UI (home page)
 */
'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronsUpDown } from 'lucide-react'
import ChartSummaryTab from './components/ChartSummaryTab'
import ChartGrid from './components/ChartGrid'
import GrahasTable from './components/GrahasTable'
import YogasView from './components/YogasView'
import { SectionBoundary, SectionUnavailable } from './components/SectionUnavailable'
import AshtakavargaView from './components/AshtakavargaView'
import DashaTimeline from './components/DashaTimeline'
import CharaDashaView from './components/CharaDashaView'
import TransitsView from './components/TransitsView'
import PindaStrengthView from './components/PindaStrengthView'
import PlacePicker, { type SelectedPlace } from './components/PlacePicker'
import VarshaphalView from './components/VarshaphalView'
import CopyForAIPanel from './components/CopyForAIPanel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from '@/components/ui/command'
import { Card, CardContent } from '@/components/ui/card'
import PageHeader from './components/PageHeader'
import {
  isNonEmptyString,
  isPersistedBirthPlace,
  isRecord,
  isValidBirthCoordinate,
  LATITUDE_MAX,
  LATITUDE_MIN,
  LONGITUDE_MAX,
  LONGITUDE_MIN,
  PLACE_TIMEZONE,
  persistedPlaceFromSelection,
  placeTimezoneNotice,
  validateBirthLocation,
  type PersistedBirthPlace,
} from '@/lib/place-form'
import type { BirthInput } from '@/engine/compute/types'
import {
  DEFAULT_CALCULATION_PROFILE_ID,
  describeCalculationSettings,
  isCalculationProfileId,
  resolveCalculationProfile,
  type CalculationPresetId,
} from '@/engine/compute/profiles'
import { presetCanBeSaved } from '@/lib/calculation-system'

type Tab = 'summary' | 'grahas' | 'charts' | 'ashtakavarga' | 'yogas' | 'dasha' | 'charadasha' | 'transits' | 'pinda' | 'varshaphal'

const TABS: { key: Tab; label: string }[] = [
  { key: 'summary',     label: 'Summary' },
  { key: 'grahas',      label: 'Grahas' },
  { key: 'charts',      label: 'Divisional Charts' },
  { key: 'ashtakavarga', label: 'Ashtakavarga' },
  { key: 'yogas',       label: 'Yogas' },
  { key: 'dasha',       label: 'Dasha (Vimshottari)' },
  { key: 'charadasha',  label: 'Chara Dasha' },
  { key: 'transits',    label: 'Transits' },
  { key: 'pinda',       label: 'Pinda Strength' },
  { key: 'varshaphal',  label: 'Varshaphal' },
]

const TIMEZONES = [
  ['-12','UTC-12'],['-11','UTC-11'],['-10','UTC-10 (Hawaii)'],['-9','UTC-9 (Alaska)'],
  ['-8','UTC-8 (PST)'],['-7','UTC-7 (MST)'],['-6','UTC-6 (CST)'],['-5','UTC-5 (EST)'],
  ['-4','UTC-4'],['-3.5','UTC-3:30'],['-3','UTC-3'],['-2','UTC-2'],['-1','UTC-1'],
  ['0','UTC+0 (GMT)'],['1','UTC+1 (CET)'],['2','UTC+2'],['3','UTC+3'],
  ['3.5','UTC+3:30 (Iran)'],['4','UTC+4'],['4.5','UTC+4:30'],
  ['5','UTC+5 (PKT)'],['5.5','UTC+5:30 (IST)'],['5.75','UTC+5:45 (Nepal)'],
  ['6','UTC+6'],['6.5','UTC+6:30'],['7','UTC+7'],['8','UTC+8 (CST/SGT)'],
  ['9','UTC+9 (JST)'],['9.5','UTC+9:30'],['10','UTC+10 (AEST)'],
  ['11','UTC+11'],['12','UTC+12 (NZST)'],
]

// Saved charts are UnifiedChart rows — the single canonical store shared
// with AI Analysis and Duration Analysis (SavedChart is legacy/read-only).
interface SavedChartSummary {
  id: string
  name: string
  lagna: string
  source: string
  birthDatetime: string
  createdAt: string
}

interface ComputeForm {
  name: string
  date: string
  time: string
  timezone: string
  latitude: string
  longitude: string
  placeId: string | null
  placeLabel: string
  sunriseMode: 'precise' | 'jhora'
}

/**
 * Birth context must stay paired with the chart result that it produced. It
 * carries the calculation system, so Gochar and Varshaphal requests made from
 * the result use the same system as the chart. A sunrise mode the preset does
 * not accept (SSS has its own sunrise rule) is sent as its default, 'precise'.
 */
function birthInputFromForm(
  form: ComputeForm,
  calculationProfile: CalculationPresetId = DEFAULT_CALCULATION_PROFILE_ID,
): BirthInput {
  const preset = resolveCalculationProfile(calculationProfile)
  return {
    name: form.name || undefined,
    date: form.date,
    time: form.time,
    timezone: parseFloat(form.timezone),
    latitude: parseFloat(form.latitude),
    longitude: parseFloat(form.longitude),
    sunriseMode: preset.sunriseByMode[form.sunriseMode] ? form.sunriseMode : 'precise',
    calculationProfile,
  }
}

interface LoadedBirthInput {
  date?: unknown
  time?: unknown
  timezone?: unknown
  latitude?: unknown
  longitude?: unknown
  sunriseMode?: unknown
  calculationProfile?: unknown
  place?: unknown
}

function selectedPlaceFromBirth(birth: LoadedBirthInput): SelectedPlace | null {
  if (
    !isPersistedBirthPlace(birth.place) ||
    !isValidBirthCoordinate(birth.latitude, LATITUDE_MIN, LATITUDE_MAX) ||
    !isValidBirthCoordinate(birth.longitude, LONGITUDE_MIN, LONGITUDE_MAX)
  ) {
    return null
  }

  return {
    ...birth.place,
    latitude: birth.latitude,
    longitude: birth.longitude,
  }
}

function formCoordinateValue(value: unknown): string {
  return typeof value === 'number' || typeof value === 'string' ? String(value) : ''
}

/**
 * Only persist metadata from a complete, current picker selection. A form restored
 * with only an id/label is still usable for computation, but does not have enough
 * trusted metadata to satisfy the strict Path A place schema — hence the
 * `expectedPlaceId` gate against the form's own record of the current place.
 */
function placeToPersist(
  form: ComputeForm,
  selectedPlace: SelectedPlace | null,
): PersistedBirthPlace | undefined {
  return persistedPlaceFromSelection(selectedPlace, { expectedPlaceId: form.placeId })
}

/**
 * True when POST /api/compute reported `feature` as unsupported for the
 * chart's calculation settings (requirements 4.5): its tab renders an
 * unavailable state instead of any value.
 */
function isUnsupported(result: unknown, feature: string): boolean {
  const entries = (result as { unsupportedFeatures?: Array<{ feature?: unknown }> } | null)?.unsupportedFeatures
  return Array.isArray(entries) && entries.some((entry) => entry?.feature === feature)
}

export default function ComputePage() {
  const router = useRouter()
  const [form, setForm] = useState<ComputeForm>({
    name: '',
    date: '',
    time: '',
    timezone: '5.5',
    latitude: '',
    longitude: '',
    placeId: null,
    placeLabel: '',
    sunriseMode: 'precise' as 'precise' | 'jhora',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError]   = useState<string | null>(null)
  const [result, setResult] = useState<any | null>(null)
  const [resultBirthData, setResultBirthData] = useState<BirthInput | null>(null)
  const [activeTab, setActiveTab] = useState<Tab>('summary')
  const [manualCoordinatesOpen, setManualCoordinatesOpen] = useState(false)
  const [selectedPlace, setSelectedPlace] = useState<SelectedPlace | null>(null)

  // Save chart state
  const [saving, setSaving] = useState(false)
  const [saveMessage, setSaveMessage] = useState<string | null>(null)

  // Id of the saved chart currently loaded into the form, if any — lets
  // Save Chart update that chart in place instead of creating a duplicate
  // when birth data is edited after loading.
  const [loadedChartId, setLoadedChartId] = useState<string | null>(null)

  // Run AI Analysis state
  const [analyzeSaving, setAnalyzeSaving] = useState(false)

  // Copy for AI panel
  const [showCopyPanel, setShowCopyPanel] = useState(false)

  // Saved charts list state
  const [savedCharts, setSavedCharts] = useState<SavedChartSummary[]>([])
  const [loadingCharts, setLoadingCharts] = useState(false)
  const [loadingChart, setLoadingChart] = useState<string | null>(null)

  // Set when a place selection replaced a timezone the practitioner had chosen.
  // Declared after the states above: app/page.test.tsx addresses this
  // component's state by position, so new state goes after this one.
  const [timezoneNotice, setTimezoneNotice] = useState<string | null>(null)

  // Calculation system: the user's default from /account, unless a saved chart
  // is loaded, whose own system always wins (saved charts keep their system).
  const [accountProfile, setAccountProfile] = useState<CalculationPresetId>(DEFAULT_CALCULATION_PROFILE_ID)
  const [loadedChartProfile, setLoadedChartProfile] = useState<CalculationPresetId | null>(null)
  const activeProfile = loadedChartProfile ?? accountProfile
  const activePreset = resolveCalculationProfile(activeProfile)
  const activeLabels = describeCalculationSettings(activePreset.settings)
  // A preset that accepts only one sunrise mode has its own sunrise rule (SSS).
  const sunriseModeLocked = Object.keys(activePreset.sunriseByMode).length < 2

  // The displayed result's own system decides whether it can be saved.
  const resultPreset = resolveCalculationProfile(resultBirthData?.calculationProfile ?? DEFAULT_CALCULATION_PROFILE_ID)
  const resultCanBeSaved = presetCanBeSaved(resultPreset)

  useEffect(() => {
    fetch('/api/account/calculation-system')
      .then(async (res) => {
        if (!res.ok) return
        const data = await res.json()
        if (isCalculationProfileId(data?.preset)) setAccountProfile(data.preset)
      })
      .catch(() => {
        // Non-critical: the form keeps the app default.
      })
  }, [])

  // Load saved charts list (UnifiedChart — the canonical store)
  const fetchSavedCharts = useCallback(async () => {
    setLoadingCharts(true)
    try {
      const res = await fetch('/api/unified-charts')
      if (res.ok) {
        const data = await res.json()
        setSavedCharts(data)
      }
    } catch {
      // Silently fail — list is non-critical
    } finally {
      setLoadingCharts(false)
    }
  }, [])

  useEffect(() => {
    fetchSavedCharts()
  }, [fetchSavedCharts])

  function handlePlaceSelect(place: SelectedPlace): void {
    setForm({
      ...form,
      latitude: String(place.latitude),
      longitude: String(place.longitude),
      placeId: place.id,
      placeLabel: place.label,
      timezone: PLACE_TIMEZONE,
    })
    setTimezoneNotice(placeTimezoneNotice(form.timezone))
    setSelectedPlace(place)
    setManualCoordinatesOpen(false)
  }

  function handleManualCoordinateChange(
    coordinate: 'latitude' | 'longitude',
    value: string,
  ): void {
    setForm({
      ...form,
      [coordinate]: value,
      placeId: null,
      placeLabel: '',
    })
    setSelectedPlace(null)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()

    // The location constraint is enforced here, in JS, and never by a `required`
    // attribute on the manual coordinate inputs: those live inside a
    // closed-by-default disclosure, and the browser aborts submission on an
    // unfocusable invalid control *without* firing this handler — which is
    // precisely how the Compute button came to do nothing at all. Requirement
    // 5.4 still holds; it is just enforced somewhere that can speak.
    const location = validateBirthLocation({
      latitude: form.latitude,
      longitude: form.longitude,
      hasSelectedPlace: form.placeId !== null,
    })
    if (!location.ok) {
      setError(location.message)
      // Reveal the fields the message is about, so they are visible and
      // focusable rather than folded away behind a collapsed disclosure.
      setManualCoordinatesOpen(true)
      return
    }

    setLoading(true)
    setError(null)
    setSaveMessage(null)
    try {
      const submittedBirthData = birthInputFromForm(form, activeProfile)
      const res = await fetch('/api/compute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(submittedBirthData),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'Computation failed'); return }
      setResult(data)
      setResultBirthData(submittedBirthData)
      setActiveTab('summary')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error')
    } finally {
      setLoading(false)
    }
  }

  async function handleSaveChart() {
    if (!result) return
    setSaving(true)
    setSaveMessage(null)
    const place = placeToPersist(form, selectedPlace)

    try {
      // Save to the canonical UnifiedChart store (same as AI Analysis / Duration Analysis).
      // existingChartId, when set, updates that chart in place instead of
      // creating a duplicate (see handleLoadChart / the "editing" banner).
      const res = await fetch('/api/unified-charts/from-compute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name || 'Unnamed Chart',
          date: form.date,
          time: form.time,
          timezone: parseFloat(form.timezone),
          latitude: parseFloat(form.latitude),
          longitude: parseFloat(form.longitude),
          sunriseMode: form.sunriseMode,
          existingChartId: loadedChartId ?? undefined,
          ...(place ? { place } : {}),
        }),
      })

      const data = await res.json()
      if (res.status === 201) {
        setSaveMessage('Chart saved to Unified Charts')
        setLoadedChartId(data.id) // further saves update this new chart, not duplicate it
        fetchSavedCharts() // Refresh the list
      } else if (res.status === 200) {
        setSaveMessage('Chart updated')
        fetchSavedCharts() // Refresh the list (name/lagna may have changed)
      } else if (res.status === 409) {
        setSaveMessage(`Already saved as "${data.name}" — rename it from the Unified Charts page if needed`)
      } else if (res.status === 404) {
        setLoadedChartId(null)
        setSaveMessage(`Save failed: ${data.error}`)
      } else {
        setSaveMessage(`Save failed: ${data.error}`)
      }
    } catch (err) {
      setSaveMessage('Save failed: Network error')
    } finally {
      setSaving(false)
    }
  }

  async function handleRunAnalysis() {
    if (!result) return
    setAnalyzeSaving(true)
    setSaveMessage(null)
    const place = placeToPersist(form, selectedPlace)

    try {
      // Save to UnifiedChart via Path A (compute), then navigate to analyze
      const res = await fetch('/api/unified-charts/from-compute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name || 'Unnamed Chart',
          date: form.date,
          time: form.time,
          timezone: parseFloat(form.timezone),
          latitude: parseFloat(form.latitude),
          longitude: parseFloat(form.longitude),
          sunriseMode: form.sunriseMode,
          existingChartId: loadedChartId ?? undefined,
          ...(place ? { place } : {}),
        }),
      })

      const data = await res.json()

      if (res.status === 201 || res.status === 200 || res.status === 409) {
        // Created, updated, or already exists — navigate to analyze page
        const chartId = data.id
        router.push(`/unified-charts/${chartId}/analyze`)
      } else {
        setSaveMessage(`Failed: ${data.error || 'Unknown error'}`)
      }
    } catch (err) {
      setSaveMessage('Failed to save for analysis: Network error')
    } finally {
      setAnalyzeSaving(false)
    }
  }

  async function handleLoadChart(chartId: string) {
    setLoadingChart(chartId)
    try {
      const res = await fetch(`/api/unified-charts/${chartId}`)
      if (!res.ok) {
        setError('Failed to load chart')
        return
      }
      const data = await res.json()

      // Compute-sourced charts store the original BirthInput; paste-sourced
      // charts have no birth data to load into the compute form. `birthInput` is JSON,
      // so recognise its shape before reconstructing UI-only place state from it.
      const birth: LoadedBirthInput | null = isRecord(data.birthInput) ? data.birthInput : null
      if (data.source !== 'compute' || !isNonEmptyString(birth?.date) || !isNonEmptyString(birth?.time)) {
        setError('This chart was pasted as JSON — it has no birth data to load. View it on the Unified Charts page.')
        return
      }

      const restoredPlace = selectedPlaceFromBirth(birth)

      // Populate form with saved birth data. Old charts, or charts with invalid
      // persisted place metadata, retain their coordinates via Manual Coordinates.
      const loadedForm: ComputeForm = {
        name: typeof data.name === 'string' ? data.name : '',
        date: birth.date,
        // Drop only zero seconds (10:30:00 → 10:30). Non-zero or fractional
        // seconds stay: cutting them would display a different chart, and a
        // re-save would overwrite the stored birth time.
        time: birth.time.replace(/^(\d{2}:\d{2}):00$/, '$1'),
        timezone: formCoordinateValue(birth.timezone ?? 5.5),
        latitude: formCoordinateValue(birth.latitude),
        longitude: formCoordinateValue(birth.longitude),
        placeId: restoredPlace?.id ?? null,
        placeLabel: restoredPlace?.label ?? '',
        sunriseMode: (birth.sunriseMode ?? data.sunriseMode ?? 'precise') as 'precise' | 'jhora',
      }
      // A saved chart is recomputed in its own system, never the account default.
      // Charts saved before presets carry no profile: they are Drik/Lahiri.
      const storedProfile = isCalculationProfileId(birth.calculationProfile)
        ? birth.calculationProfile
        : DEFAULT_CALCULATION_PROFILE_ID
      const loadedBirthData = birthInputFromForm(loadedForm, storedProfile)
      setLoadedChartProfile(storedProfile)
      setForm(loadedForm)
      setSelectedPlace(restoredPlace)
      setManualCoordinatesOpen(restoredPlace === null)
      setTimezoneNotice(null)

      // Recompute for display — deterministic and fast, avoids storing a
      // second copy of the display shape.
      const computeRes = await fetch('/api/compute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loadedBirthData),
      })
      const computed = await computeRes.json()
      if (!computeRes.ok) {
        setError(computed.error || 'Failed to recompute chart')
        return
      }

      setResult(computed)
      setResultBirthData(loadedBirthData)
      setActiveTab('summary')
      setSaveMessage(null)
      setError(null)
      setLoadedChartId(chartId)
    } catch (err) {
      setError('Failed to load chart')
    } finally {
      setLoadingChart(null)
    }
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <PageHeader
            title="Chart Computation"
            subtitle="Compute a Vedic chart from birth data, then save, analyse, or export it."
          />
          <div className="flex items-center gap-2">
            <Popover modal={false}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  className="w-[260px] h-9 justify-between text-sm font-normal"
                  disabled={loadingCharts || !!loadingChart}
                >
                  <span className="truncate">
                    {loadingCharts
                      ? 'Loading charts…'
                      : loadingChart
                        ? 'Loading…'
                        : savedCharts.length > 0
                          ? 'Load Saved Chart'
                          : 'No saved charts'}
                  </span>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[260px] p-0">
                <Command>
                  <CommandInput placeholder="Search charts…" />
                  <CommandList>
                    <CommandEmpty>No chart found.</CommandEmpty>
                    <CommandGroup>
                      {savedCharts.map((chart) => (
                        <CommandItem
                          key={chart.id}
                          value={`${chart.name} ${chart.lagna}`}
                          onSelect={() => handleLoadChart(chart.id)}
                        >
                          {chart.name} ({chart.lagna})
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {/* Input Form */}
        <Card className="mb-8">
          <CardContent className="p-6">
            <form onSubmit={handleSubmit}>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Name (optional)</label>
                  <Input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Client name" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Date of Birth *</label>
                  <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Time of Birth *</label>
                  <Input type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} required step="0.000001" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Timezone *</label>
                  <Select
                    value={form.timezone}
                    onValueChange={(v) => {
                      setForm({ ...form, timezone: v })
                      setTimezoneNotice(null)
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TIMEZONES.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  {timezoneNotice && (
                    <p role="status" className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                      {timezoneNotice}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Birth Location</label>
                  <PlacePicker
                    value={selectedPlace}
                    onSelect={handlePlaceSelect}
                    onManualEntry={() => setManualCoordinatesOpen(true)}
                    disabled={loading}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Resolved Coordinates</label>
                  <output
                    aria-live="polite"
                    className="block min-h-10 rounded-md border border-input bg-muted px-3 py-2 font-mono text-sm text-foreground"
                  >
                    {form.latitude && form.longitude
                      ? `${form.latitude}, ${form.longitude}`
                      : 'No coordinates selected'}
                  </output>
                  <details
                    className="mt-2"
                    open={manualCoordinatesOpen}
                    onToggle={(event) => setManualCoordinatesOpen(event.currentTarget.open)}
                  >
                    <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">
                      Enter coordinates manually
                    </summary>
                    {/*
                      No `required`, `min` or `max` here on purpose. These inputs sit
                      inside a disclosure that is closed by default, and a control the
                      browser cannot focus still counts for constraint validation: it
                      would fail, abort submission, and never fire `onSubmit` — so
                      `handleSubmit`'s message never ran and the Compute button appeared
                      dead. Every one of those constraints now lives in
                      `validateBirthLocation`, which always produces a visible message.
                      `onInvalid` is belt-and-braces for any residual native constraint
                      (a browser's `badInput` on a number field): reveal the field rather
                      than let the failure happen out of sight.
                    */}
                    <div className="mt-2 space-y-2">
                      <div>
                        <label className="block text-sm font-medium text-foreground mb-1">Latitude * <span className="text-muted-foreground/70">(±90, 7 decimals)</span></label>
                        <Input type="number" step="0.0000001" value={form.latitude}
                          onChange={(e) => handleManualCoordinateChange('latitude', e.target.value)}
                          onInvalid={() => setManualCoordinatesOpen(true)} placeholder="28.6139000"
                          className="font-mono" />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-foreground mb-1">Longitude * <span className="text-muted-foreground/70">(±180, 7 decimals)</span></label>
                        <Input type="number" step="0.0000001" value={form.longitude}
                          onChange={(e) => handleManualCoordinateChange('longitude', e.target.value)}
                          onInvalid={() => setManualCoordinatesOpen(true)} placeholder="77.2090000"
                          className="font-mono" />
                      </div>
                    </div>
                  </details>
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">
                    Sunrise Convention
                    <span className="ml-1 text-muted-foreground/70 font-normal">for BL · HL · GL · VL · PL</span>
                  </label>
                  {sunriseModeLocked ? (
                    <p className="text-sm text-muted-foreground rounded-md border border-border px-3 py-2">
                      Set by the calculation system: {activeLabels.system} uses its own sunrise rule.
                    </p>
                  ) : (
                  <Select
                    value={form.sunriseMode}
                    onValueChange={(v) => setForm({ ...form, sunriseMode: v as 'precise' | 'jhora' })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="precise">Precise — real astronomical sunrise</SelectItem>
                      <SelectItem value="jhora">JHora compatible — fixed 6:00 AM local</SelectItem>
                    </SelectContent>
                  </Select>
                  )}
                  {!sunriseModeLocked && form.sunriseMode === 'jhora' && (
                    <p className="mt-1 text-xs text-amber-600 dark:text-amber-500">
                      JHora mode uses a fixed 6 AM sunrise. Matches Jagannatha Hora output but is less accurate.
                    </p>
                  )}
                </div>
              </div>

              {/* The calculation system this form computes with: the account
                  default, or a loaded saved chart's own system. */}
              <p className="mt-4 text-sm text-muted-foreground">
                Calculation system: <strong className="text-ink">{activeLabels.system}</strong>
                {' · '}Ayanamsa: <strong className="text-ink">{activeLabels.ayanamsa}</strong>
                {loadedChartProfile !== null ? (
                  <>
                    {' '}— from the loaded saved chart.
                    {loadedChartProfile !== accountProfile && (
                      <>
                        {' '}
                        <button
                          type="button"
                          onClick={() => { setLoadedChartProfile(null); setLoadedChartId(null) }}
                          className="underline hover:text-foreground"
                        >
                          Use my default for a new chart
                        </button>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    {' '}— your default.{' '}
                    <a href="/account" className="underline hover:text-foreground">Change in Account</a>
                  </>
                )}
              </p>

              <div className="mt-4 flex items-center gap-4 flex-wrap">
                <Button type="submit" disabled={loading}>
                  {loading ? 'Computing...' : 'Compute Chart'}
                </Button>

                {/* Save Chart Button */}
                {result && (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleSaveChart}
                    disabled={saving || !resultCanBeSaved}
                  >
                    {saving ? 'Saving...' : 'Save Chart'}
                  </Button>
                )}

                {/* Run AI Analysis Button */}
                {result && (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleRunAnalysis}
                    disabled={analyzeSaving || !resultCanBeSaved}
                  >
                    {analyzeSaving ? 'Preparing...' : 'Run AI Analysis'}
                  </Button>
                )}

                {result && !resultCanBeSaved && (
                  <span className="text-sm text-amber-600 dark:text-amber-400">
                    View only: {resultPreset.label} charts can&apos;t be saved or analysed yet.
                  </span>
                )}

                {/* Copy for AI Button */}
                {result && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowCopyPanel(true)}
                  >
                    Copy for AI
                  </Button>
                )}

                {/* Editing indicator — Save Chart updates this chart in place;
                    click "Save as new" to detach and create a separate chart instead. */}
                {loadedChartId && (
                  <span className="text-sm text-muted-foreground">
                    Editing a saved chart — Save Chart will update it.{' '}
                    <button
                      type="button"
                      onClick={() => setLoadedChartId(null)}
                      className="underline hover:text-foreground"
                    >
                      Save as new instead
                    </button>
                  </span>
                )}

                {/* Save feedback */}
                {saveMessage && (
                  <span className={`text-sm ${saveMessage.includes('failed') ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {saveMessage}
                  </span>
                )}

                {result && (
                  <span className="text-sm text-muted-foreground">
                    {resultPreset.label}
                    {' '}| Lagna: <strong className="text-ink">{result.chart.lagna}</strong> ({result.chart.lagnaDegreeInSign.toFixed(2)}°)
                    {' '}| Ayanamsa ({describeCalculationSettings(resultPreset.settings).ayanamsa}): {result.chart.ayanamsa.toFixed(4)}°
                    {Object.keys(resultPreset.sunriseByMode).length > 1 && (
                      <>
                        {' '}| Sunrise: <span className={result.chart.sunriseMode === 'jhora' ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}>
                          {result.chart.sunriseMode === 'jhora' ? 'JHora 6AM' : 'Precise'}
                        </span>
                      </>
                    )}
                    {result.chart.transits?.sadeSati?.active && (
                      <span className="ml-3 text-amber-600 dark:text-amber-400 font-medium">⚠ Sade Sati Active</span>
                    )}
                  </span>
                )}
              </div>

              {/* role="alert" so a validation failure is announced, not just
                  coloured red — the message is the only signal a screen-reader
                  user gets that submission stopped. */}
              {error && (
                <div role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded px-3 py-2">{error}</div>
              )}
            </form>
          </CardContent>
        </Card>

        {/* Results */}
        {result && (
          <div>
            {/* Tab Navigation */}
            <div className="flex flex-wrap gap-0.5 mb-6 border-b border-border">
              {TABS.map((tab) => (
                <button key={tab.key} onClick={() => setActiveTab(tab.key)}
                  className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                    activeTab === tab.key ? 'border-primary text-ink' : 'border-transparent text-muted-foreground hover:text-ink'
                  }`}>
                  {tab.label}
                  {tab.key === 'transits' && result.chart.transits?.sadeSati?.active && (
                    <span className="ml-1 text-amber-500">⚠</span>
                  )}
                </button>
              ))}
            </div>

            {/*
              Every pane is wrapped in a SectionBoundary (R8.5): a pane whose data is
              malformed in a way its own guards do not anticipate degrades to the same
              fixed "unavailable" message instead of unmounting the page, so the tab
              strip and every other pane keep working and every tab stays selectable.
            */}
            {activeTab === 'summary' && (
              <SectionBoundary section="Summary">
                <ChartSummaryTab
                  planets={result.chart.planets}
                  nakshatras={result.chart.nakshatras}
                  divisionalCharts={result.chart.divisionalCharts}
                  charaKarakas={result.chart.charaKarakas}
                  upagrahas={result.chart.upagrahas}
                  specialLagnas={result.chart.specialLagnas}
                  arudhaPadas={result.chart.arudhaPadas}
                  shadbala={result.chart.shadbala}
                  lagna={result.chart.lagna}
                  relationships={result.chart.relationships}
                />
              </SectionBoundary>
            )}
            {activeTab === 'grahas' && (
              <SectionBoundary section="Grahas">
                <GrahasTable
                  planets={result.chart.planets}
                  nakshatras={result.chart.nakshatras}
                  charaKarakas={result.chart.charaKarakas}
                  divisionalCharts={result.chart.divisionalCharts}
                  lagna={result.chart.lagna}
                />
              </SectionBoundary>
            )}
            {activeTab === 'charts' && (
              <SectionBoundary section="Divisional Charts">
                <ChartGrid
                  charts={result.chart.divisionalCharts}
                  arudhaPadas={result.chart.arudhaPadas}
                  specialLagnas={result.chart.specialLagnas}
                  upagrahas={result.chart.upagrahas}
                />
              </SectionBoundary>
            )}
            {activeTab === 'ashtakavarga' && (
              <SectionBoundary section="Ashtakavarga">
                <AshtakavargaView data={result.chart.ashtakavarga} />
              </SectionBoundary>
            )}
            {activeTab === 'yogas' && (
              <SectionBoundary section="Yogas">
                <YogasView yogas={result.chart.yogas} />
              </SectionBoundary>
            )}
            {activeTab === 'dasha' && (
              <SectionBoundary section="Dasha (Vimshottari)">
                {resultBirthData && !isUnsupported(result, 'vimshottari') ? (
                  <DashaTimeline
                    dashaTree={result.dashaTree}
                    gocharSource={{ kind: 'unsaved', birthData: resultBirthData }}
                  />
                ) : (
                  <SectionUnavailable section="Dasha (Vimshottari)" />
                )}
              </SectionBoundary>
            )}
            {activeTab === 'charadasha' && (
              <SectionBoundary section="Chara Dasha">
                {isUnsupported(result, 'chara_dasha') ? (
                  <SectionUnavailable section="Chara Dasha" />
                ) : (
                  <CharaDashaView charaDasha={result.charaDasha} />
                )}
              </SectionBoundary>
            )}
            {activeTab === 'transits' && (
              <SectionBoundary section="Transits">
                {resultBirthData ? (
                  <TransitsView
                    data={result.chart.transits}
                    birthDate={resultBirthData.date}
                    gocharSource={{ kind: 'unsaved', birthData: resultBirthData }}
                    natalD1={Array.isArray(result.chart.divisionalCharts)
                      ? result.chart.divisionalCharts.find((chart: { division?: number }) => chart.division === 1)
                      : undefined}
                  />
                ) : (
                  <SectionUnavailable section="Transits" />
                )}
              </SectionBoundary>
            )}
            {activeTab === 'pinda' && (
              <SectionBoundary section="Pinda Strength">
                <PindaStrengthView data={result.chart.pindaStrength} />
              </SectionBoundary>
            )}
            {activeTab === 'varshaphal' && (
              <SectionBoundary section="Varshaphal">
                <VarshaphalView form={form} />
              </SectionBoundary>
            )}
          </div>
        )}
      </div>

      {/* Copy for AI Panel */}
      {showCopyPanel && result && (
        <CopyForAIPanel
          chart={result.chart}
          dashaTree={result.dashaTree}
          charaDasha={result.charaDasha}
          form={form}
          onClose={() => setShowCopyPanel(false)}
        />
      )}
    </main>
  )
}
