# Computation — Sri Surya Siddhanta (generalized Makaranda)

**Status (2026-12-27):** spec Tasks 3.0–6 of
`.kiro/specs/surya-siddhanta-makaranda/` are implemented. The SSS natal chart and
its Vimshottari tree are computed by `POST /api/compute` with
`calculationProfile: 'surya_siddhanta_makaranda_v1'`, and saved by
`POST /api/unified-charts/from-compute` with the same field. The UI offers SSS on
`/account` and on the Chart Computation form. Drik/Lahiri output is unchanged and
remains the default.

Formula source: `docs/reference/surya-siddhanta-makaranda/jhora-8.0-sss-formula-memo-2026-11-22.md`
(JHora 8.0, traced). Fixtures: `docs/reference/surya-siddhanta-makaranda/fixtures.md`.

**Deployment opt-in:** SSS is reachable only where `ENABLE_SSS_CALCULATION=true`
(default off; `lib/calculation-availability.ts`). With it off, `/account` hides
SSS and the compute, save, Varshaphal and Gochar routes (and the MCP tools that
call them) answer 400 naming the `planetaryModel` axis. The engine is not gated.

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

**Sunrise and sunset (memo §11.1, traced).** `d(J) = N(Lagna(J) − (Sun(J) +
offset))`, offsets −h₀ (sunrise) and 180 + h₀ (sunset), h₀ = 0 for the disc
centre. Sunrise is searched backward from the birth, then the sunset forward
from the stored sunrise and the next sunrise forward from the stored sunset; 2-hour
scan steps, the §9 refinement to a 1/15-second bracket, the later end, stored and
read back through local date and time. Indu and Varnada Lagna keep the Moon's and
the Lagna's degree within their sign (memo §11.2, SSS only).

**VedicMojoAI choices (not JHora rules):** birth dates 1800-01-01–2399-12-31,
evaluations 1650–2549, |latitude| < 66°; loop caps with typed errors (JHora has
none); speeds are a central difference (JHora reports 0); ecliptic latitude
reported as 0; the Vedic weekday is the local civil weekday of the sunrise
instant; a sanity check fails closed if an event search lands off a crossing.

## Results against the JHora fixtures

| Check | India | Mojo | Tolerance |
|---|---|---|---|
| memo §12 scalars (JD, x, y, f(x), x′, EoT, f(x′), Y, T) | bit-identical | bit-identical | exact |
| Lagna + 9 grahas | max 0.0044″ | max 0.0046″ | 0.01″ |
| Retrograde flags | match | match (Ma, Ju, Sa) | exact |
| Every MD/AD/PD boundary (27) | max 1.73 s | max 0.99 s | ±2 s |
| Seeded MD calendar | pass | pass | ±2 s |
| Fixed 365.2425-day year vs India balance | misses by 69.7 h | — | ≥ 60 h |
| Bhava Lagna | −0.0007″ | +0.0064″ | 0.01″ |
| Hora Lagna | −0.0048″ | +0.0074″ | 0.01″ |
| Ghati Lagna | — | +0.0004″ | 0.01″ |
| Vighati Lagna | — | −0.0046″ | 0.01″ |
| Pranapada | — | −0.0024″ | 0.01″ |
| Gulika | −0.0016″ | +0.0002″ | 0.01″ |
| Mandi | +0.0036″ | +0.0051″ | 0.01″ |
| Dhooma, Vyatipata | — | −0.0024″, +0.0024″ | 0.01″ |
| Sree, Indu, Varnada Lagna | — | +0.0027″, −0.0027″, +0.0043″ | 0.01″ |
| Bhrigu Bindu | — | −0.0036″ | 0.01″ |
| Padas (Lagna + 9 grahas) | match | match | exact |

The sunrise-based residuals equal memo §11.2's table (tests hold them within
0.0005″ of it). They are measured against the fixtures' natal-screen values.

## Not yet supported for SSS

Kunda Lagna is omitted (`ComputedChart.unsupportedPoints`); Chara Dasha and
Varshaphal return `PROFILE_TEMPORAL_CONVENTION_UNRESOLVED`; Gochar range,
timeline, Duration Analysis and AI Analysis return `PROFILE_FEATURE_UNSUPPORTED`; Shadbala and
Bhava Bala carry `jhoraVerification: 'unverified'`. Indu/Varnada degree rules
rest on one chart (memo §11.3).

## Saved SSS charts

A saved chart stores its settings and component versions, and both are part of its
`chartHash`. After a change to the SSS formulas (a new component version), saving
the same birth data creates a new chart beside the old one, and matchmaking refuses
to score the two versions against each other.

## Verify

```bash
npm run sss:export-candidate -- --fixture india --out /tmp/india-sss.json
npm run sss:compare-pvr -- --fixture india --candidate /tmp/india-sss.json
```

India: 142 pass, Mojo: 151 pass, none fail. The two `oracle_missing` checks
(numeric ayanamsa, machine-readable vargas) have no fixture value yet.
`engine/compute/verification/sssFixtureCandidate.test.ts` holds this.
