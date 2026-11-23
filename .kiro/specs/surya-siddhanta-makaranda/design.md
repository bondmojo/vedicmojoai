# Design: Sri Surya Siddhanta — Generalized Makaranda Profile

**Status:** Approved design target. Revised 2026-11-22 to follow JHora 8.0's
traced behaviour, as set out in
[`jhora-8.0-sss-formula-memo-2026-11-22.md`](../../../docs/reference/surya-siddhanta-makaranda/jhora-8.0-sss-formula-memo-2026-11-22.md),
the authoritative formula source, and
[`sss-implementation-review-2026-11-22.md`](../../../docs/reference/surya-siddhanta-makaranda/sss-implementation-review-2026-11-22.md).
The profile contracts, provider boundary and fixtures exist. **2026-11-23:** the
SSS model, sunrise-based points and true-sidereal-year Vimshottari (Tasks
3.0–5) are implemented; see `docs/computation_sss_makaranda.md` for results and
reported gaps. Persistence, transits/Duration Analysis and UI (Tasks 6–8) remain.

**Revised 2026-11-23** after a spec review against `jhora.exe`, and for a
multi-system design (requirements, "Spec review and multi-system design"):
- settings axes and presets replace fixed profile bundles;
- planetary models are bound to an observer;
- sunrise and sunset come from JHora's event search;
- special lagnas, Pranapada, Gulika, Mandi and Bhrigu Bindu use new
  model-neutral functions;
- route guards ship with the SSS model;
- Drik output is unchanged.

## Design Goals

1. Add a standalone SSS/Makaranda computational foundation without regressing the
   existing Swiss/Drik/Lahiri engine.
2. Make every persisted chart reproducible from an explicit, versioned profile.
3. Keep classical calculation logic pure, testable, and independent of app, DB,
   LLM, and JHora runtime code.
4. Deliver the high-risk natal foundation first; thread the selected profile through
   transits, persistence, pipeline, and UI in deliberate subsequent steps.

## Calculation Settings and Presets

VedicMojoAI will support several systems (Lahiri, KP, SSS and more) and several
ayanamsas. A chart's calculation is therefore a **settings record** of
independent axes. A **preset** is a named, versioned settings record. The two
existing profile IDs become presets with unchanged meaning:

```ts
const SURYA_SIDDHANTA_MAKARANDA_V1: CalculationPreset = {
  id: 'surya_siddhanta_makaranda_v1',
  version: '1.0.0',
  label: 'Sri Surya Siddhanta — Generalized Makaranda',
  settings: {
    planetaryModel: 'sss_makaranda',
    ayanamsa: { id: 'sss', adjustmentArcseconds: 0 },
    nodeModel: 'mean',
    houseSystem: 'whole_sign',
    sunrise: 'sss_disc_centre',          // memo §7 inside the Lagna, §11.1 events
    vimshottariYearBasis: 'true_sidereal_solar_revolution',
  },
}
// drik_lahiri_v1 = { drik, lahiri ± 0, true node, whole_sign,
//                    precise_swiss | jhora_6am (from sunriseMode), gregorian_mean }
```

Vimshottari's seed (Moon, D1, Krittika → Sun, zodiacal, forward) is the same in
both presets and is not an axis yet.

- **Supported combinations.** A settings record is accepted only if it is on an
  explicit list; anything else fails with a typed validation error naming the
  axis. This feature lists exactly the two presets. The settings phase adds
  combinations (for example Drik + SSS ayanamsa, Drik + Raman) without touching
  the derived modules. A combination or axis value joins the list only under the
  admission rule in requirements 1.8:
  - its rules are traced from `jhora.exe` into a dated memo;
  - JHora output is captured as fixtures for at least two charts;
  - tests reproduce those fixtures within tolerance;
  - every existing preset's regression tests stay unchanged.
- **Stored with each chart:** the settings record, each component's version,
  the preset ID if one was used, and formula-source identifiers. That snapshot,
  not a UI label, is the reproduction contract.
- **No identity checks.** Code never branches on `preset.id === …`. It reads the
  settings axes and the components' declared capabilities.

## Architecture

```mermaid
flowchart LR
  Input["Birth input\n(fractional seconds + settings or preset)"] --> Resolver["resolveCalculationSettings\n(validate against supported list)"]
  Resolver --> Bind["bind(model, ayanamsa, observer)"]
  Bind --> Drik["Drik model\n(existing Swiss path, extracted)"]
  Bind --> SSS["SSS Makaranda model\n(new standalone formulas)"]
  Drik --> Foundation["Settings-consistent natal foundation"]
  SSS --> Foundation
  DrikSunrise["Swiss precise / 06:00 sunrise\n(Drik only)"] --> Foundation
  SSSSunrise["SSS sunrise/sunset events\n(model-owned, memo §11.1)"] --> Foundation
  Foundation --> Derived["Vargas · balas · yoga · dashas\ntransits · Gochar"]
  Derived --> Persist["UnifiedChart + settings snapshot\nsettings-scoped hash/cache"]
  Persist --> Pipeline["AI analysis + Duration Analysis\nsettings-labelled prompts/results"]
```

### Engine boundaries

```text
engine/compute/
  profiles.ts                         settings axes, presets, supported-combination list
  astronomy/
    types.ts                          pure model, ayanamsa and observer contracts
    index.ts                          resolve settings → bind model + ayanamsa + observer
    drikLahiri.ts                     extracted existing Swiss calls (Drik model)
    ayanamsas.ts                      ayanamsa registry (Lahiri, SSS; more later)
    suryaSiddhantaMakaranda.ts        standalone SSS/Makaranda model (memo §2–§8)
    sssEvents.ts                      SSS sunrise/sunset event search (memo §11.1)
    trueSiderealSolarYear.ts          JHora year-type-3 search (memo §9)
    eventSearch.ts                    JHora's shared bracket search (memo §9, §11.1)
    julianDay.ts                      pure TypeScript julday/revjul (memo §1)
  sunrisePoints.ts                    model-neutral special lagnas, Pranapada,
                                      Gulika/Mandi, Bhrigu Bindu (memo §11.2)
  planets.ts                          Drik compatibility façade / sunrise boundary only
  index.ts                            resolves settings once; orchestrates derived modules
```

`getSignName` and other pure helpers move out of `planets.ts` into a pure
module, so that importing them no longer loads the native Swiss module.

`suryaSiddhantaMakaranda.ts` and its civil-time/JD helpers MUST be pure TypeScript
modules. They may consume a normalized UTC instant and observer coordinates. They
have no native ephemeris, DB, UI, network or LLM dependency, and that includes the
native `swe_julday`. The memo §1 `julday`/`revjul` formulas are reimplemented in
TypeScript so the Julian Day matches JHora's bit for bit.

They implement the formula memo exactly, in its stated operation order:
- §2: day count and desantara.
- §3: mean places, bija, apogees and anomalies.
- §4: Sun, Moon and four-step planet corrections; śīghra retrograde limits.
- §5: equation of time and apparent day count.
- §6: SSS ayanamsa and the mixing rule.
- §7: SSS sunrise.
- §8: Lagna.

Nodes: Ketu = node and Rahu = node + 180°. Both are retrograde with a negative
uniform model speed. Planet speeds are a central-difference derivative of the
model, because JHora reports none. The model itself returns each body's
retrograde flag from the śīghra limits (memo §4). Transits, Gochar and every
other consumer use that flag and never the sign of the speed.

**Model and ayanamsa.** Conceptually, a model produces sayana-equivalent
longitudes, and sidereal = sayana − active ayanamsa. Each model applies this
in its own exact operation order, because bit-exactness depends on it:
- **SSS:** `value + (f(x′) − activeAyanamsa(x′))`, adding the difference, as
  memo §6 says. With the SSS ayanamsa the difference is exactly 0. The active
  ayanamsa also feeds the §5 equation of time, so the bound ayanamsa is an
  input to the model, not a post-processing step.
- **Drik + Lahiri** keeps today's Swiss sidereal-mode calls bit for bit.

**Observer.** A model is always bound to an observer (latitude, east longitude,
time zone) before it is evaluated. SSS values move with the observer's east
longitude (memo §2), so there is no location-free SSS evaluation. The Drik
model ignores the observer for planets, which keeps its output unchanged.

`drikLahiri.ts` isolates the current `swisseph-v2` setup so all calls that now set
`SE_SIDM_LAHIRI` in `planets.ts`, `transits.ts`, and `gochar.ts` become explicit
provider calls. This is a refactor, not a change in Drik output.

## Core Types

```ts
// Settings axes: closed unions, extended one value at a time.
export type PlanetaryModelId = 'drik' | 'sss_makaranda'
export type AyanamsaId = 'lahiri' | 'sss'           // later: 'raman' | 'kp' | 'true_chitra' | …
export type NodeModel = 'true' | 'mean'
export type HouseSystemId = 'whole_sign'             // later: 'placidus' (KP), 'sss'
export type SunriseDefinition = 'precise_swiss' | 'jhora_6am' | 'sss_disc_centre'
export type VimshottariYearBasis =
  | 'gregorian_mean'                  // 365.2425 d, today's Drik rule (not a JHora type)
  | 'true_sidereal_solar_revolution'  // JHora year type 3 (memo §9)
  // later, JHora's other year types: 'mean_tropical' (0, 365.24219 d), 'savana_360' (1),
  // 'custom' (2), 'lunar_354' (4, 354.36708 d), 'mean_sidereal' (6, 365.256364 d),
  // 'true_tropical' (7, search against the Spica-fixed ayanamsa)

export interface CalculationSettings {
  planetaryModel: PlanetaryModelId
  ayanamsa: { id: AyanamsaId; adjustmentArcseconds: number }
  nodeModel: NodeModel
  houseSystem: HouseSystemId
  sunrise: SunriseDefinition
  vimshottariYearBasis: VimshottariYearBasis
}

export type CalculationPresetId = 'drik_lahiri_v1' | 'surya_siddhanta_makaranda_v1'

export interface CalculationPreset {
  id: CalculationPresetId
  version: string
  label: string
  settings: CalculationSettings
}

export interface Observer {
  latitude: number
  eastLongitude: number
  timezoneHoursEast: number
}

/** What a bound model can do. Features gate on this, never on a preset ID. */
export interface ModelCapabilities {
  retrogradeRule: 'speed_sign' | 'sss_shighra_limit'
  speeds: 'ephemeris' | 'numeric_derivative'
  sunriseEvents: 'swiss_rise' | 'sss_event_search'
  vimshottariYearBases: readonly VimshottariYearBasis[]
  charaDasha: boolean
  varshaphal: boolean
  houseCusps: false                                  // whole sign only for now
}

/** One settings record + one observer. Every evaluation goes through this. */
export interface BoundAstronomy {
  readonly settings: CalculationSettings
  readonly observer: Observer
  readonly capabilities: ModelCapabilities
  julianDayFromCivil(input: BirthInput): number      // memo §1 julday for SSS
  ayanamsaAt(julianDayUt: number): number
  ascendantAt(julianDayUt: number): Ascendant
  planetsAt(julianDayUt: number, lagnaSignNumber: number): PlanetPosition[]
  longitudeAt(julianDayUt: number, body: Graha): LongitudeSample  // includes retrograde
  /** Sunrise, sunset and next sunrise around an instant (SSS: memo §11.1). */
  dayEvents(julianDayUt: number): { sunrise: number; sunset: number; nextSunrise: number }
}

export interface PlanetaryModel {
  readonly id: PlanetaryModelId
  readonly version: string
  bind(settings: CalculationSettings, observer: Observer): BoundAstronomy
}
```

The existing `AstronomyProvider` is adapted to this shape. Its location-free
`getAyanamsa(jd)` and `longitudeAt(jd, body)` cannot express SSS values, so
every caller moves to a `BoundAstronomy`. For Drik the adapter returns the same
numbers as today.

```ts
export interface BirthInstant {
  date: string                 // local civil YYYY-MM-DD
  time: string                 // accepts HH:MM:SS[.sss...]
  timezoneHoursEast: number
  latitude: number
  longitude: number
}
```

The existing `BirthInput` is extended in a backward-compatible manner: whole-second
inputs remain valid, while fractional seconds are accepted by every route/form/MCP
schema and carried through UTC/JD conversion, identity hashing, and Dasha seed
construction without `Date.UTC` integer-second truncation.

## Calculation Sequence

1. Parse and validate the birth instant, including fractional seconds.
2. Resolve the settings (from a preset ID or a settings record) and check them
   against the supported-combination list, the birth range and the latitude
   limit.
3. Bind the planetary model to the settings and the birth observer.
4. Convert local civil time to UT/JD with the bound model (memo §1 `julday` for
   SSS). Timezone/DST resolution remains a caller responsibility exactly as it
   is today.
5. Ask the bound model for ayanamsa, Lagna, graha positions with retrograde
   flags, and the day's sunrise/sunset events.
6. For SSS/Makaranda, take Ketu = the SSS node value and Rahu = node + 180°
   (memo §4).
7. Run the derived modules on the resulting positions. Sunrise-based points go
   through `sunrisePoints.ts` when the model's capabilities say so; otherwise
   the existing Drik formulas run unchanged.
8. Compute Vimshottari through the year-basis strategy named in the settings.
9. Persist all results together with the settings snapshot.

## Sunrise and Special Lagnas

**Superseded 2026-11-22.** The earlier decision to keep the Swiss precise sunrise
for SSS was wrong for JHora. JHora 8.0 computes its own **SSS siddhantic
sunrise** (memo §7):
- the SSS Sun's centre, with no refraction;
- declination asin(sin 24° · sin(SSS Sun + SSS ayanamsa));
- 6h ± cara in local apparent time, iterated.

That sunrise drives the Lagna (memo §8). With the Swiss sunrise, Bhava and Hora
Lagna come out 24′–55′ away from the fixtures.

**Revised again 2026-11-23.** The §7 sunrise is used only inside the Lagna
machinery. The sunrise and sunset **instants** used everywhere else come from
JHora's **event search** (memo §11.1):
- Sunrise: the UT instant at which the SSS Lagna reaches the SSS Sun.
- Sunset: the instant it reaches the Sun + 180°.
- It is the same bracket search as the §9 dasha search, so `eventSearch.ts`
  serves both.
- With these instants, the elapsed time to the birth is plain clock time.

```text
Drik:  sunrise instant → Swiss rise helper (precise) or 06:00 (jhora)        [unchanged]
       sunset          → today's approximations                              [unchanged]
       Sun at sunrise  → Drik longitudeAt()
SSS:   sunrise/sunset  → BoundAstronomy.dayEvents() = event search            (memo §11.1)
       Sun at sunrise  → SSS Sun (full chain) at the sunrise instant
```

`engine/compute/sunrise.ts` keeps the Drik behaviour unchanged. For SSS it asks
the bound model and makes no Swiss calls at all.

**Sunrise-based points** (memo §11.2) are computed in `sunrisePoints.ts` by
model-neutral functions:
- **Inputs:** the day events, the Sun at sunrise, the natal Sun, the Moon, Rahu,
  and a "Lagna at instant" function from the bound model.
- **Bhava, Hora and Ghati Lagna:** `S + 15°·e`, `S + 30°·e`, `S + 75°·e`.
- **Pranapada:** natal Sun + `300°·e` + 0°, 240° or 120° for a movable, fixed or
  dual sign.
- **Gulika and Mandi:** the Lagna at the start and at the middle of Saturn's
  eighth of the day or night.
- **Bhrigu Bindu:** `Rahu + N(Moon − Rahu)/2`.
- **Indu and Varnada Lagna:** the sign from their usual rules, with the Moon's
  degree within the sign (Indu) and the Lagna's (Varnada). Shown on one chart
  (memo §11.2).
- **Kunda Lagna:** unsupported for SSS, with a stated reason.
- **Who uses them:** SSS uses these functions. Drik keeps its existing formulas
  (requirements 1.4); the Drik review can switch it over once Drik JHora
  captures confirm the rules.

Other rules:
- **Anchor:** the sunrise event before the birth. For a pre-sunrise birth that is
  the previous day's sunrise.
- **Precision:** `eventSearch.ts` follows memo §11.1 exactly:
  - sunrise backward from the birth, then sunset and the next sunrise
    forward from the previous result;
  - 2-hour scan steps;
  - the §9 refinement with a 1/15-second bracket, taking the later end;
  - a round trip through local date and time.

  JHora's result lands a few milliseconds after the exact root. Only this
  emulation reproduces the sunrise-based points within **0.01″**; an exact root
  finder misses Vighati Lagna and Pranapada by about 2″.
- **Latitude:** |φ| < 66° (requirements 2.1). Inside that range JHora's
  900-pala branch and its undefined case cannot occur, so there is no
  `SunriseUnavailableError`.
- **Loop caps:** the §7 sunrise loop, the §8 Lagna loop and the event search
  each have an iteration cap and raise a typed error when it is reached.
- **Invalid inputs:** `sunriseMode: 'jhora'` remains invalid for SSS. A negative
  elapsed-sunrise value is an invariant failure, not a value to normalize by
  adding 24 hours.

The legacy Drik `jhora` path remains distinct: it explicitly anchors to the most
recent local 06:00 at or before birth. This retains the existing correct treatment
of pre-06:00 births without relying on the SSS invariant or a generic `+24h`
recovery branch.

## Vimshottari Design

`computeVimshottari()` gains a calculation-year strategy argument rather than a
module-global year constant. The SSS strategy receives the SSS provider and maps a
continuous Dasha-year count to UTC by solving an unwrapped SSS-Sun sidereal
longitude target: every 1.0 Dasha year advances the Sun by exactly 360°.

```ts
interface DashaYearContext {
  birthJulianDayUt: number          // the seed is always the birth instant
  natalSun: number                  // SSS Sun at birth, full chain
  astronomy: BoundAstronomy         // carries the birth observer and time zone
}

interface DashaYearStrategy {
  instantAtDashaYears(context: DashaYearContext, signedYearsFromBirth: number): JulianDayUt
}

// SSS: JHora year type 3, "Using true sidereal solar years" (memo §9):
//   target = natalSssSun + 360 * signedDashaYearsFromSeed
//   start  = (seed + years * 365.24219) + 30, stored and read back through
//            revjul/julday as local time
//   step back 10 days until d(t) = (SssSunFullChain(t) − target) mod 360
//            straddles 0 (below 120 → above 240)
//   refine:  linear interpolation x0; probes at (prev − x0)/k + x0 and
//            (cur − x0)/k + x0 for k = 1024, then 16; else bisection
//   stop:    when the bracket is ≤ 1 s
//   return:  the LATER bracket end
```

`SssSunFullChain(t)` evaluates the SSS Sun at instant `t` through the full chain:
§2 day count, then §5 apparent day count with the ayanamsa at `t`, then §4. A
plain day-count Sun, or a natal ayanamsa held fixed, puts dates minutes off.

Each boundary is an independent search from the birth instant, with the target
`natalSun + 360° × years`. The search runs with the chart's observer and time
zone (memo §2, §9). The balance of the first dasha comes from the shared
`locateInNakshatra()`.

The search reproduces JHora's displayed boundaries within ±2 s. JHora's own
result lies 0–1 s after the exact root, so an exact sub-second root finder would
*not* match JHora as closely. Negative targets, which come before the birth
Mahadasha, use the same search. Dasha years are never converted to days with a
constant. Generic Dasha ratios and the 120-year structure are unchanged; only the
mapping from proportional Dasha years to instants changes.

The JHora configuration is:

```text
Moon / Janma Tara → Rasi (D1) → Krittika allocated to Sun
zodiacal (not antizodiacal), antardasha starts from the running lord and proceeds forward
true sidereal solar years
```

## Persistence and Identity

The eventual Prisma migration adds the following `UnifiedChart` provenance fields:

```text
calculationPreset           String?    // preset ID when one was used; null for a custom combination
calculationPresetVersion    String?    // e.g. "1.0.0"
calculationSettings         Json       // the closed settings record + component versions
```

Indexed scalar columns for the commonly filtered axes (`planetaryModel`,
`ayanamsa`) may be added when a list view needs them. The JSON record stays the
source of truth.

The canonical compute identity is intentionally bounded and versioned. It
hashes only the closed, validated settings schema, never an open-ended JSON
snapshot:

```text
drik_lahiri_v1 settings: exact pre-migration canonical payload (legacy compatibility)
any other settings:      sha256(canonicalJson({
  hashSchema: 'compute-v3', birthInput, sunriseMode,
  settings,              // every axis, validated
  componentVersions      // model, ayanamsa and year-basis implementation versions
}))
```

A custom combination and a preset with the same settings hash the same, so
choosing the settings directly or through a preset never creates a duplicate.

`canonicalJson` sorts object keys recursively and uses normalized scalar formatting.
All existing computed records backfill to `drik_lahiri_v1` with a snapshot that
documents Lahiri, true nodes, whole-sign houses, and Gregorian mean Vimshottari
years. No existing position, dasha, cache, report, chart, or hash is recomputed;
the Drik legacy-hash branch preserves deduplication for future default-profile
submissions too.

The legacy `Chart` compatibility hash and `Wave1Cache` derive from the canonical
profile-aware chart identity. A profile change is always a separate `UnifiedChart`;
the existing `existingChartId` update flow continues to be for birth-data corrections
within the same profile only.

## API and UI Design

- Compute, Gochar, timeline, applicable Varshaphal, and MCP birth-input routes
  accept `calculationProfile` (a preset ID), initially defaulting to
  `drik_lahiri_v1`. The settings phase adds an optional `calculationSettings`
  record validated against the supported list. Saved-chart routes always use the
  chart's stored settings instead.
- **Fail-closed guards ship with the SSS model** (requirements 1.10). One shared
  helper, `assertFeatureSupported(settings, feature)`, checks the model's
  capabilities and returns the typed 422. Every route and MCP tool calls it
  before computing:
  - `POST /api/compute`: Vimshottari and Chara Dasha;
  - `POST /api/compute/varshaphal`: Varshaphal, and the route passes the
    settings through instead of dropping them;
  - `POST /api/timeline` and `POST /api/duration-analysis`;
  - saved-chart `POST /api/gochar`;
  - the AI Analysis route's Vimshottari rebuild;
  - the matching MCP tools.
- Generated-chart list/detail responses include the settings, preset ID and a
  label derived from them.
- The generation UI uses a labelled preset selector. The settings phase replaces
  it with per-axis selectors (planetary model, ayanamsa, …) over the supported
  list. Form state holds a settings record from the start, so that change adds
  selectors without restructuring. Choosing other settings while editing a saved
  chart creates a new independent chart after confirmation.
- Every chart-result surface derives its label from the settings. Components must
  not retain text such as “Sidereal (Lahiri Ayanamsa)” as a universal literal.
- Paste input has `external_unspecified` provenance unless its input contract grows a
  validated declared calculation profile in a separately approved feature.
- Matchmaking rejects a pair whose settings or component versions differ (HTTP
  422); it does not create a cross-system compatibility result.
- `ChartInputV1.meta.system` is derived from the profile label/ayanamsa and is no
  longer a global Lahiri literal.

## Transits and Duration Analysis

The initial natal milestone does not expose an SSS chart in a mixed transit view.
Before the SSS profile becomes selectable in the persisted UI, all supported
profile-sensitive compute paths must accept the provider: current transits, degree
Sade Sati, date-ranged Gochar, duration `transitOverlay`, and period scoring.
SSS Varshaphal is explicitly unavailable until its temporal convention is approved.
SSS AD/PD output and Duration Analysis are separately capability-gated until the
provided JHora fractional-boundary fixtures for both levels and both reference
charts have been encoded as passing tests. Before that gate passes, HTTP endpoints return
`422 { code: 'PROFILE_FRACTIONAL_DASHA_UNVALIDATED', feature, calculationProfile }`,
MCP tools return the corresponding structured unsupported result, and UI tabs render
an unavailable state—never an exception or a silently Drik-derived period.

During this gate, `computeVimshottari()` persists an intentionally MD-only SSS
`DashaTree`: every `MahaDasha.antardashas` is `[]`, and
`DashaTree.fractionalDashaStatus` is `'unvalidated'`. The marker is retained by
the mapper and all persistence/retrieval paths. Chart list/detail and natal AI
Analysis remain available, but `chartSummary` omits active AD/PD timing and
states the marker. `get_dasha_tree`, `get_active_dasha`, `/api/timeline`, and
`/api/duration-analysis` check it before calling a slicer, preventing an empty
PD expansion from surfacing as a generic failure.

The analogous initial SSS Chara Dasha and Varshaphal capability state is
`PROFILE_TEMPORAL_CONVENTION_UNRESOLVED`: `/api/compute/varshaphal` responds 422,
`get_chara_dasha` / `compute_varshaphal` MCP tools return a structured unsupported
result, and their UI tabs render unavailable. This makes the intentional deferral
observable without converting it into a route-level 500.

For SSS longitudes, ingress scanning uses repeated pure position evaluations and a
numerical speed/direction estimate. Existing Swiss speed fields remain a Drik-provider
detail; they are not assumed to exist in the SSS formulas. Until an independent SSS
back-test exists, the Duration Analysis scorer returns a visible
`profile_recalibration_pending` status rather than claiming calibrated scores.

Every time-scanning path binds the model to the **chart's birth place**:
- current transits, Sade Sati, Gochar;
- the Duration Analysis `transitOverlay` (requirements 2.10). Today it calls
  `computeTransits` with no provider and a Delhi default. For SSS it must pass
  the bound model. For Drik it keeps today's call until the Drik review.

Retrograde flags in transit and Gochar results come from the bound model, so
SSS uses the śīghra rule. `transits.ts` stops deriving `retrograde` from
`longitudeSpeed < 0` for any model that declares `retrogradeRule:
'sss_shighra_limit'`.

**Shadbala and Bhava Bala** run their existing algorithms on SSS inputs:
- positions, numeric speeds and śīghra flags;
- the SSS sunrise and sunset events instead of sunrise + 12 h.

Their results carry `jhoraVerification: 'unverified'` (requirements 4.6). That
status is shown in the UI, Copy-for-AI and the Wave 1 input.

## Validation Strategy

`docs/reference/surya-siddhanta-makaranda/` contains the user-supplied source
artifacts and a reviewed transcription; its required two-pass human audit is a
release gate. The two fixtures serve different purposes:

| Fixture | Coverage |
|---|---|
| India | fractional-second birth time, historical epoch, Cancer Moon / Saturn balance, Mars-MD Antardashas, and Mars/Saturn Pratyantardashas |
| Mojo | Taurus Lagna near a sign boundary, Revatī Moon, three retrograde grahas, Venus-MD Antardashas, and Venus/Ketu Pratyantardashas |

Automated tests are split into:

1. Pure formula/unit tests for day count, mean node, ayanamsa, corrections, and
   normalization.
2. India/Mojo natal golden tests for the nine grahas and Lagna. Ayanamsa is
   formula-unit-tested and exposed, but lacks a direct numeric oracle until one is
   supplied.
3. Dasha tests at ±2 s:
   - a seeded calendar-mapping test (memo §9 search and lord order);
   - an end-to-end Moon-to-Dasha test over every MD/AD/PD boundary;
   - a negative test proving the fixed `YEAR_DAYS` mapping misses the India
     balance by at least 60 h.

   The AD/PD fixture tests exercise fractional targets that the integer-year MD
   tests cannot distinguish.
4. Provider-isolation tests:
   - an import-graph test for the SSS model modules;
   - spies on the Drik provider and the native bridge, proving an SSS
     computation never calls them, including for sunrise.

   Derived modules may still *load* `swisseph-v2` through shared imports until
   the pure helpers leave `planets.ts`. The rule is that they never call it.
5. Profile-identity integration tests for persistence, caches, and UI/API labels.
6. Sunrise-based point tests at 0.01″ (memo §11.2):
   - India: Bhava and Hora Lagna, Gulika, Mandi;
   - Mojo: Bhava, Hora and Ghati Lagna, Pranapada, Gulika, Mandi.

   Bhrigu Bindu, Dhooma, Vyatipata, Indu, Varnada and Sree are tested at 0.01″.
7. Observer tests (requirements 8.13), fail-closed route tests (8.14), and
   range, latitude and loop-cap tests (8.15).

Screenshot values are displayed to centiseconds of arc, and India stores a
fractional birth second: 00:00:01.002, from `.jhd` h.mm decimal minutes.

| Test | Tolerance | Why |
|---|---|---|
| Natal | 0.01″ | JHora's display precision. The memo reproduces it within 0.005″. |
| Points from SSS values only | 0.01″ | Same arithmetic as the natal values. |
| Sunrise-based points | 0.01″ | Reached only by emulating JHora's sunrise search exactly (memo §11.1); the emulation gives 0.0074″ or better. |
| Dasha boundaries, seeded and end to end | ±2 s | JHora's search returns the later end of a 1-second bracket and displays whole seconds. |
| Fixed-day differential | ≥ 60 h | The Gregorian-mean mapping misses the India balance by about 69.7 hours, so 72 hours would be too tight. |

Even 10⁻⁶° of Moon error moves a 19-year boundary by about 45 s. The end-to-end
tests are only feasible because the traced Moon is accurate to about 10⁻⁸°.

The bundle contains JHora AD and PD expansions for both fixtures. Before their
complete displayed boundaries are encoded as passing oracle tests, SSS persists
the explicit MD-only tree described above. That restriction is independent of
(and stricter than) the later score-calibration gate.

## Error Handling

- Unknown preset ID, or a settings combination not on the supported list →
  `ChartValidationError` / HTTP 400 naming the axis; never fall back to Lahiri.
- SSS with `sunriseMode: 'jhora'` → `ChartValidationError` / HTTP 400. It never
  falls back to 06:00 or to a Swiss sunrise.
- SSS at |φ| ≥ 66° → typed validation error (the SSS Lagna is undefined there).
- Birth outside 1800–2399, or an internal evaluation outside 1650–2549 → typed
  range error naming the range; never use Swiss as an undocumented fallback.
- An SSS sunrise, Lagna or event-search loop that reaches its iteration cap →
  typed error, never a partial value.
- A feature the bound model does not support → typed 422 from
  `assertFeatureSupported`: `PROFILE_TEMPORAL_CONVENTION_UNRESOLVED`,
  `PROFILE_FRACTIONAL_DASHA_UNVALIDATED`, or an unsupported-point reason such as
  Kunda Lagna.
- A fixture mismatch blocks promotion of the SSS profile to UI availability.
- Profile provenance missing from a generated chart blocks profile-sensitive
  analysis/transit requests with a repairable migration error; it does not guess.

## Documentation Impact

The implementation task that first changes behavior updates `Agents.md`, the backend
compute/pipeline skills, `docs/ERD.md`, `docs/HLD.md`, `docs/DFD.md`, `Claude.md`,
`docs/ChartInputV1_schema.md`, the relevant compute documents, and endpoint/MCP
documentation. Until then,
`docs/ROADMAP.md` and this spec truthfully describe the profile as planned.
