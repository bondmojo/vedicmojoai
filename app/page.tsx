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
import { pickerSystemLabel, presetForCalculationSystem, type ChartSystemLabels } from '@/lib/calculation-system'
import { apiErrorMessage, readJson } from '@/lib/api-error'
import { formatDayTime } from '@/lib/format-display'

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
  calculationSystem?: ChartSystemLabels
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

interface CalculationSystemOptions {
  planetaryModels: { id: string; label: string; supportedAyanamsas: string[] }[]
  ayanamsas: { id: string; label: string }[]
}

const LOGIN_PATH = '/login?callbackUrl=%2F'

const CHART_TAB_FEATURES: Partial<Record<Tab, string>> = {
  charadasha: 'chara_dasha',
  varshaphal: 'varshaphal',
}

/** The preset for a model + ayanamsa pair, or null when the pair is not supported. */
function presetIdFor(planetaryModel: string, ayanamsa: string): CalculationPresetId | null {
  return presetForCalculationSystem({
    planetaryModel,
    ayanamsa: { id: ayanamsa, adjustmentArcseconds: 0 },
  } as Parameters<typeof presetForCalculationSystem>[0])?.id ?? null
}

/** The inputs that change a computed chart. Name and place label do not. */
function computesDifferently(a: BirthInput, b: BirthInput): boolean {
  const keys = ['date', 'time', 'timezone', 'latitude', 'longitude', 'sunriseMode'] as const
  return keys.some((key) => !Object.is(a[key], b[key]))
    || (a.calculationProfile ?? DEFAULT_CALCULATION_PROFILE_ID)
      !== (b.calculationProfile ?? DEFAULT_CALCULATION_PROFILE_ID)
}

function unsupportedReason(result: unknown, feature: string): string | undefined {
  const entries = (result as { unsupportedFeatures?: Array<{ feature?: unknown; error?: unknown }> } | null)
    ?.unsupportedFeatures
  const entry = Array.isArray(entries) ? entries.find((item) => item?.feature === feature) : undefined
  return entry ? String(entry.error ?? 'Not supported by this calculation system.') : undefined
}

function saveTone(message: string): string {
  if (/^(save )?failed/i.test(message)) return 'text-red-600 dark:text-red-400'
  if (/^already saved/i.test(message)) return 'text-amber-700 dark:text-amber-400'
  return 'text-emerald-700 dark:text-emerald-400'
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
  // The system picked on this form, if the practitioner changed it from the default.
  const [chosenProfile, setChosenProfile] = useState<CalculationPresetId | null>(null)
  const [accountStatus, setAccountStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [storedChoiceInvalid, setStoredChoiceInvalid] = useState(false)
  const [systemOptions, setSystemOptions] = useState<CalculationSystemOptions | null>(null)
  // Panes stay mounted once opened, so switching tabs keeps what is in them.
  const [visitedTabs, setVisitedTabs] = useState<Tab[]>([])
  // Bumped for every new result, so panes drop what belonged to the old one.
  const [resultVersion, setResultVersion] = useState(0)
  const [chartsOpen, setChartsOpen] = useState(false)
  const [preciseTime, setPreciseTime] = useState(false)

  const activeProfile = chosenProfile ?? loadedChartProfile ?? accountProfile
  const activePreset = resolveCalculationProfile(activeProfile)
  const activeLabels = describeCalculationSettings(activePreset.settings)
  // A preset that accepts only one sunrise mode has its own sunrise rule (SSS).
  const sunriseModeLocked = Object.keys(activePreset.sunriseByMode).length < 2

  // The displayed result keeps the system it was computed in.
  const resultPreset = resolveCalculationProfile(resultBirthData?.calculationProfile ?? DEFAULT_CALCULATION_PROFILE_ID)
  const analysisUnavailable = unsupportedReason(result, 'ai_analysis')
  const resultLabels = describeCalculationSettings(resultPreset.settings)
  // The form has moved on from the chart on screen: saving would store something else.
  const resultStale = resultBirthData !== null
    && computesDifferently(resultBirthData, birthInputFromForm(form, activeProfile))
  const formChanged = resultBirthData !== null && computesDifferently(
    resultBirthData,
    birthInputFromForm(form, resultBirthData.calculationProfile ?? DEFAULT_CALCULATION_PROFILE_ID),
  )
  // A saved chart keeps its own system. While the form shows it in another one,
  // Save must not write to it; switching back restores the link.
  const viewingOtherSystem = chosenProfile !== null && loadedChartProfile !== null
    && chosenProfile !== loadedChartProfile
  const linkedChartId = viewingOtherSystem ? null : loadedChartId

  const fetchCalculationSystem = useCallback(async () => {
    try {
      const res = await fetch('/api/account/calculation-system')
      if (res.status === 401) { router.push(LOGIN_PATH); return }
      if (!res.ok) { setAccountStatus((status) => status === 'ready' ? status : 'error'); return }
      const data = await res.json()
      if (isCalculationProfileId(data?.preset)) setAccountProfile(data.preset)
      setStoredChoiceInvalid(data?.storedValueInvalid === true)
      setSystemOptions(data?.options ?? null)
      setAccountStatus('ready')
    } catch {
      // A failed re-read keeps the default that was already read.
      setAccountStatus((status) => status === 'ready' ? status : 'error')
    }
  }, [router])

  // Read on load, and again on return to the window: the default may have been
  // changed in another tab.
  useEffect(() => {
    fetchCalculationSystem()
    const refresh = () => { fetchCalculationSystem() }
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
    // `router` is stable in the app; re-subscribing on every render is not wanted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Load saved charts list (UnifiedChart — the canonical store)
  const fetchSavedCharts = useCallback(async () => {
    setLoadingCharts(true)
    try {
      const res = await fetch('/api/unified-charts')
      if (res.status === 401) { router.push(LOGIN_PATH); return }
      if (res.ok) {
        const data = await res.json()
        setSavedCharts(data)
      }
    } catch {
      // Silently fail — list is non-critical
    } finally {
      setLoadingCharts(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    setError(null)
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
    setError(null)
  }

  function selectTab(tab: Tab): void {
    setVisitedTabs((visited) => Array.from(new Set([...visited, activeTab, tab])))
    setActiveTab(tab)
  }

  function showResult(computed: unknown, birthData: BirthInput): void {
    setResult(computed)
    setResultBirthData(birthData)
    setResultVersion((version) => version + 1)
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

    if (await computeChart(activeProfile)) {
      setVisitedTabs([])
      setActiveTab('summary')
    }
  }

  async function computeChart(profile: CalculationPresetId): Promise<boolean> {
    setLoading(true)
    setError(null)
    setSaveMessage(null)
    try {
      const submittedBirthData = birthInputFromForm(form, profile)
      const res = await fetch('/api/compute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(submittedBirthData),
      })
      if (res.status === 401) { router.push(LOGIN_PATH); return false }
      const data = await readJson(res)
      if (!res.ok) { setError(apiErrorMessage(data, res.status, 'Computation failed')); return false }
      showResult(data, submittedBirthData)
      return true
    } catch {
      setError('Could not reach the server. Check your connection and try again.')
      return false
    } finally {
      setLoading(false)
    }
  }

  /** Changing the system on the form recomputes the chart on screen in place. */
  async function handleSystemChange(profile: CalculationPresetId | null): Promise<void> {
    setChosenProfile(profile)
    if (result && validateBirthLocation({
      latitude: form.latitude,
      longitude: form.longitude,
      hasSelectedPlace: form.placeId !== null,
    }).ok) {
      await computeChart(profile ?? loadedChartProfile ?? accountProfile)
    }
  }

  /** The chart on screen, in the system it was computed in, as from-compute takes it. */
  function saveRequestBody() {
    const place = placeToPersist(form, selectedPlace)
    return {
      ...birthInputFromForm(form, resultPreset.id),
      name: form.name || 'Unnamed Chart',
      existingChartId: linkedChartId ?? undefined,
      ...(place ? { place } : {}),
    }
  }

  async function handleSaveChart() {
    if (!result || resultStale) return
    setSaving(true)
    setSaveMessage(null)

    try {
      // Save to the canonical UnifiedChart store (same as AI Analysis / Duration Analysis).
      // existingChartId, when set, updates that chart in place instead of
      // creating a duplicate (see handleLoadChart / the "editing" banner).
      const res = await fetch('/api/unified-charts/from-compute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(saveRequestBody()),
      })

      if (res.status === 401) { router.push(LOGIN_PATH); return }
      const data = await readJson(res)
      if (res.status === 201) {
        setSaveMessage('Chart saved to Unified Charts')
        setLoadedChartId(data.id) // further saves update this new chart, not duplicate it
        // The new chart keeps this system; picking another one starts a separate chart.
        setLoadedChartProfile(resultPreset.id)
        setChosenProfile(null)
        fetchSavedCharts() // Refresh the list
      } else if (res.status === 200) {
        setSaveMessage('Chart updated')
        fetchSavedCharts() // Refresh the list (name/lagna may have changed)
      } else if (res.status === 409) {
        setSaveMessage(`Already saved as "${data.name}" — rename it from the Unified Charts page if needed`)
      } else if (res.status === 404) {
        setLoadedChartId(null)
        setSaveMessage(`Save failed: ${apiErrorMessage(data, res.status, 'Chart not found')}`)
      } else {
        setSaveMessage(`Save failed: ${apiErrorMessage(data, res.status, 'Unknown error')}`)
      }
    } catch (err) {
      setSaveMessage('Save failed: Network error')
    } finally {
      setSaving(false)
    }
  }

  async function handleRunAnalysis() {
    if (!result || resultStale) return
    setAnalyzeSaving(true)
    setSaveMessage(null)

    try {
      // Save to UnifiedChart via Path A (compute), then navigate to analyze
      const res = await fetch('/api/unified-charts/from-compute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(saveRequestBody()),
      })

      if (res.status === 401) { router.push(LOGIN_PATH); return }
      const data = await readJson(res)

      if (res.status === 201 || res.status === 200 || res.status === 409) {
        // Created, updated, or already exists — navigate to analyze page
        const chartId = data.id
        router.push(`/unified-charts/${chartId}/analyze`)
      } else {
        setSaveMessage(`Failed: ${apiErrorMessage(data, res.status, 'Unknown error')}`)
      }
    } catch (err) {
      setSaveMessage('Failed to save for analysis: Network error')
    } finally {
      setAnalyzeSaving(false)
    }
  }

  async function handleLoadChart(chartId: string) {
    setLoadingChart(chartId)
    setSaveMessage(null)
    try {
      const res = await fetch(`/api/unified-charts/${chartId}`)
      if (res.status === 401) { router.push(LOGIN_PATH); return }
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
      setChosenProfile(null)
      setLoadedChartId(chartId)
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
      if (computeRes.status === 401) { router.push(LOGIN_PATH); return }
      const computed = await readJson(computeRes)
      if (!computeRes.ok) {
        setError(apiErrorMessage(computed, computeRes.status, 'Failed to recompute chart'))
        return
      }

      showResult(computed, loadedBirthData)
      setVisitedTabs([])
      setActiveTab('summary')
      setError(null)
    } catch (err) {
      setError('Failed to load chart')
    } finally {
      setLoadingChart(null)
    }
  }

  const chartsButtonText = loadingCharts
    ? 'Loading charts…'
    : loadingChart
      ? 'Loading…'
      : savedCharts.length > 0
        ? 'Load Saved Chart'
        : 'No saved charts'

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <PageHeader
            title="Chart Computation"
            subtitle="Compute a Vedic chart from birth data, then save, analyse, or export it."
          />
          <div className="flex items-center gap-2 mb-4">
            <Popover modal={false} open={chartsOpen} onOpenChange={setChartsOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  aria-label={chartsButtonText}
                  className="w-[260px] h-9 justify-between text-sm font-normal"
                  disabled={loadingCharts || !!loadingChart}
                >
                  <span className="truncate">{chartsButtonText}</span>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[min(22rem,calc(100vw-2rem))] p-0">
                <Command>
                  <CommandInput placeholder="Search charts…" />
                  <CommandList>
                    <CommandEmpty>No chart found.</CommandEmpty>
                    <CommandGroup>
                      {savedCharts.map((chart) => {
                        const system = pickerSystemLabel(chart, savedCharts)
                        return (
                        <CommandItem
                          key={chart.id}
                          value={[chart.name, chart.lagna, system].filter(Boolean).join(' ')}
                          onSelect={() => { setChartsOpen(false); return handleLoadChart(chart.id) }}
                        >
                          <span className="min-w-0">
                            <span className="block truncate">{chart.name} ({chart.lagna})</span>
                            {system && <span className="block truncate text-xs text-muted-foreground">{system}</span>}
                          </span>
                          <span className="ml-auto pl-2 text-xs text-muted-foreground whitespace-nowrap">
                            {chart.source === 'paste'
                              ? 'pasted'
                              : formatDayTime(chart.createdAt)}
                          </span>
                        </CommandItem>
                        )
                      })}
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
            {loadingChart && (
              <p role="status" className="mb-3 text-sm text-muted-foreground">Loading saved chart…</p>
            )}
            <form onSubmit={handleSubmit}>
              <fieldset disabled={loadingChart !== null} className="contents">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="birth-name" className="block text-sm font-medium text-foreground mb-1">Name (optional)</label>
                  <Input id="birth-name" type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Client name" />
                </div>
                <div>
                  <label htmlFor="birth-date" className="block text-sm font-medium text-foreground mb-1">Date of Birth *</label>
                  <Input id="birth-date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
                </div>
                <div>
                  <label htmlFor="birth-time" className="block text-sm font-medium text-foreground mb-1">Time of Birth *</label>
                  <Input id="birth-time" type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} required
                    step={preciseTime || form.time.includes('.') ? '0.000001' : '1'} />
                  <label className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <input type="checkbox" checked={preciseTime || form.time.includes('.')}
                      onChange={(e) => {
                        setPreciseTime(e.target.checked)
                        if (!e.target.checked && form.time.includes('.')) {
                          setForm({ ...form, time: form.time.replace(/\.\d+$/, '') })
                        }
                      }} />
                    Enter fractions of a second
                    {form.time.includes('.') && ' (unticking drops the fraction)'}
                  </label>
                </div>
                <div>
                  <label htmlFor="birth-timezone" className="block text-sm font-medium text-foreground mb-1">Timezone *</label>
                  <Select
                    value={form.timezone}
                    onValueChange={(v) => {
                      setForm({ ...form, timezone: v })
                      setTimezoneNotice(null)
                    }}
                  >
                    <SelectTrigger id="birth-timezone">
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
                <div role="group" aria-labelledby="birth-location-label">
                  <span id="birth-location-label" className="block text-sm font-medium text-foreground mb-1">Birth Location</span>
                  <PlacePicker
                    value={selectedPlace}
                    onSelect={handlePlaceSelect}
                    onManualEntry={() => {
                      setManualCoordinatesOpen(true)
                      // After the picker has handed focus back to its button.
                      setTimeout(() => {
                        if (typeof document !== 'undefined') document.getElementById('birth-latitude')?.focus()
                      }, 150)
                    }}
                    disabled={loading}
                  />
                </div>
                <div>
                  <span className="block text-sm font-medium text-foreground mb-1">Resolved Coordinates</span>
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
                        <label htmlFor="birth-latitude" className="block text-sm font-medium text-foreground mb-1">Latitude * <span className="text-muted-foreground">(±90, 7 decimals)</span></label>
                        <Input id="birth-latitude" type="number" step="0.0000001" value={form.latitude}
                          onChange={(e) => handleManualCoordinateChange('latitude', e.target.value)}
                          onInvalid={() => setManualCoordinatesOpen(true)} placeholder="28.6139000"
                          className="font-mono" />
                      </div>
                      <div>
                        <label htmlFor="birth-longitude" className="block text-sm font-medium text-foreground mb-1">Longitude * <span className="text-muted-foreground">(±180, 7 decimals)</span></label>
                        <Input id="birth-longitude" type="number" step="0.0000001" value={form.longitude}
                          onChange={(e) => handleManualCoordinateChange('longitude', e.target.value)}
                          onInvalid={() => setManualCoordinatesOpen(true)} placeholder="77.2090000"
                          className="font-mono" />
                      </div>
                    </div>
                  </details>
                </div>
                <div>
                  <label htmlFor="birth-sunrise" className="block text-sm font-medium text-foreground mb-1">
                    Sunrise Convention
                    <span className="ml-1 text-muted-foreground font-normal">for BL · HL · GL · VL · PL</span>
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
                    <SelectTrigger id="birth-sunrise">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="precise">Precise (astronomical)</SelectItem>
                      <SelectItem value="jhora">JHora — fixed 6:00 AM</SelectItem>
                    </SelectContent>
                  </Select>
                  )}
                  {!sunriseModeLocked && form.sunriseMode === 'jhora' && (
                    <p className="mt-1 text-xs text-amber-700 dark:text-amber-500">
                      JHora mode uses a fixed 6 AM sunrise. Matches Jagannatha Hora output but is less accurate.
                    </p>
                  )}
                </div>
              </div>

              {/* The calculation system this form computes with: the account
                  default unless changed here, or a loaded saved chart's own. */}
              <div className="mt-4 rounded-md border border-border px-3 py-3 space-y-2">
                {systemOptions && systemOptions.planetaryModels.length > 1 ? (
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="w-full sm:w-auto sm:min-w-[20rem]">
                      <label htmlFor="calc-model" className="block text-sm font-medium text-foreground mb-1">Calculation system</label>
                      <Select
                        value={activePreset.settings.planetaryModel}
                        disabled={loading}
                        onValueChange={(model) => {
                          const supported = systemOptions.planetaryModels.find((option) => option.id === model)?.supportedAyanamsas ?? []
                          const preset = supported.length > 0 ? presetIdFor(model, supported[0]) : null
                          if (preset) handleSystemChange(preset)
                        }}
                      >
                        <SelectTrigger id="calc-model" className="h-auto min-h-10 whitespace-normal text-left [&>span]:line-clamp-2"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {systemOptions.planetaryModels.map((option) => (
                            <SelectItem key={option.id} value={option.id}>{option.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="w-full sm:w-auto sm:min-w-[20rem]">
                      <label htmlFor="calc-ayanamsa" className="block text-sm font-medium text-foreground mb-1">Ayanamsa</label>
                      <Select
                        value={activePreset.settings.ayanamsa.id}
                        disabled={loading}
                        onValueChange={(ayanamsa) => {
                          const preset = presetIdFor(activePreset.settings.planetaryModel, ayanamsa)
                          if (preset) handleSystemChange(preset)
                        }}
                      >
                        <SelectTrigger id="calc-ayanamsa"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {systemOptions.ayanamsas
                            .filter((option) => systemOptions.planetaryModels
                              .find((model) => model.id === activePreset.settings.planetaryModel)
                              ?.supportedAyanamsas.includes(option.id))
                            .map((option) => (
                              <SelectItem key={option.id} value={option.id}>{option.label}</SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Calculation system: <strong className="text-ink">{activeLabels.system}</strong>
                    {' · '}Ayanamsa: <strong className="text-ink">{activeLabels.ayanamsa}</strong>
                  </p>
                )}
                <p className="text-xs text-muted-foreground" role="status">
                  {viewingOtherSystem ? (
                    <>
                      The saved chart is left as it is while you view it in another system.{' '}
                      <button type="button" onClick={() => handleSystemChange(null)} className="underline hover:text-foreground">
                        Back to the saved chart&apos;s system
                      </button>
                    </>
                  ) : loadedChartProfile !== null ? (
                    'From the loaded saved chart. Saved charts keep their system.'
                  ) : chosenProfile !== null && chosenProfile !== accountProfile ? (
                    <>
                      Changed for this chart only.{' '}
                      <button type="button" onClick={() => handleSystemChange(null)} className="underline hover:text-foreground">
                        Back to my default
                      </button>
                    </>
                  ) : accountStatus === 'loading' ? (
                    'Reading your default calculation system…'
                  ) : accountStatus === 'error' ? (
                    'Your default calculation system could not be read, so the app default is selected.'
                  ) : (
                    storedChoiceInvalid ? '' : 'Your default.'
                  )}
                  {' '}
                  <a href="/account" className="underline hover:text-foreground">Change default in Account</a>
                </p>
                {storedChoiceInvalid && (
                  <p role="status" className="text-xs text-amber-700 dark:text-amber-400">
                    Your saved default calculation system is not available here, so the app default is used.
                  </p>
                )}
              </div>

              <div className="mt-4 flex items-center gap-4 flex-wrap">
                <Button type="submit" disabled={loading || (accountStatus === 'loading' && chosenProfile === null && loadedChartProfile === null)}>
                  {loading ? 'Computing...' : 'Compute Chart'}
                </Button>

                {/* Save Chart Button */}
                {result && (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleSaveChart}
                    disabled={saving || resultStale}
                    aria-describedby={resultStale ? 'action-blocked-reason' : undefined}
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
                    disabled={analyzeSaving || resultStale || analysisUnavailable !== undefined}
                    aria-describedby={resultStale || analysisUnavailable ? 'action-blocked-reason' : undefined}
                  >
                    {analyzeSaving ? 'Preparing...' : 'Run AI Analysis'}
                  </Button>
                )}

                {result && (resultStale || analysisUnavailable) && (
                  <span id="action-blocked-reason" role="status" className="text-sm text-amber-700 dark:text-amber-400">
                    {resultStale
                      ? formChanged
                        ? 'The form has changed since this chart was computed. Compute again to update it.'
                        : 'The calculation system has changed since this chart was computed. Compute again to update it.'
                      : analysisUnavailable}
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
                {linkedChartId && (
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
                  <span role="status" className={`text-sm ${saveTone(saveMessage)}`}>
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
                        {' '}| Sunrise: <span className={result.chart.sunriseMode === 'jhora' ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}>
                          {result.chart.sunriseMode === 'jhora' ? 'JHora 6AM' : 'Precise'}
                        </span>
                      </>
                    )}
                    {result.chart.transits?.sadeSati?.active && (
                      <span className="ml-3 text-amber-700 dark:text-amber-400 font-medium">⚠ Sade Sati Active</span>
                    )}
                  </span>
                )}
              </div>

              {/* role="alert" so a validation failure is announced, not just
                  coloured red — the message is the only signal a screen-reader
                  user gets that submission stopped. */}
              {error && (
                <div role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded px-3 py-2">{error}
                  {error.startsWith('This chart was pasted') && (
                    <>{' '}<a href="/unified-charts" className="underline">Open Charts</a></>
                  )}
                </div>
              )}
              </fieldset>
            </form>
          </CardContent>
        </Card>

        {/* Results */}
        {result && (
          <div aria-busy={loadingChart !== null} className={loadingChart ? 'pointer-events-none opacity-50' : undefined}>
            {/* Tab Navigation */}
            <nav aria-label="Chart sections" className="flex flex-wrap gap-0.5 mb-6 border-b border-border">
              {TABS.map((tab) => (
                <button key={tab.key} type="button" onClick={() => selectTab(tab.key)}
                  aria-current={activeTab === tab.key ? 'true' : undefined}
                  className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                    activeTab === tab.key ? 'border-primary text-ink' : 'border-transparent text-muted-foreground hover:text-ink'
                  }`}>
                  {tab.label}
                  {tab.key === 'transits' && result.chart.transits?.sadeSati?.active && (
                    <span className="ml-1 text-amber-500">⚠</span>
                  )}
                  {CHART_TAB_FEATURES[tab.key] && isUnsupported(result, CHART_TAB_FEATURES[tab.key]!) && (
                    <span className="ml-1 text-xs font-normal text-muted-foreground">(n/a)</span>
                  )}
                </button>
              ))}
            </nav>

            {/*
              Every pane is wrapped in a SectionBoundary (R8.5): a pane whose data is
              malformed in a way its own guards do not anticipate degrades to the same
              fixed "unavailable" message instead of unmounting the page, so the tab
              strip and every other pane keep working and every tab stays selectable.
            */}
            <div key={resultVersion}>
            {(activeTab === 'summary' || visitedTabs.includes('summary')) && (
              <div hidden={activeTab !== 'summary'}>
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
              </div>
            )}
            {(activeTab === 'grahas' || visitedTabs.includes('grahas')) && (
              <div hidden={activeTab !== 'grahas'}>
              <SectionBoundary section="Grahas">
                <GrahasTable
                  planets={result.chart.planets}
                  nakshatras={result.chart.nakshatras}
                  charaKarakas={result.chart.charaKarakas}
                  divisionalCharts={result.chart.divisionalCharts}
                  lagna={result.chart.lagna}
                  ayanamsaLabel={resultLabels.ayanamsa}
                />
              </SectionBoundary>
              </div>
            )}
            {(activeTab === 'charts' || visitedTabs.includes('charts')) && (
              <div hidden={activeTab !== 'charts'}>
              <SectionBoundary section="Divisional Charts">
                <ChartGrid
                  charts={result.chart.divisionalCharts}
                  arudhaPadas={result.chart.arudhaPadas}
                  specialLagnas={result.chart.specialLagnas}
                  upagrahas={result.chart.upagrahas}
                />
              </SectionBoundary>
              </div>
            )}
            {(activeTab === 'ashtakavarga' || visitedTabs.includes('ashtakavarga')) && (
              <div hidden={activeTab !== 'ashtakavarga'}>
              <SectionBoundary section="Ashtakavarga">
                <AshtakavargaView data={result.chart.ashtakavarga} />
              </SectionBoundary>
              </div>
            )}
            {(activeTab === 'yogas' || visitedTabs.includes('yogas')) && (
              <div hidden={activeTab !== 'yogas'}>
              <SectionBoundary section="Yogas">
                <YogasView yogas={result.chart.yogas} />
              </SectionBoundary>
              </div>
            )}
            {(activeTab === 'dasha' || visitedTabs.includes('dasha')) && (
              <div hidden={activeTab !== 'dasha'}>
              <SectionBoundary section="Dasha (Vimshottari)">
                {resultBirthData && !isUnsupported(result, 'vimshottari') ? (
                  <DashaTimeline
                    dashaTree={result.dashaTree}
                    gocharSource={{ kind: 'unsaved', birthData: resultBirthData }}
                    gocharUnavailableReason={unsupportedReason(result, 'gochar_range')}
                  />
                ) : (
                  <SectionUnavailable section="Dasha (Vimshottari)" reason={unsupportedReason(result, 'vimshottari')} />
                )}
              </SectionBoundary>
              </div>
            )}
            {(activeTab === 'charadasha' || visitedTabs.includes('charadasha')) && (
              <div hidden={activeTab !== 'charadasha'}>
              <SectionBoundary section="Chara Dasha">
                {isUnsupported(result, 'chara_dasha') ? (
                  <SectionUnavailable section="Chara Dasha" reason={unsupportedReason(result, 'chara_dasha')} />
                ) : (
                  <CharaDashaView charaDasha={result.charaDasha} />
                )}
              </SectionBoundary>
              </div>
            )}
            {(activeTab === 'transits' || visitedTabs.includes('transits')) && (
              <div hidden={activeTab !== 'transits'}>
              <SectionBoundary section="Transits">
                {resultBirthData ? (
                  <TransitsView
                    data={result.chart.transits}
                    birthDate={resultBirthData.date}
                    gocharSource={{ kind: 'unsaved', birthData: resultBirthData }}
                    natalD1={Array.isArray(result.chart.divisionalCharts)
                      ? result.chart.divisionalCharts.find((chart: { division?: number }) => chart.division === 1)
                      : undefined}
                    ayanamsaLabel={resultLabels.ayanamsa}
                    gocharUnavailableReason={unsupportedReason(result, 'gochar_range')}
                  />
                ) : (
                  <SectionUnavailable section="Transits" />
                )}
              </SectionBoundary>
              </div>
            )}
            {(activeTab === 'pinda' || visitedTabs.includes('pinda')) && (
              <div hidden={activeTab !== 'pinda'}>
              <SectionBoundary section="Pinda Strength">
                <PindaStrengthView data={result.chart.pindaStrength} />
              </SectionBoundary>
              </div>
            )}
            {(activeTab === 'varshaphal' || visitedTabs.includes('varshaphal')) && (
              <div hidden={activeTab !== 'varshaphal'}>
              <SectionBoundary section="Varshaphal">
                <VarshaphalView
                  birthData={resultBirthData}
                  unavailableReason={unsupportedReason(result, 'varshaphal')}
                />
              </SectionBoundary>
              </div>
            )}
            </div>
          </div>
        )}
      </div>

      {/* Copy for AI Panel */}
      {showCopyPanel && result && (
        <CopyForAIPanel
          chart={result.chart}
          dashaTree={result.dashaTree}
          charaDasha={result.charaDasha}
          // The birth details that produced the chart, not the live form.
          form={resultBirthData ? {
            ...form,
            name: resultBirthData.name ?? '',
            date: resultBirthData.date,
            time: resultBirthData.time,
            timezone: String(resultBirthData.timezone),
            latitude: String(resultBirthData.latitude),
            longitude: String(resultBirthData.longitude),
            sunriseMode: resultBirthData.sunriseMode ?? 'precise',
            ...(resultStale ? { placeId: null, placeLabel: '' } : {}),
          } : form}
          calculation={{
            system: resultLabels.system,
            ayanamsa: resultLabels.ayanamsa,
            // A system with one sunrise mode has its own rule, whatever the form says.
            ...(Object.keys(resultPreset.sunriseByMode).length < 2
              ? { sunriseRule: `${resultLabels.system} sunrise rule` }
              : {}),
          }}
          charaDashaUnavailable={isUnsupported(result, 'chara_dasha')}
          onClose={() => setShowCopyPanel(false)}
        />
      )}
    </main>
  )
}
