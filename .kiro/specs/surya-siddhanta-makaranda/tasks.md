# Implementation Plan: Sri Surya Siddhanta — Generalized Makaranda Profile

## Implementation status (2026-11-23)

Tasks 3.0–5 are implemented (clean-room, from the formula memo only). Results
and gaps: `docs/computation_sss_makaranda.md`.
- **Passed:** memo §12 scalars bit-identical; India/Mojo Lagna + nine grahas
  within 0.005″ with retrograde flags and padas; every MD/AD/PD boundary within
  ±2 s (seeded and end to end); every fixture point within 0.01″, the
  sunrise-based ones through the traced memo §11.1 search (max 0.0074″,
  matching the memo §11.2 residuals); fail-closed route/MCP tests; Drik
  regressions unchanged. `sss:compare-pvr`: India 142 / Mojo 151 checks pass,
  none fail.
- **First build's gaps, closed 2026-11-23** after `0788764` traced the sunrise
  search, the Indu/Varnada degree rule and corrected Mojo Rahu's pada.

## Spec review and multi-system design (2026-11-23)

The spec was reviewed again against `jhora.exe` and against the app's actual
wiring. It was also reshaped for the multi-system direction: Lahiri, KP, SSS and
more, with many ayanamsas. Requirements and design carry the details; this plan
changes as follows (items marked *(2026-11-23)*):
- **New Task 3.0:** settings axes, presets, the supported-combination list, and
  an observer-bound model interface. The Drik adapter stays bit-identical.
- **New Task 3.6:** the SSS model is registered only together with fail-closed
  guards in every route and MCP tool. Without them, `POST /api/compute` would
  return Drik-year dashas for SSS and Varshaphal would silently use Drik.
- **Tasks 3.1, 3.4:** separate birth and evaluation ranges, |φ| < 66°, loop
  caps, and the sunrise/sunset event search (memo §11.1).
- **Tasks 4.2, 4.3, new 4.5:**
  - Special lagnas, Pranapada, Gulika, Mandi and Bhrigu Bindu are supported for
    SSS through new model-neutral functions, at 0.01″. *(Corrected from 0.1″
    after the build: JHora's sunrise search is now fully traced in memo §11.1,
    and only an exact emulation of it reaches 0.01″. Indu and Varnada take the
    Moon's and the Lagna's degree within the sign. Mojo Rahu's pada was a sixth
    transcription error.)*
  - Kunda Lagna stays unsupported.
  - Shadbala and Bhava Bala run on SSS inputs, labelled "unverified".
- **Tasks 5.1, 5.3:** the year strategy takes the bound model; the balance
  uses the shared `locateInNakshatra()`.
- **Tasks 6–8:** settings-based identity and persistence, observer-bound
  transits, and a settings-shaped form.
- **Drik is unchanged** throughout. The Drik differences from JHora that the
  review found are listed in the requirements' Out of Scope for the separate
  Drik review.
- **Fixtures:** a fifth transcription error was corrected, Mojo Bhrigu Bindu
  16°42′54.86″ (fixtures.md).

## JHora 8.0 alignment review (2026-11-22)

The Tasks 1–2 work and this plan were reviewed against JHora 8.0's traced
behaviour. The formula source is
[`jhora-8.0-sss-formula-memo-2026-11-22.md`](../../../docs/reference/surya-siddhanta-makaranda/jhora-8.0-sss-formula-memo-2026-11-22.md),
and the findings are in
[`sss-implementation-review-2026-11-22.md`](../../../docs/reference/surya-siddhanta-makaranda/sss-implementation-review-2026-11-22.md).

**Applied in the alignment change:**
- **Fixtures (review A1–A5):**
  - India time 00:00:01.002.
  - Exact Mojo coordinates.
  - Two misread dasha times.
  - Documented `.jhd` field formats.
- **Profile `sunriseConvention: 'sss_siddhantic'`** (B1).
- **Harness tolerances** (B3): natal 0.01″, dasha ±2 s seeded and end to end.
- **Spec and docs** (B1, B2, B7–B9).

The Task 1–2 scaffolding is kept: profile contracts, fractional-second
transport, the Drik provider extraction and its regression tests, fail-closed
guards, and the comparison harness.

**Task 3 is unblocked.** It now implements the memo rather than searching for
published sources. Tasks 3–5 below are revised accordingly. Items marked
*(revised)* changed in this review.

## Task 1–2 Review Remediation (implemented safety/testability only)

The remediation following the task 1–2 review strengthens scaffolding without
advancing the standalone SSS formula, true-sidereal-solar-year solver, or Prisma
profile-migration tasks. The oracle fixture now carries all currently transcribed
natal, point, motion, and MD/AD/PD parent evidence; structural checks execute now,
while formula/calendar acceptance gates remain explicit pending tests. Runtime
profile resolution rejects unknown IDs, SSS persistence is temporarily refused
before legacy Drik dedup, legacy stored unpadded hours are canonically normalized,
and sunrise instants are separated from provider-owned Sun longitudes.

The current Drik precise-rise helper intentionally retains its existing fallback.
It is Drik-only. SSS uses its own provider-owned siddhantic sunrise (memo §7),
not a 72-hour Swiss search; see Task 4.2 *(revised)*. Checkboxes marked `[~]`
below remain planning markers for later work and must not be read as completed
scientific features.

## Preconditions

- The approved requirements and design in this specification are the authority.
  The JHora 8.0 formula memo is the formula source for every SSS calculation.
- `docs/reference/surya-siddhanta-makaranda/` is the local evidence bundle for
  JHora comparison. It is reference data, not executable code or runtime input.
- Implement the memo in VedicMojoAI's own TypeScript. Do not vendor or call
  JHora/PyJHora code or binaries.
- All production work uses strict TypeScript, pure engine functions, Prisma for DB
  changes, and the existing test conventions.

## Tasks

- [x] 1. Establish profile contracts and golden fixtures
  - [x] 1.1 Add `CalculationProfileId`, `CalculationProfile`, a profile resolver,
    and immutable profile settings snapshots in `engine/compute/profiles.ts`.
    Define the current Drik/Lahiri profile and the approved SSS/Makaranda profile.
  - [x] 1.2 Extend birth-time parsing/JD conversion to preserve fractional seconds;
    retain existing whole-second API compatibility. Update every compute, Gochar,
    timeline, Varshaphal, unified-chart, and MCP birth-input schema and form so
    `HH:MM:SS.s...` is accepted and propagated without `Date.UTC` truncation.
  - [x] 1.3 Add hand-transcribed India and Mojo fixture data in a test-only module;
    do not parse `.jhd` or screenshots in tests. Record the source, first reader,
    and independent reviewer for every value.
  - [x] 1.4 Add non-failing, explicit pending golden-test contracts for profile
    identity, India/Mojo natal values, and split Vimshottari acceptance gates
    (seeded calendar mapping plus end-to-end Moon-to-Dasha). The runnable
    fixture-integrity suite separately proves transcribed MD/AD/PD structure.
  - _Requirements: 1.1–1.6, 2.4, 3, 6, 8.1–8.12_

- [x] 2. Extract the existing Drik/Lahiri provider without behavior change
  - [x] 2.1 Define `AstronomyProvider` and move Swiss ephemeris sidereal planet,
    ascendant, and longitude-at-time operations out of `planets.ts`, `transits.ts`,
    and `gochar.ts` into `astronomy/drikLahiri.ts`. Regression tests prove the
    real legacy prior-sunrise search behavior. The strict 72-hour backwards bound
    and typed polar `SunriseUnavailableError` are intentionally deferred to Task 4
    rather than claimed by the current Drik fallback helper.
  - [x] 2.2 Thread the selected provider through `computeFullChart`, natal Gochar
    context, current transits, and Gochar range scans. Make profile input explicit
    on all supported birth-input route and MCP entry points.
  - [x] 2.3 Preserve all current Drik/Lahiri unit and integration outputs exactly;
    add regression tests before merging this extraction, including a pre-06:00
    local birth under legacy `sunriseMode: 'jhora'`.
  - _Requirements: 1.3–1.4, 4.3, 5.1_

- [x] 3. Implement the standalone SSS/Makaranda natal provider

  **Implementation guardrails (apply `.kiro/skills/scientific-verification.md`):**

  - **Fixtures are read-only.** No edit to `__fixtures__/suryaSiddhantaMakaranda.ts`
    or `docs/reference/` is in scope for this task. A fixture diff is an automatic
    review failure. If a value disagrees, report the component and magnitude.
    *(The 2026-11-22 alignment change corrected four transcription errors, with
    the evidence recorded in fixtures.md. Treat the corrected values as read-only.)*
  - **No expected value from your own output.** Every golden assertion traces to a
    transcribed JHora number, or to a memo §12 intermediate for component tests. Do
    not "run → paste → widen tolerance."
  - **Enforce standalone structurally.** Add a test asserting SSS module transitive
    imports contain no `swisseph-v2`, no `astronomy/drikLahiri`, no `planets.ts`.
    Add a divergence test proving SSS and Drik disagree on the same birth data.
  - **Longitude wrap: use `wrapLongitudeExact` semantics.** Do not import
    `normalizeLongitude` — it returns `0` for `359.99999999999994`. Property-test
    the chosen form with fast-check for bit-exact passthrough in `[0, 360)`.
  - **Build on `time.ts`, with JHora's Julian Day** *(revised)*. Use `time.ts` to
    parse inputs, including fractional seconds; don't write a parallel parser.
    For the SSS path, compute the Julian Day with the memo §1 `julday`/`revjul`
    formulas, reimplemented in TypeScript, so it matches JHora bit for bit. The
    existing `PreciseUtcInstant` JD differs by about 1 ulp. Enforce the
    1800–2399 range with boundary tests on both inclusive edges and both
    first-outside values.
  - **Follow the memo's operation order** *(revised)*. Several results depend on
    the order of floating-point operations, for example `T`, the mean places and
    the equation of time.
  - **Make intermediates assertable.** Return mean place, apogee, anomaly, each
    correction step, x, x′, the equation of time and the ayanamsa as structured
    fields, not just the final longitude. Component tests pin the memo §12 values.
  - **Report deltas, don't tune.** If goldens don't match, produce: component name,
    expected, actual, delta in arcseconds. Do not change a constant away from its
    memo value. If the memo looks wrong, report the section.
  - **Observer-bound, always** *(2026-11-23)*. No SSS function may be callable
    without an observer (memo §2). Apply the mixing rule in the memo §6 order:
    `value + (f(x′) − active)`.
  - **Drik stays bit-identical** *(2026-11-23)*. Every refactor of shared code
    keeps `drikLahiri.regression.test.ts` and all existing Drik tests unchanged.

  - [x] 3.0 *(2026-11-23)* Introduce the multi-system shape before any SSS
    formula (requirements 1.1, 1.7–1.9, design "Calculation Settings and
    Presets" and "Core Types"):
    - `CalculationSettings` axes, `CalculationPreset`, the two presets, and the
      supported-combination list with its typed error;
    - `PlanetaryModel.bind(settings, observer)` → `BoundAstronomy`, with
      `ModelCapabilities`;
    - adapt the existing Drik provider to this shape, returning exactly today's
      numbers;
    - move `getSignName` and other pure helpers out of `planets.ts`;
    - move callers of location-free `getAyanamsa` / `longitudeAt` to a bound
      model.

    No `preset.id === …` branches. Labels are derived from settings.
  - [x] 3.1 *(revised)* Implement the memo §1 Julian Day and §2 day count
    (`x`, desantara `y`) in pure TypeScript. Add property tests for wraparound,
    supported-range boundaries and fractional seconds. Do not call the native
    `swe_julday`. *(2026-11-23)* Enforce, with typed errors (requirements 2.1):
    - birth range 1800-01-01–2399-12-31;
    - evaluation range 1650-01-01–2549-12-31;
    - |φ| < 66°.
  - [x] 3.2 *(revised)* Implement memo §3–§5:
    - mean places with bija;
    - apogees and anomalies;
    - Sun and Moon equations;
    - the four-step planet correction with the epicycle tables;
    - śīghra retrograde limits;
    - the equation of time and apparent day count `x′`.

    Keep every intermediate term inspectable.
  - [x] 3.3 *(revised)* Implement the memo §6 SSS ayanamsa (±27° libration) with
    no adjustment, and the mixing rule. Nodes follow memo §4: Ketu = node and
    Rahu = node + 180°, both retrograde. Speeds are a numeric model derivative,
    since JHora reports none. *(2026-11-23)* The model returns every body's
    retrograde flag from the śīghra limits; no consumer derives it from speed.
  - [x] 3.4 *(revised)* Implement the memo §7 SSS sunrise and the §8 Lagna (oblique
    ascension, iteration to JHora's 0.000208° tolerance, plus the Sun's motion
    since sunrise), with whole-sign house attachment. Do not call any Swiss API on
    this path. *(2026-11-23)* Also:
    - the shared bracket search `eventSearch.ts`, which memo §9 and §11.1 both
      use;
    - `dayEvents()`: sunrise and sunset by the §11.1 event search, with the
      disc centre (`h₀ = 0`). Emulate it exactly: sunrise backward from the
      birth, then sunset and the next sunrise forward; 2-hour steps; a
      1/15-second bracket; the later end; the local date/time round trip.
      *(Corrected after the build, which used an exact root and missed by up
      to 1.9″.)*
    - iteration caps with typed errors on all three loops.

    *Done 2026-11-23,* following the traced memo §11.1 search (the first build's
    exact-root choice is gone).
  - [x] 3.5 *(revised)* Make the India and Mojo graha/Lagna golden tests pass
    within 0.01″, with retrograde flags. Test the memo §12 intermediates. Expose
    the ayanamsa and unit-test it against the memo §6 values. Add no hidden Drik
    fallback. *(2026-11-23)* Add the observer test (requirements 8.13) and the
    range, latitude and loop-cap tests (8.15).
  - [x] 3.6 *(2026-11-23)* Register the SSS model in the resolver **only
    together with** the fail-closed guards (requirements 1.10):
    - `assertFeatureSupported(settings, feature)`, driven by the model's
      capabilities;
    - called by `POST /api/compute` (Vimshottari, Chara Dasha),
      `POST /api/compute/varshaphal` (which must also pass the settings through
      instead of dropping them), `POST /api/timeline`,
      `POST /api/duration-analysis`, saved-chart `POST /api/gochar`, the AI
      Analysis Vimshottari rebuild, and the matching MCP tools;
    - fail-closed route tests for each (requirements 8.14).

    Until Task 5 lands, SSS Vimshottari is unsupported through this guard. It is
    never computed with `YEAR_DAYS`.
  - _Requirements: 1.1–1.10, 2.1–2.10, 8.4, 8.10–8.11, 8.13–8.15_

- [x] 4. Make the complete natal derivation profile-aware
  - [x] 4.1 Feed SSS positions into nakshatra, varga, karaka, Ashtakavarga,
    upagraha, special-lagna, arudha, relationship, shadbala, Jaimini, Bhava Bala,
    and named-yoga computation.
  - [x] 4.2 *(revised 2026-11-23)* Let the bound model own the **sunrise and
    sunset instants** for SSS.
    - `sunrise.ts` keeps Drik's Swiss precise or 06:00 behaviour unchanged.
    - For SSS it uses `dayEvents()` (memo §11.1 event search) and makes no
      Swiss call. The §7 siddhantic sunrise stays inside the Lagna machinery.
    - Anchor to the sunrise event before the birth; for a pre-sunrise birth
      that is the previous day's.
    - Reject SSS `sunriseMode: 'jhora'`.
    - Treat a negative elapsed-sunrise value as an invariant failure.
    - Add `sunrisePoints.ts`: model-neutral Bhava, Hora and Ghati Lagna,
      Pranapada, Gulika, Mandi and Bhrigu Bindu (memo §11.2), taking the day
      events, the Sun and a "Lagna at instant" function as inputs.
    - For SSS, Indu Lagna keeps the Moon's degree within its sign, and Varnada
      Lagna keeps the Lagna's (memo §11.2).
    - SSS uses `sunrisePoints.ts`. Drik keeps its existing formulas unchanged.
    - Kunda Lagna is omitted for SSS with a stated reason.
    - Preserve the Drik/JHora pre-06:00 anchor explicitly.
  - [x] 4.3 *(revised 2026-11-23)* Assert the fixture points (requirements
    8.4):
    - **0.01″, every point:** Dhooma (Sun + 133°20′), Vyatipata, Bhrigu Bindu
      (corrected fixture), and the Indu, Varnada and Sree Lagna;
    - **0.01″, sunrise-based:** India Bhava and Hora Lagna, Gulika and Mandi;
      Mojo Bhava, Hora and Ghati Lagna, Pranapada, Gulika and Mandi.
    - Rahu's pada (Mojo Rohini 2, corrected fixture).

    Run the varga screenshots as manual regression checks, and promote only
    independently transcribed stable values into automated assertions.

    *Done 2026-11-23.* Every listed point passes at 0.01″ and reproduces the
    memo §11.2 residual within 0.0005″; Mojo Rahu's pada passes.
  - [x] 4.4 Make SSS Chara Dasha and Varshaphal return an explicit unsupported
    temporal-convention error. Prove they cannot reach the Drik `YEAR_DAYS` or
    `365.25636` paths until their independent rule and oracle fixtures are added.
    Return HTTP 422 from Varshaphal, structured unsupported MCP results from
    `get_chara_dasha` / `compute_varshaphal`, and unavailable UI-tab states; add
    regression tests that rule out an unhandled 500.
  - [x] 4.5 *(2026-11-23)* Run Shadbala and Bhava Bala on SSS inputs:
    - positions, numeric speeds and śīghra flags;
    - the SSS sunrise and sunset events instead of sunrise + 12 h.

    Attach `jhoraVerification: 'unverified'` and show it in the UI,
    Copy-for-AI and the Wave 1 input (requirements 4.6). Drik inputs and
    results stay unchanged.
  - _Requirements: 2.7, 4.1–4.6, 8.2, 8.4_

- [x] 5. Implement true-sidereal-solar-year Vimshottari
  - [x] 5.1 Refactor `computeVimshottari` to receive a profile year-basis strategy
    instead of importing a single global `YEAR_DAYS` value. *(2026-11-23)* The
    strategy is chosen by `settings.vimshottariYearBasis`. It receives the
    birth instant, the natal Sun and the bound model, which carries the observer
    and time zone (design "Vimshottari Design").
  - [x] 5.2 *(revised)* Implement and document JHora's year-type-3 search (memo
    §9). Evaluate the SSS Sun at each trial instant through the full chain
    (memo §2 → §5 → §4).
    - Start at the 365.24219-day + 30-day guess, read back through `revjul`/`julday`.
    - Step back 10 days until the target is straddled.
    - Refine with interpolation and 1/1024 and 1/16 probes, falling back to
      bisection, down to a 1-second bracket.
    - Return the later end.

    Test positive and negative fractional targets, the 0°/360° rollover, and the
    later-endpoint result.
  - [x] 5.3 *(revised)* Apply the approved Moon/D1/Krittika/zodiacal/forward
    settings. *(2026-11-23)* Take the balance from the shared
    `locateInNakshatra()`. The memo §9 expression agrees to well under a
    microsecond, so do not add a second nakshatra calculation.
    - Make every India/Mojo MD, AD and PD boundary pass within **±2 s**, both
      seeded and end to end from the computed Moon.
    - Keep India's fractional Saturn balance as a differential regression: the
      fixed `YEAR_DAYS` conversion must miss the JHora seed by ≥ 60 hours.
  - [x] 5.4 Keep existing Drik dasha behavior covered by non-regression tests.
  - [x] 5.5 Add a capability gate that returns
    `PROFILE_FRACTIONAL_DASHA_UNVALIDATED` for SSS Antardasha, Pratyantardasha,
    and Duration Analysis until the new India/Mojo JHora AD/PD tables are encoded
    as passing test fixtures. Persist an MD-only tree with empty AD arrays and
    `fractionalDashaStatus: 'unvalidated'`; keep chart list/detail and natal AI
    analysis available, while checking the marker before all dasha/Duration
    slicers. Retain MD integrity checks while conditionally bypassing only the
    otherwise-required AD/PD-completeness checks for that marker. Assert every
    displayed boundary, lord order, and contiguity in both expansions; lift the
    gate only after those tests pass.

    *Done 2026-11-23.* All India/Mojo AD/PD boundaries pass at ±2 s, so the SSS
    model declares `fractionalDashas: true` and its trees carry
    `fractionalDashaStatus: 'complete'`. Timeline and Duration Analysis stay
    unsupported for SSS (`PROFILE_FEATURE_UNSUPPORTED`) until Task 7.
  - _Requirements: 3.1–3.7, 5.4–5.7, 8.5–8.8, 8.11–8.12_

- [x] 6. Add profile provenance and safe persistence *(2026-12-27)*
  - [x] 6.1 *(revised 2026-11-23)* Add `calculationPreset`,
    `calculationPresetVersion` and `calculationSettings` (closed settings record
    plus component versions) to `UnifiedChart` via Prisma migration. Backfill
    existing compute records as the `drik_lahiri_v1` preset without recomputing
    data or hashes.
  - [x] 6.2 *(revised 2026-11-23)* Make canonical chart hashes, legacy
    compatibility hashes, and Wave-1 cache identity settings-aware:
    - use recursively sorted canonical serialization of the validated settings
      and component versions;
    - never hash open-ended JSON;
    - retain the exact pre-migration hash payload for the `drik_lahiri_v1`
      settings, so old and newly submitted default charts dedupe;
    - make a preset and the identical custom settings hash the same.
  - [x] 6.3 Update mappers, `ChartInputV1` synthesis, and generated metadata so
    SSS charts state their actual system and paste charts preserve unknown/external
    provenance. Make `ChartInputV1.meta.system` profile-aware and update
    `docs/ChartInputV1_schema.md` in the same change.
  - [x] 6.4 Add migration and dedup tests proving same birth input / different
    profile produces distinct saved charts and separate caches.
    *Note 2026-12-27:* SSS charts do not reach the legacy `Chart` or the Wave-1
    cache yet, because AI Analysis refuses them (`ai_analysis` capability). Both
    are keyed by the `ChartInputV1` text, whose `meta.system` now names the
    system. The migration was checked by hand on a scratch database, not by an
    automated test.
  - _Requirements: 1.2, 1.5–1.6, 6.1–6.3, 8.9_

- [ ] 7. Complete profile-sensitive time features
  - [~] 7.1 Implement SSS longitude evaluation for current transits, date-ranged
    Gochar ingress refinement, and degree Sade Sati. Leave SSS Varsha Pravesh
    explicitly unavailable. *(2026-11-23)* Bind every scan to the chart's birth
    place. Take retrograde flags from the bound model. The Duration Analysis
    overlay passes the bound model for SSS and keeps its current Drik call,
    including the Delhi default, until the Drik review.
    *Note 2026-11-23:* the natal chart's current-transit block already runs
    through the chart's bound model (birth place, model retrograde flags), so
    SSS charts get SSS transits; their verification, Gochar range and the
    Duration overlay remain this task.
  - [~] 7.2 Thread profile provenance into Duration Analysis slicing, transit
    overlay, scores, persistent runs, and follow-up context; expose the visible
    `profile_recalibration_pending` score status until SSS calibration exists.
    Do this only after task 5.5's fractional-dasha capability gate is lifted.
  - [~] 7.3 Add profile-consistency guards so a saved chart, dasha tree, and
    transit overlay cannot be mixed across profiles.
  - [x] 7.4 Reject mismatched profile ID/version in matchmaking preview and
    persistence routes with HTTP 422; add route and UI regression tests proving
    no mixed-profile score is created. *(2026-12-27)* The sunrise definition is
    not compared, so Drik charts saved with either sunrise mode still match.
    Component versions are compared only when both charts recorded them.
  - _Requirements: 4.4–4.5, 5.1–5.6, 6.7_

- [ ] 8. Expose independent profile charts in API, UI, reports, and MCP
  - [~] 8.1 Add validated `calculationProfile` input to every supported compute,
    save, Gochar, timeline, and MCP birth-input route, and return profile ID/label
    in list/detail responses. Saved charts always override a caller-supplied
    profile with their persisted identity.
  - [~] 8.2 Add the calculation-profile selector and a non-destructive
    “generate as separate chart” flow in the chart UI. Permit fractional-second
    time entry, and in the form offer SSS only with its own sunrise rule (no
    06:00 option). *(2026-11-23)*
    The form state holds a settings record, so the settings phase can replace the
    preset selector with per-axis selectors without restructuring.
    *(Partly done, 2026-11-23.)* `/account` now has a **default calculation
    system**: planetary-model and ayanamsa selectors stored in
    `User.defaultCalculationSystem`, with unsupported combinations disabled.
    The Chart Computation page computes with it and shows which system is
    active. A loaded saved chart is recomputed in its own system. SSS results
    were view-only until Task 6; they can be saved since 2026-12-27.
    *(2026-12-22.)* The chart form has per-chart planetary-model and ayanamsa
    selectors that recompute in place, and unsupported views are marked from
    `unsupportedFeatures`. Still open: the "generate as separate chart" flow.
  - [~] 8.3 Replace universal Lahiri wording in chart tables, Dasha, Gochar,
    reports, Copy-for-AI, API responses, and MCP descriptions with profile-driven
    labels.
  - [~] 8.4 Verify existing Lahiri UI snapshots and interactions still work.
  - _Requirements: 5.1–5.6, 6.4–6.7, 7.1–7.5_

- [ ] 9. Validate, document, and stage the release
  - [~] 9.1 Run full type-check, unit, integration, API, and UI test suites.
  - [~] 9.2 Verify India and Mojo against JHora screenshots; record any remaining
    discrepancies with exact component and magnitude before release. Re-audit all
    fixture values, MD ordering, and SSS supported-range boundaries.
  - [~] 9.3 Update `Agents.md`, `.kiro/skills/`, `docs/ERD.md`, `docs/HLD.md`,
    `docs/DFD.md`, `Claude.md`, `docs/ChartInputV1_schema.md`, relevant compute
    documents, API/MCP docs, and `docs/ROADMAP.md` in the same implementation
    change.
  - [~] 9.4 Release with Drik/Lahiri as default and no automatic recomputation of
    existing charts. Promote SSS availability only after practitioner fixture
    sign-off.
  - _Requirements: 8, 9_

## Dependency Notes

- Tasks 1–3 are the core scientific milestone. Task 3 must not be hidden behind
  UI/database work, and its golden tests gate every later task.
- *(2026-11-23)* Task 3.0 comes first, because every SSS function is
  observer-bound and settings-driven. Task 3.6 must land in the same change
  that registers the SSS model: the resolver's current failure for SSS is the
  only thing keeping several routes from returning Drik results for SSS.
- Task 5 cannot be accepted merely because a Moon nakshatra matches; the true
  sidereal solar-year mapping needs independent date-boundary verification.
- Tasks 6–8 are required before saved SSS charts are exposed to AI Analysis,
  duration work, reports, or MCP. A natal-only temporary tool is permissible only
  if it is explicitly labelled non-persistent and cannot enter the pipeline.
