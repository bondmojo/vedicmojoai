/**
 * Calculation settings, presets and the supported-combination list.
 *
 * A calculation is described by independent **settings axes** (planetary model,
 * ayanamsa, node model, house system, sunrise definition, Vimshottari year
 * basis). A **preset** — historically a "calculation profile" — is a named,
 * versioned settings record. Feature code decides behaviour from the settings
 * and from the bound model's declared capabilities (`astronomy/`), never by
 * comparing preset IDs (requirements 1.7–1.9).
 *
 * Only combinations on {@link SUPPORTED_CALCULATION_SETTINGS} are accepted. A
 * combination joins the list only under the admission rule in requirements 1.8
 * (traced memo, two-chart JHora fixtures, passing tests, unchanged regressions,
 * documentation).
 */

// ─── Settings axes ──────────────────────────────────────────────────

export type PlanetaryModelId = 'drik' | 'sss_makaranda'
export type AyanamsaId = 'lahiri' | 'sss'
export type NodeModel = 'true' | 'mean'
export type HouseSystemId = 'whole_sign'
/**
 * - `precise_swiss`: Swiss Ephemeris rise instant (Drik, `sunriseMode: 'precise'`).
 * - `jhora_6am`: the legacy 06:00 anchor (Drik, `sunriseMode: 'jhora'`).
 * - `sss_disc_centre`: JHora 8.0's SSS rules — the siddhantic sunrise inside the
 *   Lagna (memo §7) and the event search for sunrise/sunset instants (memo
 *   §11.1), with the disc-centre offset h₀ = 0.
 */
export type SunriseDefinition = 'precise_swiss' | 'jhora_6am' | 'sss_disc_centre'
/**
 * - `gregorian_mean`: 365.2425 days, today's Drik rule (not a JHora year type).
 * - `true_sidereal_solar_revolution`: JHora year type 3 (memo §9).
 *
 * Later values: JHora's other year types (memo §9 table).
 */
export type VimshottariYearBasis = 'gregorian_mean' | 'true_sidereal_solar_revolution'

export interface AyanamsaSetting {
  readonly id: AyanamsaId
  /** Additional correction added to the ayanamsa, in arc-seconds. */
  readonly adjustmentArcseconds: number
}

export interface CalculationSettings {
  readonly planetaryModel: PlanetaryModelId
  readonly ayanamsa: AyanamsaSetting
  readonly nodeModel: NodeModel
  readonly houseSystem: HouseSystemId
  readonly sunrise: SunriseDefinition
  readonly vimshottariYearBasis: VimshottariYearBasis
}

export type CalculationSettingsAxis =
  | 'planetaryModel'
  | 'ayanamsa'
  | 'ayanamsa.adjustmentArcseconds'
  | 'nodeModel'
  | 'houseSystem'
  | 'sunrise'
  | 'vimshottariYearBasis'

const AXIS_VALUES = Object.freeze({
  planetaryModel: Object.freeze(['drik', 'sss_makaranda'] as const),
  ayanamsa: Object.freeze(['lahiri', 'sss'] as const),
  nodeModel: Object.freeze(['true', 'mean'] as const),
  houseSystem: Object.freeze(['whole_sign'] as const),
  sunrise: Object.freeze(['precise_swiss', 'jhora_6am', 'sss_disc_centre'] as const),
  vimshottariYearBasis: Object.freeze(['gregorian_mean', 'true_sidereal_solar_revolution'] as const),
})

/** Input-level sunrise selector carried by `BirthInput.sunriseMode`. */
export type SunriseMode = 'precise' | 'jhora'

// ─── Presets ────────────────────────────────────────────────────────

export type CalculationPresetId = 'drik_lahiri_v1' | 'surya_siddhanta_makaranda_v1'
/** Legacy name: a "calculation profile" is a preset. */
export type CalculationProfileId = CalculationPresetId

export interface CalculationPreset {
  readonly id: CalculationPresetId
  readonly version: string
  /** The preset's own name. Feature labels are derived from the settings. */
  readonly label: string
  /** Settings for the default sunrise mode (`precise`). */
  readonly settings: CalculationSettings
  /**
   * The sunrise-definition axis value for each input `sunriseMode` this preset
   * accepts. A mode absent here is a validation error for the preset.
   */
  readonly sunriseByMode: Readonly<Partial<Record<SunriseMode, SunriseDefinition>>>
  /** Stable provenance strings, not a mutable display description. */
  readonly formulaSources: readonly string[]
}
/** Legacy name kept for existing imports. */
export type CalculationProfile = CalculationPreset

function freezeSettings(settings: CalculationSettings): CalculationSettings {
  return Object.freeze({ ...settings, ayanamsa: Object.freeze({ ...settings.ayanamsa }) })
}

const DRIK_LAHIRI_SETTINGS: CalculationSettings = freezeSettings({
  planetaryModel: 'drik',
  ayanamsa: { id: 'lahiri', adjustmentArcseconds: 0 },
  nodeModel: 'true',
  houseSystem: 'whole_sign',
  sunrise: 'precise_swiss',
  vimshottariYearBasis: 'gregorian_mean',
})

const SSS_MAKARANDA_SETTINGS: CalculationSettings = freezeSettings({
  planetaryModel: 'sss_makaranda',
  ayanamsa: { id: 'sss', adjustmentArcseconds: 0 },
  nodeModel: 'mean',
  houseSystem: 'whole_sign',
  sunrise: 'sss_disc_centre',
  vimshottariYearBasis: 'true_sidereal_solar_revolution',
})

export const DRIK_LAHIRI_V1: CalculationPreset = Object.freeze({
  id: 'drik_lahiri_v1',
  version: '1.0.0',
  label: 'Drik — Lahiri',
  settings: DRIK_LAHIRI_SETTINGS,
  sunriseByMode: Object.freeze({ precise: 'precise_swiss', jhora: 'jhora_6am' } as const),
  formulaSources: Object.freeze(['Swiss Ephemeris', 'Lahiri ayanamsa']),
})

export const SURYA_SIDDHANTA_MAKARANDA_V1: CalculationPreset = Object.freeze({
  id: 'surya_siddhanta_makaranda_v1',
  version: '1.0.0',
  label: 'Sri Surya Siddhanta — Generalized Makaranda',
  settings: SSS_MAKARANDA_SETTINGS,
  // The legacy JHora 06:00 convention is not an SSS sunrise (requirements 2.7).
  sunriseByMode: Object.freeze({ precise: 'sss_disc_centre' } as const),
  formulaSources: Object.freeze([
    'JHora 8.0 Sri Surya Siddhanta — generalized Makaranda version (jhora-8.0-sss-formula-memo-2026-11-22)',
    'Sri Surya Siddhanta ayanamsa, ±27° libration (memo §6), no adjustment',
  ]),
})

export const DEFAULT_CALCULATION_PROFILE_ID: CalculationPresetId = 'drik_lahiri_v1'

const PRESETS: Readonly<Record<CalculationPresetId, CalculationPreset>> = Object.freeze({
  drik_lahiri_v1: DRIK_LAHIRI_V1,
  surya_siddhanta_makaranda_v1: SURYA_SIDDHANTA_MAKARANDA_V1,
})

export const CALCULATION_PRESETS: readonly CalculationPreset[] = Object.freeze(Object.values(PRESETS))

// ─── Supported combinations ─────────────────────────────────────────

/**
 * Exactly the two presets, in both Drik sunrise modes. The settings phase
 * extends this list under the admission rule; derived modules never change.
 */
export const SUPPORTED_CALCULATION_SETTINGS: readonly CalculationSettings[] = Object.freeze([
  DRIK_LAHIRI_SETTINGS,
  freezeSettings({ ...DRIK_LAHIRI_SETTINGS, sunrise: 'jhora_6am' }),
  SSS_MAKARANDA_SETTINGS,
])

// ─── Errors ─────────────────────────────────────────────────────────

export type CalculationValidationCode =
  | 'CALCULATION_PROFILE_INVALID'
  | 'CALCULATION_SETTINGS_UNSUPPORTED'
  | 'CALCULATION_RANGE_INVALID'
  | 'CALCULATION_LATITUDE_UNSUPPORTED'

/**
 * Raised when a runtime profile/settings value is missing, malformed, not on the
 * supported list, or violates an input rule. Routes map it to HTTP 400.
 */
export class CalculationProfileValidationError extends Error {
  readonly code: CalculationValidationCode
  readonly calculationProfile: unknown
  /** The settings axis at fault, when one is identifiable. */
  readonly axis?: CalculationSettingsAxis

  constructor(
    calculationProfile: unknown,
    message?: string,
    options: { code?: CalculationValidationCode; axis?: CalculationSettingsAxis } = {}
  ) {
    super(message ?? `Unknown calculation profile: ${String(calculationProfile)}`)
    this.name = 'CalculationProfileValidationError'
    this.code = options.code ?? 'CALCULATION_PROFILE_INVALID'
    this.calculationProfile = calculationProfile
    if (options.axis) this.axis = options.axis
  }
}

/** A settings record that is malformed or not on the supported list. */
export class CalculationSettingsValidationError extends CalculationProfileValidationError {
  constructor(axis: CalculationSettingsAxis, message: string, calculationProfile: unknown = null) {
    super(calculationProfile, message, { code: 'CALCULATION_SETTINGS_UNSUPPORTED', axis })
    this.name = 'CalculationSettingsValidationError'
  }
}

/** Raised when a known preset's planetary model is not registered. */
export class CalculationProfileUnavailableError extends Error {
  readonly code = 'CALCULATION_PROFILE_UNAVAILABLE'
  readonly calculationProfile: CalculationPresetId | null

  constructor(calculationProfile: CalculationPresetId | null, message?: string) {
    super(message ?? `Calculation profile ${String(calculationProfile)} is not available yet.`)
    this.name = 'CalculationProfileUnavailableError'
    this.calculationProfile = calculationProfile
  }
}

/**
 * Prevents a computation under settings without a defined persisted identity
 * from reaching legacy Drik deduplication. Task 6 replaces this boundary with
 * persisted settings provenance and settings-aware canonical identities.
 */
export class CalculationProfilePersistenceUnavailableError extends Error {
  readonly code = 'CALCULATION_PROFILE_PERSISTENCE_UNAVAILABLE'
  readonly calculationProfile: CalculationPresetId | null

  constructor(calculationProfile: CalculationPresetId | null) {
    super(
      `Calculation profile ${String(calculationProfile)} cannot be persisted until profile-safe chart identity and provenance are available.`
    )
    this.name = 'CalculationProfilePersistenceUnavailableError'
    this.calculationProfile = calculationProfile
  }
}

// ─── Resolution ─────────────────────────────────────────────────────

export function isCalculationProfileId(value: unknown): value is CalculationPresetId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(PRESETS, value)
}

/** Resolve an untyped preset ID without allowing an accidental Drik fallback. */
export function resolveCalculationProfile(
  id: unknown = DEFAULT_CALCULATION_PROFILE_ID
): CalculationPreset {
  if (!isCalculationProfileId(id)) {
    throw new CalculationProfileValidationError(id)
  }
  return PRESETS[id]
}
export const resolveCalculationPreset = resolveCalculationProfile

export function calculationSettingsEqual(a: CalculationSettings, b: CalculationSettings): boolean {
  return (
    a.planetaryModel === b.planetaryModel &&
    a.ayanamsa.id === b.ayanamsa.id &&
    a.ayanamsa.adjustmentArcseconds === b.ayanamsa.adjustmentArcseconds &&
    a.nodeModel === b.nodeModel &&
    a.houseSystem === b.houseSystem &&
    a.sunrise === b.sunrise &&
    a.vimshottariYearBasis === b.vimshottariYearBasis
  )
}

const AXIS_ORDER: ReadonlyArray<{
  axis: CalculationSettingsAxis
  value: (s: CalculationSettings) => unknown
}> = [
  { axis: 'planetaryModel', value: (s) => s.planetaryModel },
  { axis: 'ayanamsa', value: (s) => s.ayanamsa.id },
  { axis: 'ayanamsa.adjustmentArcseconds', value: (s) => s.ayanamsa.adjustmentArcseconds },
  { axis: 'nodeModel', value: (s) => s.nodeModel },
  { axis: 'houseSystem', value: (s) => s.houseSystem },
  { axis: 'sunrise', value: (s) => s.sunrise },
  { axis: 'vimshottariYearBasis', value: (s) => s.vimshottariYearBasis },
]

/**
 * Throws a typed validation error naming the first axis (in a fixed order) at
 * which `settings` leaves every supported combination.
 */
export function assertSupportedSettings(
  settings: CalculationSettings,
  calculationProfile: unknown = null
): void {
  let candidates = SUPPORTED_CALCULATION_SETTINGS
  for (const { axis, value } of AXIS_ORDER) {
    const remaining = candidates.filter((candidate) => value(candidate) === value(settings))
    if (remaining.length === 0) {
      throw new CalculationSettingsValidationError(
        axis,
        `Unsupported calculation settings: ${axis} = ${JSON.stringify(value(settings))} is not supported with the other selected settings.`,
        calculationProfile
      )
    }
    candidates = remaining
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function closedValue<K extends keyof typeof AXIS_VALUES>(
  axis: K,
  value: unknown
): (typeof AXIS_VALUES)[K][number] {
  const allowed = AXIS_VALUES[axis] as readonly unknown[]
  if (!allowed.includes(value)) {
    throw new CalculationSettingsValidationError(axis, `Unknown ${axis}: ${JSON.stringify(value)}`)
  }
  return value as (typeof AXIS_VALUES)[K][number]
}

/**
 * Validate an untyped settings record (closed schema) and check it against the
 * supported list. Returns a frozen copy.
 */
export function parseCalculationSettings(value: unknown): CalculationSettings {
  if (!isRecord(value)) {
    throw new CalculationSettingsValidationError('planetaryModel', 'Calculation settings must be an object.')
  }
  const allowedKeys = new Set(['planetaryModel', 'ayanamsa', 'nodeModel', 'houseSystem', 'sunrise', 'vimshottariYearBasis'])
  for (const key of Object.keys(value)) {
    if (!allowedKeys.has(key)) {
      throw new CalculationSettingsValidationError('planetaryModel', `Unknown calculation settings field: ${key}`)
    }
  }
  if (!isRecord(value.ayanamsa)) {
    throw new CalculationSettingsValidationError('ayanamsa', 'ayanamsa must be { id, adjustmentArcseconds }.')
  }
  const adjustment = value.ayanamsa.adjustmentArcseconds
  if (typeof adjustment !== 'number' || !Number.isFinite(adjustment)) {
    throw new CalculationSettingsValidationError(
      'ayanamsa.adjustmentArcseconds',
      'ayanamsa.adjustmentArcseconds must be a finite number.'
    )
  }
  const settings = freezeSettings({
    planetaryModel: closedValue('planetaryModel', value.planetaryModel),
    ayanamsa: { id: closedValue('ayanamsa', value.ayanamsa.id), adjustmentArcseconds: adjustment },
    nodeModel: closedValue('nodeModel', value.nodeModel),
    houseSystem: closedValue('houseSystem', value.houseSystem),
    sunrise: closedValue('sunrise', value.sunrise),
    vimshottariYearBasis: closedValue('vimshottariYearBasis', value.vimshottariYearBasis),
  })
  assertSupportedSettings(settings)
  return settings
}

export interface ResolvedCalculation {
  /** The preset used, or null for a custom (settings-phase) combination. */
  readonly preset: CalculationPreset | null
  readonly settings: CalculationSettings
}

/**
 * Resolve a preset ID and input sunrise mode into a validated settings record.
 * The preset's `sunriseByMode` table, not an ID comparison, decides whether the
 * sunrise mode is accepted.
 */
export function resolveCalculationSettings(input: {
  calculationProfile?: unknown
  sunriseMode?: SunriseMode
}): ResolvedCalculation {
  const preset = resolveCalculationProfile(input.calculationProfile)
  const mode = input.sunriseMode ?? 'precise'
  const sunrise = preset.sunriseByMode[mode]
  if (!sunrise) {
    throw new CalculationSettingsValidationError(
      'sunrise',
      `${preset.label} does not accept sunriseMode "${mode}"; it has its own sunrise rule.`,
      preset.id
    )
  }
  const settings = sunrise === preset.settings.sunrise
    ? preset.settings
    : freezeSettings({ ...preset.settings, sunrise })
  assertSupportedSettings(settings, preset.id)
  return Object.freeze({ preset, settings })
}

/** The preset whose settings record equals `settings` in some sunrise mode, if any. */
export function presetForSettings(settings: CalculationSettings): CalculationPreset | null {
  for (const preset of CALCULATION_PRESETS) {
    for (const sunrise of Object.values(preset.sunriseByMode)) {
      if (sunrise && calculationSettingsEqual({ ...preset.settings, sunrise }, settings)) return preset
    }
  }
  return null
}

/**
 * Settings whose persisted identity is defined today: the Drik settings, which
 * keep the exact pre-migration compute-hash payload (requirements 6.2). Every
 * other settings record waits for Task 6's settings-aware identity.
 */
export function hasLegacyPersistedIdentity(settings: CalculationSettings): boolean {
  return Object.values(DRIK_LAHIRI_V1.sunriseByMode).some(
    (sunrise) => sunrise !== undefined && calculationSettingsEqual({ ...DRIK_LAHIRI_V1.settings, sunrise }, settings)
  )
}

// ─── Labels (derived from settings, never from a preset ID) ─────────

const PLANETARY_MODEL_LABELS: Readonly<Record<PlanetaryModelId, string>> = Object.freeze({
  drik: 'Drik (Swiss Ephemeris)',
  sss_makaranda: 'Sri Surya Siddhanta — Generalized Makaranda',
})
const AYANAMSA_LABELS: Readonly<Record<AyanamsaId, string>> = Object.freeze({
  lahiri: 'Lahiri',
  sss: 'Sri Surya Siddhanta',
})
const YEAR_BASIS_LABELS: Readonly<Record<VimshottariYearBasis, string>> = Object.freeze({
  gregorian_mean: 'Gregorian mean year (365.2425 days)',
  true_sidereal_solar_revolution: 'True sidereal solar years',
})

export interface CalculationLabels {
  readonly system: string
  readonly ayanamsa: string
  readonly vimshottariYearBasis: string
}

export function describeCalculationSettings(settings: CalculationSettings): CalculationLabels {
  const adjustment = settings.ayanamsa.adjustmentArcseconds
  return Object.freeze({
    system: PLANETARY_MODEL_LABELS[settings.planetaryModel],
    ayanamsa: adjustment === 0
      ? AYANAMSA_LABELS[settings.ayanamsa.id]
      : `${AYANAMSA_LABELS[settings.ayanamsa.id]} (${adjustment >= 0 ? '+' : ''}${adjustment}″)`,
    vimshottariYearBasis: YEAR_BASIS_LABELS[settings.vimshottariYearBasis],
  })
}

// ─── Snapshot ───────────────────────────────────────────────────────

/**
 * The reproduction record carried by a computed chart: settings, preset (if
 * any) and component versions. Not serialized or hashed here; settings-aware
 * persistence is Task 6.
 */
export interface CalculationSettingsSnapshot {
  readonly preset: CalculationPresetId | null
  readonly presetVersion: string | null
  readonly settings: CalculationSettings
  readonly componentVersions: Readonly<Record<string, string>>
  readonly formulaSources: readonly string[]
}

export function calculationSettingsSnapshot(
  resolved: ResolvedCalculation | CalculationPreset,
  componentVersions: Readonly<Record<string, string>> = {}
): CalculationSettingsSnapshot {
  const { preset, settings } = 'settings' in resolved && 'id' in resolved
    ? { preset: resolved, settings: resolved.settings }
    : resolved
  return Object.freeze({
    preset: preset?.id ?? null,
    presetVersion: preset?.version ?? null,
    settings,
    componentVersions: Object.freeze({ ...componentVersions }),
    formulaSources: preset?.formulaSources ?? Object.freeze([]),
  })
}

// ─── Feature capability errors ──────────────────────────────────────

/** Features that consult the bound model's capabilities before computing. */
export type CalculationFeature =
  | 'natal_chart'
  | 'vimshottari'
  | 'vimshottari_subperiods'
  | 'chara_dasha'
  | 'varshaphal'
  | 'gochar_range'
  | 'timeline'
  | 'duration_analysis'

export type CalculationFeatureUnsupportedCode =
  | 'PROFILE_TEMPORAL_CONVENTION_UNRESOLVED'
  | 'PROFILE_FRACTIONAL_DASHA_UNVALIDATED'
  | 'PROFILE_FEATURE_UNSUPPORTED'

/**
 * A known, supported settings record whose model does not (yet) support a
 * feature. Routes return HTTP 422 with `code`, `feature` and
 * `calculationProfile`; MCP tools return a structured unsupported result.
 * Never a Drik-derived value (requirements 1.10).
 */
export class CalculationFeatureUnsupportedError extends Error {
  readonly code: CalculationFeatureUnsupportedCode
  readonly feature: CalculationFeature
  readonly calculationProfile: CalculationPresetId | null
  readonly settings: CalculationSettings

  constructor(
    feature: CalculationFeature,
    code: CalculationFeatureUnsupportedCode,
    settings: CalculationSettings,
    message: string
  ) {
    super(message)
    this.name = 'CalculationFeatureUnsupportedError'
    this.code = code
    this.feature = feature
    this.settings = settings
    this.calculationProfile = presetForSettings(settings)?.id ?? null
  }

  /** The JSON body shared by every route's 422 response. */
  toResponseBody(): {
    error: string
    code: CalculationFeatureUnsupportedCode
    feature: CalculationFeature
    calculationProfile: CalculationPresetId | null
  } {
    return {
      error: this.message,
      code: this.code,
      feature: this.feature,
      calculationProfile: this.calculationProfile,
    }
  }
}
