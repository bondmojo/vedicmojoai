---
inclusion: auto
---

# VedicMojoAI — Engine & Pipeline Rules

## Pipeline Execution Rules

1. **Pre-analysis always runs first** — deterministic, no LLM. Produces `alerts[]`, `dasha_tree`, `chart_summary`.
2. **Wave 1 runs only on first query** for a chart. Results are cached in `Wave1Cache` (keyed by `chart_hash`).
3. **Waves 2–3 are parallel within wave, sequential across waves.** Only planner-selected agents run.
4. **Wave 4 is strictly sequential:** 4X → 4A → HALT GATE → 4B → 4C.
5. **Critical Error Halt Gate:** If `4A.critical_errors > 0`, pipeline halts. No 4B, no 4C, no report.
6. **Follow-up queries** skip Wave 1 (cached), don't apply `ALWAYS_RUN`, and include a Verification Agent.

## Context Assembly (Token Optimization)

- Every agent gets `chart_summary` (~2KB) — never raw `ChartInputV1` (~30KB).
- Agents receive only relevant upstream deltas, not all accumulated output.
- Agent 4X consolidates all Wave 2/3 output into `fact_summary` (~6KB) before Opus 4C.
- 4C input: `chart_summary` + `fact_summary` + `4A` + `4B` ≈ 15K tokens (not 100K).

## Dasha Computation

- Function: `computeVimshottari(moonLongitudeDeg, birthDatetime)`
- Year constant: `YEAR_DAYS = 365.2425` (defined ONCE in `constants.ts`)
- Self-verification: MDs contiguous; each MD's ADs contiguous and summing to the MD
  duration; MD total = balance + (120 − birth-lord years), ± 1 day
- If verification fails → `DashaIntegrityError` thrown before any LLM agent runs
- Birth MD: ADs/PDs of the full-length MD (begun before birth), clipped at birth —
  may hold fewer than 9 ADs, first AD = the one running at birth
  (`.kiro/specs/vimshottari-birth-mahadasha/`; stored trees: `npm run db:backfill-birth-md`)

## Nakshatra Arithmetic

- **One locator:** `locateInNakshatra()` (exported from `engine/compute/nakshatras.ts`) is the only nakshatra arithmetic. `computeVimshottari`, matchmaking's `computeBoundaryRisk` (via `distanceToNakshatraBoundary()`) and the Sree Lagna use it — never re-derive index, fraction or pada elsewhere
- Index and fraction come from **one** quotient: `q = lon / NAKSHATRA_SPAN_DEG`, `index = floor(q)`, `fraction = q − index`
- Never pair `floor(lon / span)` with `lon % span`: `360 / 27` rounds up, so at an exact boundary (40°, 80°, … — reachable from the 4-decimal stored longitudes) the two disagree
- Pada and sub-lord: one exact test against whole-year cut points (`hasReachedYears`: `9 × lon ≥ years` via TwoSum), never `floor(fraction × 4)` or summed `(years / 120) × span` sub-spans — so they agree at the shared pada-3 cut of Mars- and Mercury-led nakshatras
- Normalize with `normalizeLongitude()` (`lon % 360`, adding 360 only to a negative remainder) — `((lon % 360) + 360) % 360` moves in-range values. The `normLong` copies left in `upagrahas.ts`, `gochar.ts`, `specialLagnas.ts`, `transits.ts` do no nakshatra arithmetic
- Tables come from `engine/constants.ts` (`NAKSHATRA_SPAN_DEG`, `DASHA_SEQUENCE`, `TOTAL_DASHA_YEARS`, `NAKSHATRAS`)
- Tests: `tests/nakshatra-pada-boundary.test.ts` (exact integer oracle), `tests/nakshatra-shared-locator.test.ts` (BigInt oracle near every cut, boundary risk, Sree Lagna), `tests/vimshottari-nakshatra-boundary.test.ts`. Spec: `.kiro/specs/nakshatra-shared-locator/`

## Calculation Settings and Bound Models

- A calculation is a settings record (`engine/compute/profiles.ts`): planetary
  model, ayanamsa + adjustment, node model, house system, sunrise definition,
  Vimshottari year basis. Presets are named records. Resolve once with
  `resolveCalculationSettings()` / `bindAstronomyForBirthInput()`; only
  `SUPPORTED_CALCULATION_SETTINGS` are accepted (else
  `CalculationSettingsValidationError`, 400, naming the axis).
- Every astronomical value comes from one `BoundAstronomy`
  (`PlanetaryModel.bind(settings, observer)`). There is no location-free SSS
  evaluation; pass the chart's birth place. Retrograde comes from the model's
  `LongitudeSample.retrograde`, never from the speed sign.
- **Never branch on a preset ID** (`tests/no-preset-id-branches.test.ts`).
  Branch on settings axes or `ModelCapabilities`.
- A planetary model that needs a deployment opt-in (SSS:
  `ENABLE_SSS_CALCULATION`, default off) is gated at the HTTP entry points with
  `assertCalculationSettingsEnabled()` / `enabledCalculationSystemOptions()`
  (`lib/calculation-availability.ts`), keyed on the `planetaryModel` axis.
  Never gate the engine or key it off `NODE_ENV`.
- Guard every computation a model may not support with
  `assertFeatureSupported(settings, feature)` before computing; map errors with
  `lib/calculation-errors.ts`. Saved charts: `resolveStoredChartSettings()`.
- Drik keeps its legacy sunrise path (`engine/compute/sunrise.ts`) and special-
  lagna/upagraha formulas. A model with `sunrisePoints: 'model_neutral'` (SSS)
  uses `dayEvents()` and `engine/compute/sunrisePoints.ts`; never mix them.
- Vimshottari goes through `computeVimshottariForSettings()`; `YEAR_DAYS` is
  reachable only for `gregorian_mean`. A calendar basis recomputes the model's
  own Moon; never feed it a rounded stored Moon.
- Saved charts store their settings. Read them with `resolveStoredChartSettings()`
  and spread `CHART_SETTINGS_SELECT` into any Prisma `select` that feeds it. The
  `chartHash` payload for Drik settings (`hasLegacyPersistedIdentity()`) must never
  change; every other system hashes its settings and component versions too.
- Public route/MCP schemas accept padded `HH:MM:SS.s` (up to six fractional
  digits). `engine/compute/time.ts` additionally normalizes old persisted
  unpadded hours for mappers/migrations. Use its split `PreciseUtcInstant` for
  microsecond-capable transport; JavaScript `Date` remains millisecond-only.

## Planner Rules

- `DOMAIN_AGENTS` map resolves `query_types[]` → Wave 2/3 agent IDs
- `ALWAYS_RUN` = `[1A, 1B, 1C, 1D, 2B, 4X, 4A, 4B, 4C]` — first query only
- Agent 3D is conditional: only runs if lagna lord is afflicted/debilitated
- Planner output is persisted to `pipeline_runs.planner_output` for auditability

## Model Tiers

| Tier | Agents | Model | Temperature |
|---|---|---|---|
| Foundation | 1A–1D | claude-haiku-4-5 | 0.3 |
| Specialists | 2A–2G, 3A–3D | claude-sonnet-4-5 | 0.3 |
| QA | 4X, 4A, 4B, verification | claude-sonnet-4-5 | 0.0 |
| Synthesis | 4C | claude-opus-4-5 | 0.0 |

## LLM Layer (`engine/llm.ts`)

- Uses Vercel AI SDK — provider-agnostic wrapper
- Model/provider read from `model_config` table at runtime
- Returns: `{ content, tokenIn, tokenOut, costUsd }`
- Swapping provider requires zero code changes

## Error Handling

- Agent failures: mark `WaveOutput.status = 'failed'`, persist error, emit SSE event
- Critical errors (4A): halt pipeline, set `pipeline_runs.status = 'halted_for_review'`
- Orchestrator emits SSE `critical_error` event with action buttons
- Override sets `override_applied = true` and adds report watermark

## Report Persistence and Serverless Execution

- The report renderer persists HTML or Markdown in `PipelineRun.reportHtml` /
  `reportMarkdown` together with the legacy `reportPath`. The DB value is
  authoritative; a filesystem copy is best-effort for local/Cloud Run only.
- Pipeline-launch routes use Vercel `waitUntil()` to keep the work alive after
  their `202` response, bounded by `maxDuration`. Do not describe this as
  guaranteed background processing: a run that outlives the bound must remain
  recoverable from its persisted state.
