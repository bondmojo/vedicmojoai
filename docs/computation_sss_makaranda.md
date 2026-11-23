# Computation — Sri Surya Siddhanta (generalized Makaranda)

**Status (2026-11-23):** spec Tasks 3.0–5 of
`.kiro/specs/surya-siddhanta-makaranda/` are implemented. The SSS natal chart and
its Vimshottari tree are computed by `POST /api/compute` with
`calculationProfile: 'surya_siddhanta_makaranda_v1'`. SSS charts **cannot be
saved** yet (Task 6), and the UI does not offer the preset yet (Task 8). Drik/Lahiri
output is unchanged and remains the default.

Formula source: `docs/reference/surya-siddhanta-makaranda/jhora-8.0-sss-formula-memo-2026-11-22.md`
(JHora 8.0, traced). Fixtures: `docs/reference/surya-siddhanta-makaranda/fixtures.md`.

## Settings, presets and bound models

A calculation is a settings record of independent axes
(`engine/compute/profiles.ts`): planetary model, ayanamsa (+ adjustment), node
model, house system, sunrise definition, Vimshottari year basis. A preset is a
named settings record. The supported-combination list holds exactly:

| Preset | planetaryModel | ayanamsa | nodes | houses | sunrise | year basis |
|---|---|---|---|---|---|---|
| `drik_lahiri_v1` | `drik` | `lahiri` ± 0 | true | whole sign | `precise_swiss` or `jhora_6am` (from `sunriseMode`) | `gregorian_mean` |
| `surya_siddhanta_makaranda_v1` | `sss_makaranda` | `sss` ± 0 | mean | whole sign | `sss_disc_centre` | `true_sidereal_solar_revolution` |

Anything else fails with `CalculationSettingsValidationError` (HTTP 400) naming
the axis. `PlanetaryModel.bind(settings, observer)` returns a `BoundAstronomy`
with `ModelCapabilities`; every evaluation goes through it, so an SSS value can
never be computed without the observer (memo §2). Features gate on
`assertFeatureSupported(settings, feature)` and on capabilities, never on a
preset ID (a static test enforces this).

## Modules (`engine/compute/astronomy/`, pure TypeScript, no Swiss)

| Module | Memo | Content |
|---|---|---|
| `julianDay.ts` | §1 | `julday` / `revjul` in JHora's operation order |
| `suryaSiddhantaMakaranda.ts` | §2–§8 | day count/desantara, means, apogees, anomalies, Sun/Moon/four-step planets, śīghra retrograde, mean nodes, equation of time, ±27° ayanamsa and mixing, §7 sunrise, §8 Lagna; every intermediate returned |
| `eventSearch.ts` | §9 steps 3–7 | the shared bracket search (240/120 straddle, 1/1024 and 1/16 probes, bisection, later end) |
| `sssEvents.ts` | §11.1 | sunrise/sunset/next-sunrise instants: Lagna reaches Sun / Sun + 180° |
| `trueSiderealSolarYear.ts` | §9 | JHora year type 3 |
| `sssModel.ts` | — | the observer-bound `PlanetaryModel` |

Plus `engine/compute/sunrisePoints.ts` (memo §11.2, model-neutral) and
`engine/compute/vimshottariCalendar.ts` (year basis → strategy).

**VedicMojoAI choices (not JHora rules):** birth dates 1800-01-01–2399-12-31,
evaluations 1650–2549, |latitude| < 66°; loop caps with typed errors; speeds are
a central difference (JHora reports 0); ecliptic latitude reported as 0; the
event-search start (the instant), step (10 min) and tolerance (1e-9 day) — JHora's
are untraced (memo §11.3); the Vedic weekday is the local civil weekday of the
sunrise instant.

## Results against the JHora fixtures

| Check | India | Mojo | Tolerance |
|---|---|---|---|
| memo §12 scalars (JD, x, y, f(x), x′, EoT, f(x′), Y, T) | bit-identical | bit-identical | exact |
| Lagna + 9 grahas | max 0.0044″ | max 0.0046″ | 0.01″ |
| Retrograde flags | match | match (Ma, Ju, Sa) | exact |
| Every MD/AD/PD boundary (27) | max 1.73 s | max 0.99 s | ±2 s |
| Seeded MD calendar | pass | pass | ±2 s |
| Fixed 365.2425-day year vs India balance | misses by 69.7 h | — | ≥ 60 h |
| Bhava, Hora Lagna | 0.001″, 0.005″ | **0.101″, 0.197″** | 0.1″ |
| Ghati, Vighati Lagna, Pranapada | — | **0.474″, 1.890″, 1.893″** | 0.1″ |
| Gulika, Mandi | 0.048″, 0.033″ | 0.095″, 0.083″ | 0.1″ |
| Dhooma, Vyatipata, Sree Lagna, Bhrigu Bindu | — | ≤ 0.003″ | 0.01″ |
| Indu, Varnada Lagna | — | **sign only** (degree off) | 0.01″ |

## Known gaps (reported, not tuned)

1. **Mojo sunrise-based points.** JHora's event search lands ~6.2 ms after the
   exact root for Mojo; its start/step/tolerance in that mode are untraced (memo
   §11.3). This implementation converges to the root, so it reproduces the memo
   §11.2 *exact-root* residuals (tests pin them within 0.02″). Needs the traced
   search parameters.
2. **Indu and Varnada Lagna degree.** Memo §11.2 says "as for Drik" without the
   degree rule; the app's Drik formulas give the sign start, JHora shows a degree
   inside the sign. Needs a traced rule.
3. **Fixture:** Mojo Rahu is transcribed as Rohini pada 3, but its own longitude
   (Taurus 15°28′31.31″) is pada 2. Fixture left unchanged.
4. Kunda Lagna is omitted for SSS (`ComputedChart.unsupportedPoints`), Chara
   Dasha and Varshaphal return `PROFILE_TEMPORAL_CONVENTION_UNRESOLVED`, Gochar
   range / timeline / Duration Analysis return `PROFILE_FEATURE_UNSUPPORTED`.
   Shadbala and Bhava Bala carry `jhoraVerification: 'unverified'`.

## Verify

```bash
npm run sss:export-candidate -- --fixture india --out /tmp/india-sss.json
npm run sss:compare-pvr -- --fixture india --candidate /tmp/india-sss.json
```

India: 142 pass, 0 fail (2 oracle-missing). Mojo: 143 pass, 8 fail — exactly gaps
1–3 above, pinned by `engine/compute/verification/sssFixtureCandidate.test.ts`.
