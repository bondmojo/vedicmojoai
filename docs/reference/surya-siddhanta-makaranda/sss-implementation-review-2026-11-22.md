# Review: VedicMojoAI's existing SSS work against JHora 8.0

**Date:** 2026-11-22.
**Basis:** `jhora-8.0-sss-formula-memo-2026-11-22.md` (traced from `jhora.exe` 8.0), plus numeric checks against the India and Mojo fixtures.
**Scope:** only the Sri Surya Siddhanta work already in VedicMojoAI. That covers spec Tasks 1–2 and their supporting code, fixtures, harness and docs, on branch `feature/suryasiddhantam`. Nothing in the repo was changed by the review itself.

> **Status:** in the change that added this copy, A1–A5, B1–B3, B7–B9 and the profile part of B1 were applied: fixtures, profile `sunriseConvention`, harness tolerances and the spec/docs. C2–C4 and the remaining items are for the SSS provider build (spec Tasks 3–5).

**Severity:**
- **Blocker:** would make an SSS implementation fail against JHora.
- **Fix:** wrong, but limited in impact.
- **OK:** matches JHora.

## A. Reference data (fixtures)

| # | Finding | Where | Severity |
|---|---|---|---|
| A1 | **India birth time is wrong.** `.jhd` time is `h.mm` with decimal minutes, so `0.000167` = 0 h 00.0167 min = **00:00:01.002**, not 00:00:00.6012. Natal values move under 1″ (the Moon by 0.24″), but every **dasha boundary moves by about 46 minutes**, because the Moon's nakshatra balance is that sensitive. | `fixtures.md` (Fixture A "Saved local time"); `engine/compute/__fixtures__/suryaSiddhantaMakaranda.ts` (`time: '00:00:00.6012'`) | **Blocker** |
| A2 | **India PD Moon starts 2027-05-25 14:32:38**, not 14:32:23 (the Sun PD's end too). The screenshot `india-mars-saturn-ad-pratyantardashas.png` shows 14:32:38. | both fixture files | Fix |
| A3 | **Mojo Jupiter AD starts 2016-12-06 06:25:34**, not 06:25:54 (the Rahu AD's end too). The screenshot `mojo-venus-md-antardashas.png` shows 06:25:34. | both fixture files | Fix |
| A4 | **Mojo coordinates are rounded.** The `.jhd` holds 24°53.3167′ N and 74°37.6167′ E (19.002″ and 37.002″); the fixture uses 19″ and 37″. That is worth about 1 s on dasha boundaries. Use `d + m/60` from the `.jhd` values. | TS fixture `latitude`/`longitude` | Fix |
| A5 | **Explanation of `.jhd` fields.** fixtures.md explains only the longitude format. Time and time zone are also `h.mm` with decimal minutes, and east values are negative. Document all fields so A1 can't recur. | `fixtures.md` "Source and precision" | Fix |
| A6 | **Retrograde flags on the nodes.** The fixture marks Rahu/Ketu retrograde. JHora's SSS routine sets the node flag to 0, but its display convention and VedicMojoAI's both treat nodes as retrograde. No change needed; just don't test it against JHora's internal flag. | TS fixture | OK |

## B. Profile and spec decisions

| # | Finding | Where | Severity |
|---|---|---|---|
| B1 | **The SSS sunrise is siddhantic, not Swiss.** JHora computes the Lagna from its own SSS sunrise (memo §7): Sun's centre, no refraction, declination from the SSS Sun, 6h ± cara in apparent time. The **special lagnas** use the same SSS sunrise, with elapsed time in **mean** time. Checks: India Bhava/Hora exact; Mojo Bhava/Hora/Ghati within 0.1–0.5″. With the precise Swiss sunrise plus the SSS Sun they are off by 24′–55′. So the rule "SSS always uses the precise astronomical sunrise instant" is wrong for JHora. mojo-settings.md's "sunrise near 05:47" is correct, but that is the SSS sunrise. Swiss gives a time about 3.7 min different. | `profiles.ts` `sunriseConvention: 'precise_astronomical'`; requirements/design Task 4.2; `docs/reference/surya-siddhanta-makaranda/mojo-settings.md` "Sunrise evidence and profile rule"; `engine/compute/sunrise.ts` | **Blocker** for special lagnas and the Lagna |
| B2 | **Dasha year search.** "True sidereal solar years" matches JHora's year type 3. The spec's Task 5.2 asks for a root finder converged "to sub-second resolution", but JHora returns the *later* end of a 1-second search bracket, from a fixed starting rule (memo §9). An exact root finder lands up to about 1 s earlier. Implement memo §9 as written. **`SunAt(J)` must run the full chain** (equation of time and ayanamsa at each instant); without it, dates are minutes off. | requirements 3.x / tasks 5.2 | Fix |
| B3 | **Acceptance tolerances are out of date.** Achievable now: natal 0.01″ (display precision; the clean-room check got 0.005″), dasha boundaries ±2 s end to end. `endToEndMoonToDashaHours: 4` is no longer needed. `fixedYearDaysDifferentialHours: 60` can stay as a guard. | `engine/compute/verification/sssOracleComparison.ts` `SSS_ORACLE_ACCEPTANCE_TOLERANCES`; `suryaSiddhantaMakaranda.golden.test.ts`; requirements 8.x | Fix |
| B4 | **SSS ayanamsa is defined.** It is the ±27° libration of memo §6, evaluated at the apparent day count. "No adjustment" and "expose with provenance" can both be done now. Swiss `SE_SIDM_SURYASIDDHANTA` is correctly excluded. | profile `ayanamsa: 'sri_surya_siddhanta'` | OK |
| B5 | **Mean nodes are correct.** SSS nodes come from the revolution count, with Rahu = node + 180. JHora ignores its true/mean node setting in SSS mode. | profile `nodeModel: 'mean'` | OK |
| B6 | **Whole-sign houses, Moon seed, D1, Krittika, zodiacal-forward Vimshottari** all match the fixture's JHora settings. | profile | OK |
| B7 | **The 1800–2399 supported range is not a JHora limit.** JHora's release notes only exclude pre-Kali dates in SSS mode. Keeping the range is fine as a product choice; label it as ours. | requirements / Task 3.1 | Note |
| B8 | **Polar sunrise.** JHora doesn't raise an error. When tan δ·tan φ ≥ 1 it uses a fixed 900-pala cara, and the p ≤ −1 case is undefined. The spec's 72-hour/`SunriseUnavailableError` contract is our own choice, so state that it departs from JHora. | Task 4.2 | Note |
| B9 | **The spec's provenance wording is outdated.** "JHora is an acceptance oracle only; MUST NOT decompile", the Task 3 blocker, the handoff "historical Makarandasāriṇī prototype" and the resolver's "Track A/B" are superseded by the 2026-11-20 decision and the memo. The harness's `SssCandidateProvenance` (`parameterSetId`, `formulaSourceIds`) should cite memo sections, not published editions. | requirements Intro / Out of Scope; `docs/SSS_MAKARANDA_*.md`; CLAUDE.md "SSS/Makaranda research status"; `sssOracleComparison.ts` | Fix |

## C. Code already implemented (Tasks 1–2)

| # | Finding | Where | Severity |
|---|---|---|---|
| C1 | **Fractional-second time transport works and is needed.** India's birth time is 1.002 s. | `engine/compute/time.ts` | OK |
| C2 | **Julian Day arithmetic differs slightly from JHora's.** `birthInputToPreciseUtcInstant` builds the JD as `dayNumber − 0.5 + seconds/86400`. JHora uses Swiss Ephemeris' `julday(Y, M, D, corr + hour)` (memo §1). They differ by about 1 ulp, which can shift dasha boundaries by roughly 0.05 s. For bit-faithful results the SSS provider should use the memo §1 formula. That is still pure TypeScript, so it doesn't break the "no Swiss" rule. | `time.ts`, future SSS provider | Fix (small) |
| C3 | **The provider interface is enough, with two conditions.** The SSS provider must set `retrograde` from the śīghra limits (memo §4), not from speed. It must also supply its own `longitudeSpeed`. JHora reports 0; VedicMojoAI's Gochar ingress refinement, Shadbala (cheshta), relationships, divisional and Duration Analysis code read speed. A numeric derivative of the SSS model is our own design choice, and JHora has no values to test it against. | `engine/compute/astronomy/types.ts`, `drikLahiri.ts` (retrograde = speed < 0) | Fix (design) |
| C4 | **The sunrise seam is in the wrong place for SSS.** `resolveExternalSunriseReferences` always returns a Swiss sunrise instant, and only the Sun at that instant is provider-owned. For SSS, the sunrise instant itself must come from the SSS provider (memo §7), along with the mean-time elapsed rule for special lagnas (B1). | `engine/compute/sunrise.ts`, `computeFullChart` | **Blocker** for special lagnas |
| C5 | **Fail-closed behaviour is right.** The SSS profile throws `CalculationProfileUnavailableError`, saving returns 422, and SSS + `sunriseMode: 'jhora'` is rejected. Keep all of this until the provider lands. JHora's 06:00 option in SSS mode was not traced. | `profiles.ts`, `astronomy/index.ts`, `index.ts`, routes | OK |
| C6 | **The harness structure works as-is.** The candidate/oracle split and `pass`/`fail`/`candidate_missing`/`oracle_missing` need no changes; only the tolerances (B3) and provenance fields (B9). | `sssOracleComparison.ts`, `scripts/sss-makaranda/compare-pvr-oracle.ts` | OK |
| C7 | **Sun-derived points will follow the SSS Sun.** Dhooma = Sun + 133°20′ and Vyatipata = 360° − Dhooma both match Mojo's fixture exactly with the SSS Sun. Indu, Varnada and Sree Lagna are consistent with the SSS Moon and Lagna. Bhrigu Bindu (Libra 16°26′54.86″) did **not** match a plain Moon–Rahu midpoint (off 0.27°), so it needs tracing. | upagraha/special-point code | OK / trace Bhrigu Bindu |

## D. What still needs tracing before full SSS parity

1. **Special-lagna sunrise.** The exact equation-of-time-at-sunrise step. B1's reconstruction is exact for India but 0.1–0.5″ off for Mojo.
2. **Mandi/Gulika in SSS mode.** These need the SSS sunset and day/night lengths.
3. **Bhrigu Bindu** in SSS mode (C7).
4. **SSS speeds.** None exist in JHora; this is a VedicMojoAI decision.
5. **Varshaphal and Chara dasha in SSS mode.** The spec already keeps both unsupported.

## E. Suggested order of fixes

1. Correct the fixtures: A1–A5. Add a dated correction note that cites the screenshots and `.jhd` field formats.
2. Update the profile, spec and docs: B1, B2, B3, B9, and B7/B8 as notes.
3. Build the provider from the memo (Task 3), with C2, C3 and C4 folded in.
4. Trace the items in D, then lift the "unsupported" gates for special lagnas and upagrahas.
