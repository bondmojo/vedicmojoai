# Review: VedicMojoAI's SSS work against JHora 8.0

**Dates:**
- First review 2026-11-22: sections A–E.
- Second review 2026-11-23: section F, with dated notes in A–E.

**Basis:** `jhora-8.0-sss-formula-memo-2026-11-22.md` (traced from `jhora.exe` 8.0), plus numeric checks against the India and Mojo fixtures. The second review also re-read the decompiled sunrise path and mapped how every app module gets its astronomical values.

**Scope:** only the Sri Surya Siddhanta work in VedicMojoAI. That covers spec Tasks 1–2 and their supporting code, fixtures, harness and docs, plus the SSS spec itself, on branch `feature/sss-jhora-fixes`. Nothing in the repo was changed by the reviews themselves.

> **Status.**
> - **First review:** A1–A5, B1–B3, B7–B9 and the profile part of B1 were applied in commit `b833a48`: fixtures, profile `sunriseConvention`, harness tolerances and the spec/docs.
> - **Second review:** section F's findings are applied in the spec, memo and fixtures (commit `316f1e4`). The spec now uses a multi-system settings design.
> - **After the build** (branch `claude/angry-matsumoto-74b0dd`): F18–F20 are applied. The sunrise search is fully traced, Indu/Varnada degrees are recorded, and the Rahu pada is corrected.
> - **Not yet built:** C2–C4 and the code side of F are for the SSS provider build (spec Tasks 3.0–5).

**Severity:**
- **Blocker:** would make an SSS implementation fail against JHora, or return wrong results.
- **Fix:** wrong, but limited in impact.
- **Note / OK:** a decision to record, or already matches JHora.

## A. Reference data (fixtures)

| # | Finding | Where | Severity |
|---|---|---|---|
| A1 | **India birth time is wrong.** `.jhd` time is `h.mm` with decimal minutes, so `0.000167` = 0 h 00.0167 min = **00:00:01.002**, not 00:00:00.6012. Natal values move under 1″ (the Moon by 0.24″), but every **dasha boundary moves by about 46 minutes**, because the Moon's nakshatra balance is that sensitive. *Applied.* | `fixtures.md` (Fixture A "Saved local time"); `engine/compute/__fixtures__/suryaSiddhantaMakaranda.ts` | **Blocker** |
| A2 | **India PD Moon starts 2027-05-25 14:32:38**, not 14:32:23 (the Sun PD's end too). The screenshot `india-mars-saturn-ad-pratyantardashas.png` shows 14:32:38. *Applied.* | both fixture files | Fix |
| A3 | **Mojo Jupiter AD starts 2016-12-06 06:25:34**, not 06:25:54 (the Rahu AD's end too). The screenshot `mojo-venus-md-antardashas.png` shows 06:25:34. *Applied.* | both fixture files | Fix |
| A4 | **Mojo coordinates are rounded.** The `.jhd` holds 24°53.3167′ N and 74°37.6167′ E (19.002″ and 37.002″); the fixture used 19″ and 37″. That is worth about 1 s on dasha boundaries. Use `d + m/60` from the `.jhd` values. *Applied.* | TS fixture `latitude`/`longitude` | Fix |
| A5 | **Explanation of `.jhd` fields.** fixtures.md explained only the longitude format. Time and time zone are also `h.mm` with decimal minutes, and east values are negative. Document all fields so A1 can't recur. *Applied.* | `fixtures.md` "Source and precision" | Fix |
| A6 | **Retrograde flags on the nodes.** The fixture marks Rahu/Ketu retrograde. JHora's SSS routine sets the node flag to 0, but its display convention and VedicMojoAI's both treat nodes as retrograde. No change needed; just don't test it against JHora's internal flag. | TS fixture | OK |
| A7 | *(2026-11-23)* **Mojo Bhrigu Bindu is Libra 16°42′54.86″**, not 16°26′54.86″; the additional-points screenshot shows 16°42′. *Applied.* See F4. | both fixture files | Fix |
| A8 | *(2026-11-23, after the build)* **Mojo Rahu is Rohini pada 2**, not 3. Both Mojo screenshots show 2, and Taurus 15°28′31.31″ lies in pada 2. Every other transcribed pada was rechecked against its longitude. *Applied.* See F20. | both fixture files | Fix |

## B. Profile and spec decisions

| # | Finding | Where | Severity |
|---|---|---|---|
| B1 | **The SSS sunrise is siddhantic, not Swiss.** JHora computes the Lagna from its own SSS sunrise (memo §7): Sun's centre, no refraction, declination from the SSS Sun, 6h ± cara in apparent time. With the precise Swiss sunrise plus the SSS Sun, the special lagnas are off by 24′–55′. So the rule "SSS always uses the precise astronomical sunrise instant" is wrong for JHora. mojo-settings.md's "sunrise near 05:47" is correct, but that is the SSS sunrise; Swiss gives a time about 3.7 min different. *Applied.* **2026-11-23:** the first review said the special lagnas use this same sunrise with mean-time elapsed. In fact their sunrise *instant* comes from JHora's event search (memo §11.1), with clock-time elapsed. See F5. | `profiles.ts`; requirements 2.7, Task 4.2; `mojo-settings.md`; `engine/compute/sunrise.ts` | **Blocker** for special lagnas and the Lagna |
| B2 | **Dasha year search.** "True sidereal solar years" matches JHora's year type 3. Task 5.2 asked for a root finder converged "to sub-second resolution", but JHora returns the *later* end of a 1-second search bracket, from a fixed starting rule (memo §9). An exact root finder lands up to about 1 s earlier. Implement memo §9 as written. **`SunAt(J)` must run the full chain** (equation of time and ayanamsa at each instant); without it, dates are minutes off. *Applied in the spec.* | requirements 3.x / tasks 5.2 | Fix |
| B3 | **Acceptance tolerances are out of date.** Achievable now: natal 0.01″ (display precision; the clean-room check got 0.005″), dasha boundaries ±2 s end to end. `fixedYearDaysDifferentialHours: 60` can stay as a guard. *Applied.* **2026-11-23:** sunrise-based points were first set to 0.1″ (F5), then back to 0.01″ once JHora's search was traced (F18). | `sssOracleComparison.ts`; `suryaSiddhantaMakaranda.golden.test.ts`; requirements 8.x | Fix |
| B4 | **SSS ayanamsa is defined.** It is the ±27° libration of memo §6, evaluated at the apparent day count. "No adjustment" and "expose with provenance" can both be done now. Swiss `SE_SIDM_SURYASIDDHANTA` is correctly excluded. | profile ayanamsa | OK |
| B5 | **Mean nodes are correct.** SSS nodes come from the revolution count, with Rahu = node + 180. JHora ignores its true/mean node setting in SSS mode. | profile `nodeModel: 'mean'` | OK |
| B6 | **Whole-sign houses, Moon seed, D1, Krittika, zodiacal-forward Vimshottari** all match the fixture's JHora settings. | profile | OK |
| B7 | **The 1800–2399 supported range is not a JHora limit.** JHora's release notes only exclude pre-Kali dates in SSS mode. Keeping the range is fine as a product choice; label it as ours. *Applied.* **2026-11-23:** it now limits birth dates only; internal calculations may run 1650–2549 (F7). | requirements 2.1 / Task 3.1 | Note |
| B8 | **Polar sunrise.** JHora doesn't raise an error. When tan δ·tan φ ≥ 1 it uses a fixed 900-pala cara, and the p ≤ −1 case is undefined. **Superseded 2026-11-23:** SSS is limited to \|φ\| < 66°, where the Lagna is defined and neither case can occur (F10). `SunriseUnavailableError` is dropped. | requirements 2.1, 2.7 | Note |
| B9 | **The spec's provenance wording was outdated.** "JHora is an acceptance oracle only; MUST NOT decompile", the Task 3 blocker, the handoff "historical Makarandasāriṇī prototype" and the resolver's "Track A/B" are superseded by the 2026-11-20 decision and the memo. The harness's `SssCandidateProvenance` should cite memo sections. *Applied.* | requirements; `docs/SSS_MAKARANDA_*.md`; CLAUDE.md; `sssOracleComparison.ts` | Fix |

## C. Code already implemented (Tasks 1–2)

| # | Finding | Where | Severity |
|---|---|---|---|
| C1 | **Fractional-second time transport works and is needed.** India's birth time is 1.002 s. | `engine/compute/time.ts` | OK |
| C2 | **Julian Day arithmetic differs slightly from JHora's.** `birthInputToPreciseUtcInstant` builds the JD as `dayNumber − 0.5 + seconds/86400`. JHora uses Swiss Ephemeris' `julday(Y, M, D, corr + hour)` (memo §1). They differ by about 1 ulp, which can shift dasha boundaries by roughly 0.05 s. The SSS provider should use the memo §1 formula, in pure TypeScript. | `time.ts`, future SSS provider | Fix (small) |
| C3 | **Provider interface.** The SSS provider must set `retrograde` from the śīghra limits (memo §4), not from speed, and supply a numeric `longitudeSpeed`; JHora reports 0. **2026-11-23: the interface is not enough after all.** `getAyanamsa(jd)` and `longitudeAt(jd, body)` take no location, but SSS values depend on the observer's longitude (F2). Transits also derive retrograde from speed sign (F8). Replaced by the observer-bound `BoundAstronomy` (design "Core Types", Task 3.0). | `astronomy/types.ts`, `drikLahiri.ts`, `transits.ts` | **Blocker** (design) |
| C4 | **The sunrise seam is in the wrong place for SSS.** `resolveExternalSunriseReferences` always returns a Swiss sunrise instant, and only the Sun at that instant is provider-owned. For SSS, the sunrise instant itself must come from the SSS model. **2026-11-23:** that is `BoundAstronomy.dayEvents()`, the memo §11.1 event search, which also gives sunset. | `engine/compute/sunrise.ts`, `computeFullChart` | **Blocker** for special lagnas |
| C5 | **Fail-closed behaviour is right for now.** The SSS profile throws `CalculationProfileUnavailableError`, saving returns 422, and SSS + `sunriseMode: 'jhora'` is rejected. JHora's 06:00 option in SSS mode was not traced. **2026-11-23:** that throw is the only thing keeping several routes from returning Drik results for SSS. It disappears when the provider is registered, so explicit guards must ship in the same change (F1). | `profiles.ts`, `astronomy/index.ts`, `index.ts`, routes | OK now / **Blocker** at registration |
| C6 | **The harness structure works as-is.** The candidate/oracle split and `pass`/`fail`/`candidate_missing`/`oracle_missing` need no changes; only the tolerances (B3) and provenance fields (B9). | `sssOracleComparison.ts`, `scripts/sss-makaranda/compare-pvr-oracle.ts` | OK |
| C7 | **Sun-derived points will follow the SSS Sun.** Dhooma = Sun + 133°20′ and Vyatipata = 360° − Dhooma both match Mojo's fixture exactly with the SSS Sun. Indu, Varnada and Sree Lagna are consistent with the SSS Moon and Lagna. The first review found Bhrigu Bindu off by 0.27° from a plain Moon–Rahu midpoint. **Resolved 2026-11-23:** that was a transcription error (A7); the plain forward midpoint matches exactly. | upagraha/special-point code | OK |

## D. What still needs tracing before full SSS parity

1. ~~**Special-lagna sunrise.**~~ **Resolved 2026-11-23** (F5, F18). The event search is fully traced, and every sunrise-based point matches within 0.01″.
2. ~~**Mandi/Gulika in SSS mode.**~~ **Resolved 2026-11-23** (F5): the Lagna at the start/middle of Saturn's eighth, using the SSS sunrise and sunset events.
3. ~~**Bhrigu Bindu** in SSS mode.~~ **Resolved 2026-11-23** (A7, C7).
4. **SSS speeds.** None exist in JHora; this is a VedicMojoAI decision.
5. **Varshaphal and Chara dasha in SSS mode.** The spec keeps both unsupported.
6. *(2026-11-23)* **Shadbala and Bhava Bala in SSS mode.** Untraced, no reference values; labelled "not JHora-verified" (F9).
7. *(2026-11-23)* **Kunda Lagna, the SSS house system, non-centre sunrise definitions, and other ayanamsas mixed with SSS planets** (memo §11.3).

## E. Suggested order of fixes

1. ~~Correct the fixtures: A1–A5.~~ Done in `b833a48`; A7 in the 2026-11-23 change.
2. ~~Update the profile, spec and docs: B1, B2, B3, B9, and B7/B8 as notes.~~ Done; section F's spec changes in the 2026-11-23 change.
3. Build, in a clean-room session from the memo:
   - Task 3.0: the settings and observer-bound model shape, with Drik bit-identical;
   - Tasks 3.1–3.5: the SSS model, with C2, C3 and C4 folded in;
   - Task 3.6: registration together with the fail-closed guards;
   - Tasks 4–5.
4. Then the settings phase (more ayanamsas and combinations) and the separate Drik review (F3, F17).

## F. Second review, 2026-11-23

The spec was checked against the decompiled code again, beyond what the memo covered. An app-wide scan mapped where every module gets its astronomical values. New hypotheses were checked with throwaway scripts against the screenshots. All findings below are applied in the spec, memo or fixtures unless marked.

| # | Finding | Where applied | Severity |
|---|---|---|---|
| F1 | **Routes would return Drik results for SSS once the provider is registered.** `POST /api/compute` always computes Vimshottari with `YEAR_DAYS` and Chara Dasha. `POST /api/compute/varshaphal` checks the profile resolves, then drops it. Timeline, saved-chart Gochar and the AI Analysis Vimshottari rebuild have the same exposure. Today only the resolver's throw stops this (C5). | requirements 1.10; design "API and UI Design" (`assertFeatureSupported`); Task 3.6; tests 8.14 | **Blocker** |
| F2 | **SSS values depend on the observer's east longitude.** The day count adds eastLon/360 days and the desantara correction doesn't fully cancel it. The Moon moves about 3″ at Delhi and 4.8′ at New York; the ayanamsa by up to about 0.15″. The provider interface had no location, and the Duration Analysis overlay uses a Delhi default. | memo §2; requirements 2.10; design "Core Types" (`BoundAstronomy`); Task 3.0; tests 8.13 | **Blocker** |
| F3 | **Shared app formulas differ from JHora, even for Drik.** Pranapada adds vighatis ÷ 15 *degrees* (JHora: 2° per vighati). Gulika/Mandi use fixed 06:00/18:00 and add a day fraction to the natal Lagna. Kunda Lagna copies Ghati Lagna. Kala Bala takes sunset as sunrise + 12 h and Abda from a fixed 14 April. Feeding SSS values into these would not match JHora. | requirements 4.2 (new model-neutral `sunrisePoints.ts` for SSS), 4.6; Out of Scope lists the Drik side | **Blocker** for SSS parity |
| F4 | **Fifth fixture transcription error:** Mojo Bhrigu Bindu (A7). | fixtures.md, TS fixture, memo §10 | Fix |
| F5 | **Sunrise and sunset instants are an event search** (`FUN_004a1350` → `FUN_0049c0d0` → `FUN_0049c130`). The search finds the UT instant at which the SSS Lagna reaches the SSS Sun, or the Sun + 180°. The checked rules are below. The first version of this finding set a 0.1″ tolerance; F18 replaces it. | memo §11.1–§11.2; requirements 2.7, 4.2, 8.4; Task 4.2–4.3 | Resolves D1–D3 |
| F6 | **The spec never covered sunset.** Day/night, Gulika/Mandi and Tribhaga bala need it. | requirements 2.7, 4.6 | Fix |
| F7 | **Range vs dasha tree.** A dasha tree reaches about 20 years before birth and 120 after, so a 1810 or 2300 birth would fail partway through. Birth and evaluation ranges are now separate. | requirements 2.1; Task 3.1; tests 8.15 | Fix |
| F8 | **Retrograde in transits/Gochar came from the speed sign** (`transits.ts`). The śīghra rule now applies to every SSS flag. | requirements 2.5; design "Transits"; Tasks 3.3, 7.1 | Fix |
| F9 | **Shadbala/Bhava Bala in SSS mode are untraced.** Cheshta bala uses speed, which JHora reports as 0 for SSS; Ayana bala uses 23.44° where SSS uses 24°. They run on SSS inputs, labelled `jhoraVerification: 'unverified'`. | requirements 4.6; Task 4.5 | Note |
| F10 | **The SSS Lagna is undefined at \|φ\| ≥ 66°**, and JHora's sunrise and Lagna loops have no iteration limit. Latitude limit and loop caps added. | memo §7–§8; requirements 2.1, 2.7; tests 8.15 | Fix |
| F11 | **Balance formula vs shared locator.** Task 5.3 required the memo §9 expression, which conflicts with the project rule that `locateInNakshatra()` is the only nakshatra arithmetic. The difference is under a microsecond. The shared locator is used. | requirements 3.5; Task 5.3 | Note |
| F12 | **The native Swiss module loads through `planets.ts`** in every module importing `getSignName`. The isolation test checks calls, not imports, and the pure helpers move out. | design "Engine boundaries", "Validation" 4; Task 3.0 | Note |
| F13 | **Spec contradictions.** Task 4.3 tested Varnada Lagna (which needs the Hora Lagna sign) while Task 4.2 blocked the Hora Lagna; requirement 4.1 listed special lagnas that 4.2 blocked. Resolved by the 4.2 rewrite. | requirements 4.1–4.2; Tasks 4.2–4.3 | Fix |
| F14 | **JHora's SSS house cusps** (MC from time since SSS noon, trisected quadrants) are partly traced. Not needed for whole-sign houses. | memo §8 | Note |
| F15 | **Drik + SSS ayanamsa is traced.** JHora runs the SSS day-count path whenever the SSS ayanamsa is active, even in Drik mode. Not yet checked against a JHora display. | memo §6 | Note (settings phase) |
| F16 | **Multi-system design** (project owner, 2026-11-23). Lahiri, KP, SSS and more, with many ayanamsas, are planned. The spec now uses independent settings axes with presets, an explicit supported-combination list, capability-based gating and settings-derived labels. | requirements 1.7–1.9, glossary; design "Calculation Settings and Presets", "Core Types", "Persistence"; Tasks 3.0, 6.1–6.2, 8.2 | Design |
| F18 | *(After the build.)* **The 0.1″ tolerance was wrong, and JHora's search is now fully traced.** The build session found the exact sunrise and missed Mojo's Bhava/Hora/Ghati/Vighati Lagna and Pranapada by 0.10–1.89″. These residuals are the exact-root figures; 0.1″ could only be met by matching JHora's landing point. The search was then traced in full: sunrise backward from the birth, sunset and next sunrise forward from the previous result, 2-hour steps, the §9 refinement with a 1/15-second bracket, the later end, and a local date/time round trip. The sunrise-definition offsets were traced too. Emulated exactly, every sunrise-based point for both charts matches within 0.0074″. | memo §11.1–§11.2; requirements 2.7, 4.2, 8.4; design "Sunrise", "Validation"; Tasks 3.4, 4.3 | **Blocker** for 0.01″ |
| F19 | *(After the build.)* **Indu and Varnada Lagna keep a degree.** JHora shows Indu Lagna at the Moon's degree within its sign (Mojo Vi 17°57′18.41″, Moon Pi 17°57′18.41″). It shows Varnada at the Lagna's degree (Le 29°36′59.12″, Lagna Ta 29°36′59.12″). The memo said only "as for Drik", and the app's Drik code places both at the start of the sign. These rules rest on one chart; their code was not located. | memo §11.2; requirements 4.2, Out of Scope (Drik); Task 4.2 | Fix |
| F20 | *(After the build.)* **Sixth fixture transcription error:** Mojo Rahu pada (A8). | fixtures.md, TS fixture, memo §10 | Fix |
| F17 | **Drik is unchanged in this work.** Drik differences found here are left for the separate Drik review against `jhora.exe`. That review needs Drik + Lahiri JHora captures of India and Mojo. The differences are F3's formulas, the Bhrigu Bindu averaging convention, the Indu and Varnada degrees (F19), and the Duration Analysis Delhi default. | requirements 1.4, Out of Scope | Decision |

**Rules checked under F5 and F18** (with the search emulated exactly):
- **Bhava, Hora, Ghati and Vighati Lagna:** `S + 15/30/75/300°·e`, where `S` is the SSS Sun at sunrise and `e` the clock hours since sunrise. All within 0.0074″ for both charts.
- **Pranapada:** natal Sun + 300°·e + 0°, 240° or 120° for the natal Sun's sign type. Mojo within 0.0024″.
- **Gulika and Mandi:** the Lagna at the start and middle of Saturn's eighth of the day or night. Both charts within 0.0051″.
- **Bhrigu Bindu:** a plain forward midpoint, exact for Mojo.
- **Indu and Varnada:** the Moon's and the Lagna's degree within the sign, exact for Mojo (F19).
