# Requirements: Sri Surya Siddhanta — Generalized Makaranda Profile

**Status:** Approved implementation specification. Tasks 3.0–5 implemented
2026-11-23 (`docs/computation_sss_makaranda.md`); Tasks 6–9 pending. Revised
2026-11-22 to follow JHora 8.0's traced behaviour (see "JHora alignment" below),
and 2026-11-23 after a spec review against `jhora.exe` and for a multi-system
design (see "Spec review and multi-system design" below).

## Spec review and multi-system design (2026-11-23)

**Multi-system direction.** VedicMojoAI will support several calculation
systems (Lahiri, KP, SSS and more) and several ayanamsas. A calculation is
therefore described by independent **settings axes**, and a "profile" such as
`surya_siddhanta_makaranda_v1` is a named **preset** over those axes.
Requirement 1 is rewritten for this. Only the two existing presets are built
now; the interfaces must accept further models, ayanamsas and house systems
without a rewrite.

**Review findings applied here:**
- **No fail-open (1.10):** once the SSS model is registered, routes that only
  check that a profile resolves would return Drik-year dashas or a Drik
  Varshaphal for an SSS request. Guards now ship with the provider.
- **Observer-bound model (2.10):** SSS positions and the SSS ayanamsa depend on
  the observer's east longitude (memo §2). Every SSS evaluation carries the
  observer.
- **Range (2.1):** birth range and internal evaluation range are now separate;
  latitude is limited to |φ| < 66°, where the SSS Lagna is defined.
- **Retrograde (2.5):** JHora's śīghra rule applies to every SSS retrograde flag,
  including transits and Gochar.
- **Sunrise and sunset (2.7, 4.2):** the instants come from JHora's event search
  (memo §11.1). Special lagnas, Pranapada, Gulika and Mandi are now traced and
  supported at 0.01″. *(The first 2026-11-23 revision said 0.1″. The build
  found that only an exact emulation of JHora's search reaches 0.1″; the search
  was then fully traced, and every point matches within 0.01″.)* Bhrigu Bindu
  is supported after a fifth fixture correction. Indu and Varnada Lagna take
  the Moon's and the Lagna's degree within the sign.
- **Shared formulas (4.2, 4.6):** some existing app formulas differ from JHora
  even for Drik. SSS uses the traced rules through new model-neutral functions;
  Drik output does not change in this feature (1.4).

## JHora alignment (2026-11-22)

On 2026-11-20 the project owner decided that the SSS formulas come from JHora
8.0 itself. On 2026-11-22 they made `jhora.exe` the base for every
implementation. The rules were traced from the program, written up in our own
words, and checked against both fixtures:

- Formula source:
  [`jhora-8.0-sss-formula-memo-2026-11-22.md`](../../../docs/reference/surya-siddhanta-makaranda/jhora-8.0-sss-formula-memo-2026-11-22.md)
- Review of this spec and the existing code:
  [`sss-implementation-review-2026-11-22.md`](../../../docs/reference/surya-siddhanta-makaranda/sss-implementation-review-2026-11-22.md)

The changes are in criteria 2.3, 2.4, 2.5, 2.7, 3.5, 4.2, 8.4, 8.5, 8.6, 8.10 and
8.11. The oracle is pinned to **JHora 8.0**. JHora's licence terms have not been
checked.

## Introduction

VedicMojoAI currently computes all generated charts with the modern Swiss
Ephemeris / Drik astronomy path, Lahiri ayanamsa, true nodes, whole-sign houses,
and a fixed Gregorian mean year for Vimshottari. This feature adds a *second,
independent* deterministic calculation profile:

```text
surya_siddhanta_makaranda_v1
```

It calculates natal positions with a standalone implementation of **Sri Surya
Siddhanta (SSS), generalized Makaranda version**, uses **Sri Surya Siddhanta
ayanamsa** without an adjustment, uses **mean Rahu/Ketu**, retains whole-sign
houses, and uses **true sidereal solar years** for Vimshottari. The profile is
calibrated against the user-provided Jagannatha Hora (JHora) reference records in
`docs/reference/surya-siddhanta-makaranda/`.

The formulas follow JHora 8.0 as documented in the formula memo. The application
implements them in its own pure TypeScript. It MUST NOT vendor JHora/PyJHora code
or binaries, and MUST NOT call them at runtime.

## Glossary

- **Calculation Settings:** A closed, validated record of independent axes:
  planetary model, ayanamsa (with an adjustment), node model, house system,
  sunrise definition, and Vimshottari year basis.
- **Planetary Model:** How graha positions are computed: `drik` (Swiss Ephemeris)
  or `sss_makaranda` (this feature). A model produces sayana-equivalent
  longitudes; the sidereal value is that minus the active ayanamsa.
- **Ayanamsa Definition:** A named ayanamsa with its own formula and inputs, for
  example Lahiri (Swiss mode) or the SSS ±27° libration (memo §6), which needs the
  observer and the SSS day count.
- **Preset (Calculation Profile):** A named, versioned Calculation Settings
  record shown to users, such as `drik_lahiri_v1` or
  `surya_siddhanta_makaranda_v1`. The older term "calculation profile" means a
  preset.
- **Observer:** Latitude, east longitude and time zone of the place a chart or
  transit is computed for.
- **Drik/Lahiri Profile:** The existing modern Swiss Ephemeris + Lahiri preset.
- **SSS/Makaranda Profile:** `surya_siddhanta_makaranda_v1`, the preset for the
  new standalone Sri Surya Siddhanta generalized-Makaranda implementation.
- **Sunrise/Sunset Event:** The UT instant at which the chart's Lagna reaches the
  Sun (sunrise) or the point opposite it (sunset), found by JHora's event search
  (memo §11.1).
- **True Sidereal Solar Year:** One complete sidereal revolution of the SSS Sun.
  It is a solved Sun-longitude event, not the current `365.2425`-day constant or
  another fixed number of days. JHora 8.0 calls this year type 3, labelled "Using
  true sidereal solar years", and finds each instant with the search in memo §9.
- **Oracle Fixture:** A version-controlled birth input and expected JHora output
  used solely to verify our independent implementation.

## Requirement 1: Independent Calculation Systems

**User story:** As a practitioner, I want to generate charts under different
calculation systems (today Drik/Lahiri and SSS/Makaranda; later KP and others)
so that one system never silently changes or reinterprets another.

### Acceptance criteria

1. The engine SHALL define stable preset IDs `drik_lahiri_v1` and
   `surya_siddhanta_makaranda_v1`. Each maps to one Calculation Settings record
   and keeps its current meaning.
2. Every compute-path chart SHALL carry its immutable Calculation Settings
   record, the version of each component, and the preset ID when a preset was
   used.
3. The SSS planetary model SHALL compute its planetary longitudes, nodes,
   ayanamsa, Lagna, sunrise and sunset without calling Swiss Ephemeris.
4. **Drik is unchanged.** The current Swiss/Lahiri result SHALL remain equal to
   its existing regression fixtures and preserve its existing route behaviour
   whenever `drik_lahiri_v1` is selected. This feature SHALL NOT change any Drik
   output, including where the review found Drik differs from JHora; those items
   are listed under Out of Scope for the separate Drik review.
5. A settings selection SHALL never alter an existing saved chart. Saving the
   same birth details under other settings SHALL produce a distinct chart
   identity.
6. Paste-path charts SHALL not be labelled as SSS/Makaranda unless their supplied
   source explicitly proves that preset. Existing paste charts remain external/
   unspecified provenance.
7. **Independent axes.** Calculation Settings SHALL keep these axes independent:
   planetary model, ayanamsa definition and adjustment, node model, house
   system, sunrise definition, and Vimshottari year basis. Adding a value to one
   axis SHALL NOT require new code paths for every combination.
   - **Year basis values.** This feature has two:
     - `gregorian_mean`: 365.2425 days, today's Drik rule;
     - `true_sidereal_solar_revolution`: JHora year type 3.

     The axis SHALL later take JHora's other year types (memo §9):
     - 0: mean tropical, 365.24219 days;
     - 1: 360 days;
     - 2: a custom length;
     - 4: 354.36708 days;
     - 6: mean sidereal, 365.256364 days;
     - 7: true tropical, a search against the Spica-fixed ayanamsa.

     `gregorian_mean` is not one of JHora's year types. Whether Drik should move
     to JHora's type 0 is a question for the Drik review.
8. **Supported combinations.** The engine SHALL accept only combinations on an
   explicit supported list, and SHALL reject any other with a typed validation
   error (HTTP 400) naming the axis. This feature supports exactly the two
   presets. The settings phase extends the list; it is not part of this feature.
   - **Admission rule.** A combination, or a new value on any axis, joins the
     list only when all of these hold:
     1. its rules are traced from `jhora.exe` and written up in a dated memo
        under `docs/reference/`, with provenance for each rule;
     2. JHora output for it is captured from at least two charts and
        transcribed as fixtures with a recorded review;
     3. tests reproduce those fixtures within the agreed tolerances;
     4. every existing preset's regression tests still pass unchanged;
     5. the change is documented per the CLAUDE.md documentation table.
   - **Future presets** follow the same rule. Examples: a "Parashari Lahiri"
     preset (the current `drik_lahiri_v1`) and a "KP" preset (Drik + KP
     ayanamsa + Placidus houses + KP features).
9. **No identity checks in features.** Derived modules, routes, MCP tools and UI
   SHALL decide behaviour from the settings record and the components'
   declared capabilities, not by comparing preset IDs. Every label (system,
   ayanamsa, year basis) SHALL be derived from the settings.
10. **No fail-open.** Registering the SSS planetary model SHALL ship, in the same
    change, with explicit guards in every route and MCP tool that would
    otherwise compute an unsupported or Drik-only result for SSS settings. An
    unsupported request SHALL get a typed 422 (or a structured MCP unsupported
    result), never a Drik-derived value. This includes at least:
    - `POST /api/compute`, which today always computes Vimshottari with
      `YEAR_DAYS` and Chara Dasha;
    - `POST /api/compute/varshaphal`, which today checks the profile resolves
      but then drops it;
    - `POST /api/timeline` and Duration Analysis;
    - saved-chart Gochar, which today always uses Drik;
    - the AI Analysis route's Vimshottari rebuild;
    - the matching MCP tools.

## Requirement 2: SSS/Makaranda Astronomy Contract

**User story:** As a practitioner following the Makaranda tradition, I want the
engine to calculate the same foundational chart as the selected JHora method.

### Acceptance criteria

1. The SSS/Makaranda provider SHALL implement the generalized Makaranda version
   of Sri Surya Siddhanta for all nine grahas and the Lagna.
   - **Birth range:** birth instants from 1800-01-01 through 2399-12-31
     inclusive. A birth outside it SHALL fail with a typed range error.
   - **Evaluation range:** internal evaluations SHALL be allowed from 1650-01-01
     through 2549-12-31. This covers the Vimshottari tree, which starts up to
     about 20 years before birth and runs 120 years after it, and transit scans.
     An evaluation outside it SHALL fail with a typed range error.
   - **Latitude:** |φ| < 66°. At |φ| ≥ 66° the SSS Lagna is undefined (memo §8),
     so a request SHALL fail with a typed validation error.
   - Nothing SHALL fall back to Drik/Swiss.
   - These limits are VedicMojoAI product choices. JHora 8.0 only excludes
     pre-Kali dates in SSS mode.
2. The provider SHALL use the Sri Surya Siddhanta ayanamsa with a zero additional
   correction. It SHALL expose the computed ayanamsa value and its provenance.
3. The SSS node SHALL come from the memo §3 node revolution count: **Ketu = the
   node value and Rahu = node + 180°**, both normalized to `[0, 360)` (memo §4).
   Both SHALL report retrograde. JHora reports 0 for all SSS speeds, so the
   nodes' negative uniform speed is a VedicMojoAI-derived value.
4. The provider SHALL retain fractional birth seconds end-to-end. For example,
   the India fixture's `.jhd` time `0.000167` means 0 h 00.0167 min, which is
   **00:00:01.002**. It SHALL not be silently rounded to a whole second by an
   input validator, UTC/JD conversion, identity hash, persistence mapper, or
   Dasha-seed operation.
5. The provider SHALL produce normalized absolute sidereal longitude, sign,
   degree-in-sign, house, retrograde state, and any speed data required by
   downstream deterministic modules.
   - **Retrograde** SHALL follow JHora's śīghra-anomaly limits (memo §4), not the
     sign of a speed. This applies to **every** SSS retrograde flag: natal,
     current transits, Gochar, Sade Sati and the Duration Analysis overlay. The
     SSS model SHALL return the flag; consumers SHALL NOT infer it from speed.
   - **Speed** SHALL be a numeric derivative of the SSS model, documented as a
     VedicMojoAI choice because JHora has none. Its sign does not change exactly
     at the śīghra limit, so a retrograde flag can coexist with a small positive
     speed; consumers SHALL tolerate that.
6. The profile SHALL use whole-sign houses. House derivations after the ascendant
   is calculated SHALL remain profile-independent arithmetic.
7. The SSS/Makaranda profile SHALL use JHora's SSS sunrise rules, never the
   Swiss/precise astronomical sunrise, which puts the Lagna machinery and special
   lagnas 24′–55′ away from JHora. There are two levels:
   - **Inside the Lagna:** the **SSS siddhantic sunrise** (memo §7): the SSS
     Sun's centre, no refraction, 6h ± cara in local apparent time, with the
     anchor rule of memo §8.
   - **Sunrise and sunset instants** for every other use (day/night, weekday,
     special lagnas, upagrahas, Kala Bala): the **event search** of memo §11.1.
     Sunrise is the UT instant at which the SSS Lagna reaches the SSS Sun;
     sunset is the instant it reaches the Sun + 180°. The birth's Vedic day
     starts at the sunrise before the birth. The search SHALL follow memo
     §11.1 exactly:
     - search backward from the birth for the sunrise, then forward from it for
       the sunset, then forward from that for the next sunrise;
     - 2-hour scan steps;
     - the §9 refinement, stopped at a 1/15-second bracket;
     - take the later end;
     - round-trip the result through local date and time.

     An exact root finder is not acceptable, because it moves the fast points
     (Vighati Lagna, Pranapada) by up to about 2″.
   - **Sunrise definition:** this preset fixes the disc centre (JHora's offset
     `h₀ = 0`), which both fixtures match. JHora's limb and refraction options
     are a future value of the sunrise-definition axis.
   - **`sunriseMode: 'jhora'`** (06:00) SHALL still be rejected with a typed
     validation error for this profile, and a negative elapsed-sunrise value SHALL
     never be normalized by adding 24 hours.
   - **Polar latitudes** are excluded by criterion 2.1 (|φ| < 66°). Within that
     range tan δ·tan φ stays inside (−1, 1), so JHora's 900-pala branch and its
     undefined case cannot occur.
   - **Loop limits:** JHora's sunrise and Lagna loops have no iteration limit.
     VedicMojoAI SHALL cap them and raise a typed error if a cap is reached; the
     cap SHALL be far above the iterations the fixtures need.
8. The Drik-only JHora controls shown in the reference UI (apparent/true
   position, refraction, aberration, gravitation, and nutation) SHALL NOT be
   represented as SSS/Makaranda settings; JHora explicitly declares them
   irrelevant while SSS is active. JHora's **sunrise definition** is not one of
   them: it does apply in SSS mode (criterion 7).
9. The existing Drik `sunriseMode: 'jhora'` convention SHALL remain numerically
   unchanged: its anchor is the most recent local 06:00 at or before birth. A
   pre-06:00 Drik/JHora regression fixture SHALL prove that extracting the sunrise
   provider does not change that result.
10. **Observer-bound evaluation.** SSS longitudes and the SSS ayanamsa depend on
    the observer's east longitude (memo §2): the Moon moves by about 3″ for Delhi
    and about 4.8′ for New York at the same UT instant. Therefore:
    - every SSS evaluation SHALL take an observer (latitude, east longitude,
      time zone), and the provider interface SHALL make a location-free SSS
      evaluation impossible by type;
    - the natal chart, its Vimshottari search, current transits, Sade Sati,
      Gochar and the Duration Analysis overlay SHALL use the chart's birth
      place (a product decision; JHora lets the user change the transit place);
    - no SSS path SHALL use a default place such as the Delhi fallback in the
      current transit code.

## Requirement 3: Vimshottari Contract

**User story:** As a practitioner, I want dasha dates to follow the same calendar
convention as the SSS reference chart rather than merely use a changed Moon
longitude with the old year constant.

### Acceptance criteria

1. SSS/Makaranda Vimshottari SHALL start from Janma Tara (Moon) in the Rasi/D1
   chart.
2. It SHALL use the standard Krittika-to-Sun nakshatra ownership allocation.
3. It SHALL use the normal zodiacal direction, not the antizodiacal option.
4. Antardashas SHALL start from the running dasha lord and proceed forward in the
   order recorded by the JHora reference.
5. It SHALL use true sidereal solar years: one dasha year is one complete
   sidereal revolution of the SSS Sun. Each boundary SHALL be found with JHora's
   year-type-3 search (memo §9). It SHALL not be calculated by multiplying by a
   fixed day count. The search:
   - starts at birth + years × 365.24219 days + 30 days;
   - steps back 10 days at a time until the Sun crosses its target, which is
     natal Sun + 360° × years;
   - refines with interpolation and 1/1024 and 1/16 probes, falling back to
     bisection, down to a 1-second bracket;
   - returns the **later** end of that bracket.

   The Sun at each trial instant SHALL go through the full SSS chain: day count,
   equation of time and ayanamsa at that instant, then the true Sun. The search
   SHALL use the chart's observer (criterion 2.10) and time zone, which the memo
   §9 guess round-trips through local time.

   The balance of the first dasha SHALL come from the engine's shared
   `locateInNakshatra()`, which is the project's only nakshatra arithmetic. The
   memo §9 balance expression agrees with it to well under a microsecond of
   dasha time, so it SHALL NOT be reimplemented separately.
6. `YEAR_DAYS = 365.2425` SHALL remain available only to `drik_lahiri_v1` and
   MUST NOT be implicitly reused for SSS.
7. The implementation SHALL make the SSS Sun-longitude/root-finding calendar
   strategy explicit and unit-test it independently of Moon/nakshatra selection.

## Requirement 4: Derived Natal Data

**User story:** As a practitioner, I want all generated data to arise from one
profile-consistent natal foundation.

### Acceptance criteria

1. Nakshatras, padas, sub-lords, vargas, karakas, Ashtakavarga, upagrahas,
   special lagnas, arudhas, strengths, relationships, Jaimini, Bhava Bala, and
   yogas SHALL consume SSS/Makaranda natal positions when this profile is
   selected, subject to criteria 2 and 6.
2. **Sunrise-based points** follow memo §11, using the sunrise and sunset events
   of criterion 2.7. Let `S` be the SSS Sun at the sunrise event and `e` the
   clock hours from that sunrise to the birth:
   - Bhava, Hora and Ghati Lagna: `S + 15°·e`, `S + 30°·e`, `S + 75°·e`.
   - Pranapada: natal SSS Sun + `300°·e` + 0°, 240° or 120° for a movable,
     fixed or dual natal-Sun sign.
   - Gulika and Mandi: the SSS Lagna at the start and at the middle of Saturn's
     eighth of the day or night. Day parts start from the weekday lord; night
     parts start from the fifth lord, counting the weekday lord as first.
   - Bhrigu Bindu: the forward midpoint `Rahu + N(Moon − Rahu)/2`.
   - Indu Lagna: the sign from the usual Indu rule, with the **Moon's degree**
     within the sign. Varnada Lagna: the sign from the usual Varnada rule, with
     the **Lagna's degree** within the sign. Both rules come from one chart
     (memo §11.2) and are not yet confirmed in code.
   - These rules SHALL be implemented as **model-neutral functions** that take
     the sunrise and sunset instants, the Sun, and a "Lagna at instant"
     function as inputs. SSS uses them now. Drik keeps its existing formulas
     until the separate Drik review (criterion 1.4).
   - **Regression assertions:** India's Bhava and Hora Lagna SHALL prove that a
     pre-sunrise birth anchors to the preceding day's sunrise. An
     elapsed-sunrise `+24h` recovery branch is forbidden on this path.
   - **Tolerance:** 0.01″, like the natal values (criterion 8.4).
   - **Kunda Lagna** is untraced and SHALL be unsupported for SSS: omitted with
     a stated reason, never a copy of Ghati Lagna.
3. Existing Drik/Lahiri algorithms SHALL remain unchanged unless a profile input
   is explicitly threaded through them.
4. A result, report, or AI prompt SHALL never combine natal data from one profile
   with a dasha tree, transit overlay, or derived table from another profile.
5. Chara Dasha and Varshaphal/Varsha Pravesh SHALL be unsupported for
   `surya_siddhanta_makaranda_v1` in the initial release. Their respective
   Drik-only `YEAR_DAYS` and `365.25636` rules SHALL NOT be silently reused.
   They may be enabled only after a separately approved SSS temporal convention
   and JHora oracle fixtures establish the required rule. The Varshaphal HTTP
   route SHALL return HTTP 422 with
   `PROFILE_TEMPORAL_CONVENTION_UNRESOLVED`; the `get_chara_dasha` and
   `compute_varshaphal` MCP tools SHALL return a structured unsupported result
   carrying that code; and their UI tabs SHALL render an unavailable state. No
   unsupported SSS request may throw an unhandled error or receive a Drik result.
   The Varshaphal route SHALL pass the request's settings into the computation
   rather than only checking that they resolve (criterion 1.10).
6. **Shadbala and Bhava Bala** for SSS SHALL be computed with the existing
   algorithms from SSS inputs:
   - SSS positions, numeric speeds and śīghra retrograde flags;
   - SSS sunrise and sunset events in place of the current sunrise + 12 h sunset.

   JHora's SSS rules for these are untraced (memo §11.3), and no JHora
   reference value exists. The results SHALL therefore carry a visible
   `jhoraVerification: 'unverified'` status in the chart, the UI, the
   Copy-for-AI text and the AI Analysis input, until they are traced and
   checked. They are not blocked, because Wave 1's deterministic foundation
   needs them.

## Requirement 5: Transits, Gochar, and Duration Analysis

**User story:** As a practitioner, I want timing views and duration analysis to
use the same astronomy as the natal chart they explain.

### Acceptance criteria

1. Current transits, Sade Sati, and Gochar occupancy ranges SHALL select the
   saved chart's calculation profile. Profile-sensitive unsaved-input routes
   (`POST /api/gochar`, `POST /api/timeline`, applicable compute routes, and
   MCP `chart.ts`) SHALL accept a validated optional profile ID and default it to
   `drik_lahiri_v1`; saved-chart routes SHALL use the saved profile as the source
   of truth. The unsupported SSS Varsha Pravesh endpoint SHALL fail as specified
   in Requirement 4.5.
2. The SSS/Makaranda transit provider SHALL evaluate its own longitudes and
   derive speeds numerically when required by ingress scanning; it SHALL not call
   the Swiss sidereal projection as a substitute. It SHALL use the chart's
   observer (criterion 2.10) and the śīghra retrograde rule (criterion 2.5).
   The Duration Analysis overlay SHALL pass the chart's settings and birth place
   for SSS. For Drik it keeps today's behaviour, including the Delhi default,
   until the Drik review (criterion 1.4).
3. Gochar response labels, page labels, reports, and MCP output SHALL identify the
   selected profile, rather than hard-code “Lahiri.”
4. After the fractional-dasha validation gate in criterion 7 has passed, Duration
   Analysis SHALL use the saved chart's profile-specific dasha tree and
   profile-specific transit overlay.
5. A duration-analysis run, report, and follow-up context SHALL retain the chart
   profile provenance used at launch.
6. SSS duration scores SHALL be labelled `profile_recalibration_pending` and
   SHALL NOT be presented as calibrated until an independent SSS back-test has
   established profile-specific weights and acceptance evidence.
7. The reference bundle supplies displayed Antardasha and Pratyantardasha
   expansions for India and Mojo. Until their test-only fixture transcription is
   implemented and all fractional-boundary assertions pass, an SSS chart SHALL
   persist an explicit MD-only Dasha tree: each Mahadasha has `antardashas: []`
   and the tree has `fractionalDashaStatus: 'unvalidated'`. Chart list/detail and
   natal AI Analysis SHALL remain available and visibly report that status; chart
   summaries SHALL omit active AD/PD timing rather than infer it. Dasha-integrity
   checks SHALL still enforce Mahadasha chronology, but SHALL skip only the
   AD/PD-completeness checks while this marker is present; the full checks remain
   mandatory for `fractionalDashaStatus: 'complete'`. `get_dasha_tree`,
   `get_active_dasha`, `POST /api/timeline`, and `POST /api/duration-analysis`
   SHALL check the marker before a slicer is called and return the structured code
   `PROFILE_FRACTIONAL_DASHA_UNVALIDATED` (HTTP 422 for HTTP routes; an equivalent
   structured unsupported result for MCP). Dasha/Duration UI surfaces SHALL show
   an unavailable state. This gate is independent of the score-recalibration label.

## Requirement 6: Persistence, Identity, and API

**User story:** As a practitioner, I need historical chart work to remain
reproducible while independently saving an SSS rendition of the same birth data.

### Acceptance criteria

1. `UnifiedChart` SHALL gain explicit profile/provenance fields through a Prisma
   migration. Existing compute charts SHALL be backfilled as `drik_lahiri_v1`;
   no numerical data or existing hashes are recalculated in that migration.
2. Canonical compute chart hashing and deduplication SHALL include the
   Calculation Settings in addition to the birth input and sunrise convention,
   using a documented stable, sorted-key canonical serializer.
   - It SHALL hash only the closed, validated settings schema and the component
     versions; it SHALL NOT hash an open-ended JSON snapshot.
   - To retain legacy Drik deduplication, the `drik_lahiri_v1` settings SHALL
     deliberately use the exact pre-migration compute-hash payload.
   - All other settings SHALL use a versioned canonical identity. Two different
     settings records SHALL never share a hash, whether or not they came from a
     preset.
3. Wave-1 caching, legacy-Chart compatibility records, and any cache key derived
   from a chart SHALL be profile-safe.
4. `POST /api/compute` and `POST /api/unified-charts/from-compute` SHALL accept a
   validated profile selection, defaulting to `drik_lahiri_v1` until an explicit
   product decision changes that default.
5. List, detail, report, and MCP payloads SHALL return both a stable profile ID and
   human-readable profile label.
6. Changing a calculation profile from the UI SHALL create a new chart rather
   than use the existing in-place birth-data edit path.
7. Matchmaking inputs SHALL require the same Calculation Settings and component
   versions for both charts. `POST /api/matchmaking` and
   `POST /api/matchmaking/preview` SHALL reject a mixed-profile pair with HTTP
   422 and a clear practitioner-facing explanation; they SHALL neither compute nor
   persist a mixed-profile score.

## Requirement 7: UI and Practitioner Safety

**User story:** As a practitioner, I need to see exactly which calculation system
produced a chart and compare independent charts without ambiguity.

### Acceptance criteria

1. The generation form SHALL offer the two presets with concise, accurate
   descriptions. The settings phase replaces this with independent selectors
   (planetary model, ayanamsa, and later others) over the supported-combination
   list; the form and its state SHALL be built so that change adds selectors
   rather than rewriting the form.
2. Chart pages, tables, dasha, transits, reports, copy-for-AI output, and exports
   SHALL display profile label and ayanamsa without calling an SSS chart “Lahiri.”
3. Existing Lahiri charts SHALL remain selectable and viewable without migration.
4. The UI SHALL offer a non-destructive route to generate a second profile chart
   from the same birth details; a comparison view is a later increment, not a
   prerequisite for the first SSS release.
5. Accessibility and state-management patterns SHALL follow
   `.kiro/skills/ai-frontend.md` and its focused guides.

## Requirement 8: Oracle Validation and Guardrails

**User story:** As a maintainer, I need objective regression gates so an astronomy
change cannot silently drift from the agreed reference calculation.

### Acceptance criteria

1. The user-provided India and Mojo source records and JHora screenshots SHALL be
   preserved under `docs/reference/surya-siddhanta-makaranda/`.
2. Automated tests SHALL use independently transcribed expected values; tests
   SHALL never parse the JHora screenshots at runtime.
3. Before release, fixture transcriptions SHALL receive a two-pass human audit.
   The checked-in fixture record SHALL identify the evidence source, reviewer
   status, and any unresolved reading; automated tests SHALL use only that audited
   transcription.
4. The natal-graha, node and Lagna values for both fixtures SHALL match the
   reference display within **0.01″**, JHora's display precision. The memo's
   rules reproduce them within 0.005″.
   - **Ayanamsa** SHALL be exposed and formula-unit-tested. Its expected values
     are India 21°43′29.86″ and Mojo 22°16′35.99″, from memo §6. It becomes a
     direct fixture assertion once a JHora capture of the displayed ayanamsa is
     supplied.
   - **Points from SSS values only** (Bhrigu Bindu, Dhooma, Vyatipata, Indu,
     Varnada, Sree) SHALL match within 0.01″.
   - **Sunrise-based points** (Bhava, Hora and Ghati Lagna, Pranapada, Gulika,
     Mandi) SHALL match within **0.01″**, using the exact memo §11.1 search.
     Its emulation reproduces them within 0.0074″. Two JHora screens show
     these points 0.01″ apart; the fixtures use the natal screen (fixtures.md).
5. Calendar-mapping dasha tests, seeded with an accepted fixture Dasha start,
   SHALL reproduce all subsequent displayed Maha Dasha boundaries within
   **±2 seconds**, with the expected lord sequence and order.
   - **Why ±2 s:** JHora's own search stops at a 1-second bracket and returns its
     later end, then displays whole seconds.
   - **Limitation:** this isolates the solar-year calendar, but cannot by itself
     reject a fixed-day model. The fractional tests in criteria 6 and 12 provide
     that discrimination.
6. End-to-end Moon → Dasha tests SHALL reproduce every displayed MD/AD/PD
   boundary within **±2 seconds**. The traced Moon is accurate to about 10⁻⁸°,
   so end-to-end precision matches the seeded test.
   - These tests SHALL include India's fractional Saturn-balance interval.
   - They SHALL prove that the fixed-day `YEAR_DAYS = 365.2425` mapping misses
     the JHora Dasha seed by at least 60 hours.
7. Fixture tests SHALL prove Maha Dasha chronology (no gaps or overlaps) and
   classical-duration consistency under the SSS solar-revolution mapping.
8. Tests SHALL prove that Drik/Lahiri fixture behavior remains unchanged.
9. Tests SHALL prove profile hashing/cache separation: identical birth input under
   the two profile IDs cannot collide.
10. Tests SHALL verify that no SSS provider path calls Swiss Ephemeris at all.
    That includes planetary, house, sidereal, rise/set and Julian-day APIs. The
    SSS sunrise is provider-owned, so there is no native boundary exception. The
    provider's own Julian Day arithmetic SHALL use the `julday`/`revjul` formulas
    in memo §1, in pure TypeScript.
11. Tests SHALL exercise the memo §9 year search across the supported range. That
    includes positive and negative fractional-year targets, bracketing before the
    seed, a rollover at 0°/360°, and the later-endpoint result.
12. Before the fractional-dasha validation gate is lifted, test fixtures SHALL
    transcribe and assert every displayed Antardasha and Pratyantardasha boundary
    in the India and Mojo expansions, including lord order and contiguity.
13. **Observer tests** SHALL prove that the same UT instant at two east
    longitudes gives SSS Moon and Sun longitudes that differ by the memo §2
    amount, and that the transit, Gochar, Duration Analysis and dasha paths pass
    the chart's birth place.
14. **Fail-closed route tests** SHALL cover every route and MCP tool named in
    criterion 1.10. With the SSS model registered, each SHALL return its typed
    422 or structured unsupported result for every SSS feature that is not yet
    supported.
15. **Range and limit tests** SHALL cover both inclusive edges and the first
    value outside the birth range, the evaluation range and the latitude limit,
    plus the sunrise and Lagna loop caps.

## Requirement 9: Documentation and Rollout

1. The implementation change SHALL update `Agents.md`, `.kiro/skills/`,
   `docs/ERD.md`, `docs/HLD.md`, `docs/DFD.md`, `Claude.md`, and current
   calculation documentation in the same change, as applicable. It SHALL update
   `docs/ChartInputV1_schema.md` and make `ChartInputV1.meta.system`
   profile-aware rather than a Lahiri-only literal.
2. Documentation SHALL distinguish **current behavior** (Drik/Lahiri) from the
   **planned/implemented SSS profile**. A planned feature MUST NOT be presented as
   already live.
3. The feature SHALL roll out with Drik/Lahiri remaining the default and with no
   backfill or overwrite of saved charts.

## Out of Scope

- Replacing the existing Drik/Lahiri profile or changing its calculations.
- Treating the Swiss `SE_SIDM_SURYASIDDHANTA` ayanamsa setting as a full SSS
  planetary engine, or as JHora's SSS ayanamsa. They are different definitions:
  21°01′ against 22°39′ for 2009.
- Runtime dependence on JHora, PyJHora, screenshots, or other external desktop
  software.
- A general `.jhd` file-import feature. The supplied `.jhd` files are reference
  inputs for this implementation, not an API contract.
- Enabling SSS Chara Dasha or Varshaphal/Varsha Pravesh before their separate
  temporal-rule and oracle-fixture decision.
- **Further systems and settings values:** KP (Placidus cusps, sub-lord
  significators, ruling planets), the SSS house system, other ayanamsas, other
  combinations of model and ayanamsa, and other sunrise definitions. This
  feature only shapes the interfaces so they can be added.
- **Drik differences from JHora found by the 2026-11-23 review.** They are left
  unchanged here (criterion 1.4) and belong to the separate Drik review against
  `jhora.exe`, which needs Drik + Lahiri JHora captures of India and Mojo:
  - Pranapada adds vighatis ÷ 15 *degrees*; JHora adds 2° per vighati.
  - Gulika/Mandi assume sunrise at 06:00 and sunset at 18:00 and add a day
    fraction to the natal Lagna; JHora takes the Lagna at the start or middle of
    Saturn's part, using the real sunrise and sunset.
  - Kunda Lagna is a copy of Ghati Lagna.
  - Shadbala Kala Bala uses sunrise + 12 h as sunset, the civil clock for
    Natonnata, and a fixed 14 April in the server's time zone for Abda.
  - Bhrigu Bindu is the plain average of the Moon and Rahu longitudes, which is
    180° off the forward midpoint when the Moon's longitude is below Rahu's.
  - Indu and Varnada Lagna are placed at the start of their sign; JHora keeps
    the Moon's and the Lagna's degree within the sign.
  - The Duration Analysis transit overlay uses Delhi instead of the birth place.
