# Implementation Plan: Sri Surya Siddhanta — Generalized Makaranda Profile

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

- [ ] 3. Implement the standalone SSS/Makaranda natal provider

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

  - [~] 3.1 *(revised)* Implement the memo §1 Julian Day and §2 day count
    (`x`, desantara `y`) in pure TypeScript. Add property tests for wraparound,
    supported-range boundaries and fractional seconds. Enforce the
    1800-01-01–2399-12-31 range with the specified typed range error. Do not call
    the native `swe_julday`.
  - [~] 3.2 *(revised)* Implement memo §3–§5:
    - mean places with bija;
    - apogees and anomalies;
    - Sun and Moon equations;
    - the four-step planet correction with the epicycle tables;
    - śīghra retrograde limits;
    - the equation of time and apparent day count `x′`.

    Keep every intermediate term inspectable.
  - [~] 3.3 *(revised)* Implement the memo §6 SSS ayanamsa (±27° libration) with
    no adjustment, and the mixing rule. Nodes follow memo §4: Ketu = node and
    Rahu = node + 180°, both retrograde. Speeds are a numeric model derivative,
    since JHora reports none.
  - [~] 3.4 *(revised)* Implement the memo §7 SSS sunrise and the §8 Lagna (oblique
    ascension, iteration to JHora's 0.000208° tolerance, plus the Sun's motion
    since sunrise), with whole-sign house attachment. Do not call any Swiss API on
    this path.
  - [~] 3.5 *(revised)* Make the India and Mojo graha/Lagna golden tests pass
    within 0.01″, with retrograde flags. Test the memo §12 intermediates. Expose
    the ayanamsa and unit-test it against the memo §6 values. Add no hidden Drik
    fallback.
  - _Requirements: 2.1–2.8, 8.4, 8.10–8.11_

- [ ] 4. Make the complete natal derivation profile-aware
  - [~] 4.1 Feed SSS positions into nakshatra, varga, karaka, Ashtakavarga,
    upagraha, special-lagna, arudha, relationship, shadbala, Jaimini, Bhava Bala,
    and named-yoga computation.
  - [~] 4.2 *(revised)* Let the provider own the **sunrise instant** for SSS.
    - `sunrise.ts` keeps Drik's Swiss precise or 06:00 behaviour unchanged.
    - For SSS it uses the provider's memo §7 siddhantic sunrise and makes no Swiss
      call.
    - Anchor to the SSS sunrise of the birth's civil day, or the preceding day's
      for a pre-sunrise birth.
    - Reject SSS `sunriseMode: 'jhora'`.
    - Raise `SunriseUnavailableError` only for the undefined tan δ·tan φ ≤ −1
      case. JHora uses a 900-pala cara for ≥ 1.
    - Treat a negative elapsed-sunrise value as an invariant failure.
    - Special lagnas (Bhava, Hora, Ghati) use the SSS Sun at the SSS sunrise plus
      **mean-time** elapsed (memo §11). That gives exact India values, but Mojo
      is still 0.1–0.5″ off, so keep special lagnas, Mandi/Gulika and Bhrigu
      Bindu unsupported for SSS until the sunrise-EoT step is traced.
    - Preserve the Drik/JHora pre-06:00 anchor explicitly.
  - [~] 4.3 *(revised)* Assert the points already checked against Mojo with the
    memo's SSS values: Dhooma (Sun + 133°20′), Vyatipata, and the Indu, Varnada
    and Sree Lagna. Run the varga screenshots as manual regression checks, and
    promote only independently transcribed stable values into automated
    assertions.
  - [~] 4.4 Make SSS Chara Dasha and Varshaphal return an explicit unsupported
    temporal-convention error. Prove they cannot reach the Drik `YEAR_DAYS` or
    `365.25636` paths until their independent rule and oracle fixtures are added.
    Return HTTP 422 from Varshaphal, structured unsupported MCP results from
    `get_chara_dasha` / `compute_varshaphal`, and unavailable UI-tab states; add
    regression tests that rule out an unhandled 500.
  - _Requirements: 2.7, 4.1–4.5, 8.2_

- [ ] 5. Implement true-sidereal-solar-year Vimshottari
  - [~] 5.1 Refactor `computeVimshottari` to receive a profile year-basis strategy
    instead of importing a single global `YEAR_DAYS` value.
  - [~] 5.2 *(revised)* Implement and document JHora's year-type-3 search (memo
    §9). Evaluate the SSS Sun at each trial instant through the full chain
    (memo §2 → §5 → §4).
    - Start at the 365.24219-day + 30-day guess, read back through `revjul`/`julday`.
    - Step back 10 days until the target is straddled.
    - Refine with interpolation and 1/1024 and 1/16 probes, falling back to
      bisection, down to a 1-second bracket.
    - Return the later end.

    Test positive and negative fractional targets, the 0°/360° rollover, and the
    later-endpoint result.
  - [~] 5.3 *(revised)* Apply the approved Moon/D1/Krittika/zodiacal/forward
    settings, with balance `1 − (Moon × 0.07500000000000001 − idx)` (memo §9).
    - Make every India/Mojo MD, AD and PD boundary pass within **±2 s**, both
      seeded and end to end from the computed Moon.
    - Keep India's fractional Saturn balance as a differential regression: the
      fixed `YEAR_DAYS` conversion must miss the JHora seed by ≥ 60 hours.
  - [~] 5.4 Keep existing Drik dasha behavior covered by non-regression tests.
  - [~] 5.5 Add a capability gate that returns
    `PROFILE_FRACTIONAL_DASHA_UNVALIDATED` for SSS Antardasha, Pratyantardasha,
    and Duration Analysis until the new India/Mojo JHora AD/PD tables are encoded
    as passing test fixtures. Persist an MD-only tree with empty AD arrays and
    `fractionalDashaStatus: 'unvalidated'`; keep chart list/detail and natal AI
    analysis available, while checking the marker before all dasha/Duration
    slicers. Retain MD integrity checks while conditionally bypassing only the
    otherwise-required AD/PD-completeness checks for that marker. Assert every
    displayed boundary, lord order, and contiguity in both expansions; lift the
    gate only after those tests pass.
  - _Requirements: 3.1–3.7, 5.4–5.7, 8.5–8.8, 8.11–8.12_

- [ ] 6. Add profile provenance and safe persistence
  - [~] 6.1 Add calculation profile/version/settings fields to `UnifiedChart` via
    Prisma migration; backfill existing compute records as Drik/Lahiri without
    recomputing data or hashes.
  - [~] 6.2 Make canonical chart hashes, legacy compatibility hashes, and Wave-1
    cache identity profile-aware. Use recursively sorted canonical serialization,
    never hash open-ended settings JSON, and retain the exact pre-migration hash
    payload for `drik_lahiri_v1` so old and newly submitted default charts dedupe.
  - [~] 6.3 Update mappers, `ChartInputV1` synthesis, and generated metadata so
    SSS charts state their actual system and paste charts preserve unknown/external
    provenance. Make `ChartInputV1.meta.system` profile-aware and update
    `docs/ChartInputV1_schema.md` in the same change.
  - [~] 6.4 Add migration and dedup tests proving same birth input / different
    profile produces distinct saved charts and separate caches.
  - _Requirements: 1.2, 1.5–1.6, 6.1–6.3, 8.9_

- [ ] 7. Complete profile-sensitive time features
  - [~] 7.1 Implement SSS longitude evaluation for current transits, date-ranged
    Gochar ingress refinement, and degree Sade Sati. Leave SSS Varsha Pravesh
    explicitly unavailable.
  - [~] 7.2 Thread profile provenance into Duration Analysis slicing, transit
    overlay, scores, persistent runs, and follow-up context; expose the visible
    `profile_recalibration_pending` score status until SSS calibration exists.
    Do this only after task 5.5's fractional-dasha capability gate is lifted.
  - [~] 7.3 Add profile-consistency guards so a saved chart, dasha tree, and
    transit overlay cannot be mixed across profiles.
  - [~] 7.4 Reject mismatched profile ID/version in matchmaking preview and
    persistence routes with HTTP 422; add route and UI regression tests proving
    no mixed-profile score is created.
  - _Requirements: 4.4–4.5, 5.1–5.6, 6.7_

- [ ] 8. Expose independent profile charts in API, UI, reports, and MCP
  - [~] 8.1 Add validated `calculationProfile` input to every supported compute,
    save, Gochar, timeline, and MCP birth-input route, and return profile ID/label
    in list/detail responses. Saved charts always override a caller-supplied
    profile with their persisted identity.
  - [~] 8.2 Add the calculation-profile selector and a non-destructive
    “generate as separate chart” flow in the chart UI. Permit fractional-second
    time entry and constrain SSS to precise sunrise in the form.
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
- Task 5 cannot be accepted merely because a Moon nakshatra matches; the true
  sidereal solar-year mapping needs independent date-boundary verification.
- Tasks 6–8 are required before saved SSS charts are exposed to AI Analysis,
  duration work, reports, or MCP. A natal-only temporary tool is permissible only
  if it is explicitly labelled non-persistent and cannot enter the pipeline.
