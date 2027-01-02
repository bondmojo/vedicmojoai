# VedicMojoAI — Release Notes

**Version:** 1.0
**Last updated:** 2026-07-26

Newest release first. Each entry covers one merge to `main`.

---

## Unreleased

- **Delete a saved chart.** Each card on `/unified-charts` and the chart detail
  page have a Delete action. A confirmation names the chart and says that its AI
  analysis runs and reports, duration analyses and matchmaking results go with
  it. **Fix:** `DELETE /api/unified-charts/[id]` answered 500 for any chart that
  had an AI analysis, because its wave outputs and run messages were not removed
  first. It now removes them, and the runs' report files on disk. Opening a
  deleted chart's page shows "Chart not found" instead of crashing.
- **Save charts in Sri Surya Siddhanta.** Each saved chart now records its
  calculation system, so the same person can have a Drik chart and an SSS chart
  side by side. The Charts page, chart details, chart pickers and the delete
  confirmation name the system.
  Editing a saved chart never changes its system, and matchmaking asks for two
  charts from the same system. AI Analysis, Duration Analyser and Duration
  Analysis still need a Drik chart. Existing charts are labelled Drik + Lahiri by
  the migration `20261227120000_add_chart_calculation_provenance`; their data does
  not change. SSS still needs `ENABLE_SSS_CALCULATION=true`.
- **Clearer Account page.** Readable in the light theme and on phones, full system
  names, a note on what the chosen system does not support yet, and a Copy button
  for a new MCP token.
- **Chart Computation page fixes.** Choose the calculation system on the form as
  well as in Account. Save and Run AI Analysis now store the chart on screen:
  they are disabled after birth details change until you compute again (before,
  they saved the unseen form values). Varshaphal and Copy for AI follow the
  chart's calculation system, and SSS results are no longer labelled Lahiri. In
  Copy for AI's JSON, `ayanamsa_lahiri` is now `ayanamsa` with `ayanamsa_name`,
  `calculation_system` is added, and `transits_gochar` is no longer empty. Also:
  a menu on narrow screens, readable light theme, clearer errors, redirect to
  sign-in when the session has expired, and keyboard and screen-reader fixes.
  Choosing another system on a saved chart now keeps the saved chart linked, so
  going back and saving updates it. Phone layouts no longer cut off charts and
  tables, chart labels no longer overlap, and dates, degrees and yoga rule names
  are written in plain words.
- **Drik/Lahiri charts now use the Swiss Ephemeris files.** The built app never
  found them and silently used the library's less precise Moshier model. New
  charts move slightly: the Moon by about 0.5″ (at most about 3″), Rahu/Ketu by
  about 7″ (at most about 1′), and Vimshottari dates by about 1 hour (at most
  about 10). The Lagna does not change; a sign, nakshatra or pada changes only
  very rarely. Saved charts keep their stored values until they are loaded and
  saved again, so the Home page, which recomputes on load, can show slightly
  different dates from AI Analysis and Duration Analysis. `/api/health` reports
  the ephemeris in use and now answers per request instead of from the build.
  Check a build with `npm run check:ephemeris`.
- **Node.js 24.** The pinned Node version moves from 20.x to 24.x
  (`package.json` `engines.node`, `.nvmrc`, `Dockerfile`). Vercel discontinued
  Node 20 builds in October 2026, so every deploy failed until this change.
  Locally, switch to Node 24 and run `npm ci` so the `swisseph-v2` native addon
  is rebuilt; rebuild the Docker image (`docker-compose build`).

- **Sri Surya Siddhanta is off by default.** It needs
  `ENABLE_SSS_CALCULATION=true` on the deployment; without it, `/account` hides
  SSS and the compute, Varshaphal and Gochar routes answer 400 for it. Set it
  locally to keep using SSS. Production stays off until the fixture audit and
  the JHora licence decision.
- **Sri Surya Siddhanta (generalized Makaranda) calculation — API only.**
  `POST /api/compute` with `calculationProfile: 'surya_siddhanta_makaranda_v1'`
  now returns a standalone, pure-TypeScript SSS natal chart (JHora 8.0 rules,
  observer-bound), its special lagnas and upagrahas from the SSS sunrise/sunset
  events, and a Vimshottari tree in true sidereal solar years. Verified against
  the India and Mojo JHora fixtures: natal within 0.005″, every special point
  within 0.01″ (JHora's traced sunrise search), every MD/AD/PD within ±2 s; see
  `docs/computation_sss_makaranda.md`. Chara Dasha,
  Varshaphal, Gochar range, timeline and Duration Analysis answer 422 for SSS;
  Calculations are now settings records with
  presets; Drik/Lahiri output is unchanged. MCP tools return a structured
  `unsupported` result instead of an error for these cases.

- **Fix: Chara Dasha seed and Scorpio/Aquarius co-lords.** The dasha always
  started from the lagna, and Scorpio/Aquarius always used their node co-lord
  unless the node sat in the sign. It now starts from whichever of the Lagna,
  Moon and Sun signs has the strongest lord (P.V.R. Narasimha Rao's Parasara
  method, as Jagannatha Hora computes it), with the direction set by the 9th sign
  from that seed, and picks the stronger co-lord by Jagannatha Hora's ordered
  tests. **Chara Dasha periods change for any chart whose seed is not the lagna,
  or whose Scorpio/Aquarius co-lord flips.** Verified against Jagannatha Hora on
  a Moon-seeded Aquarius-lagna chart (previously wrong from birth) and a
  lagna-seeded Taurus chart (unchanged). New fields: `seedSignNumber`,
  `seedReferences`, `seedRule`, `periods[].lordRule`. Not persisted, so no
  backfill. See `docs/computation_chara_dasha.md`.
- **Varshaphal dashas.** The Varshaphal result, tab and MCP `compute_varshaphal`
  now include the year's dashas: the natal Vimshottari Mahadasha / Antardasha /
  Pratyantardasha running through the year (true dates, the chain at the Varsha
  Pravesh highlighted), and the Tajika Mudda dasha — Vimshottari compressed into the
  year, with antardashas. New pure module `engine/compute/varshaphalDashas.ts`;
  new field `VarshaphalResult.dashas`. The Mudda first-period balance and year
  length are documented as unverified. Spec: `.kiro/specs/varshaphal-dashas/`.
- **Varshesha (year lord) is now strength-first.** The strongest of the five
  office-holders (Panchavargeeya Bala) that aspects the Varsha Lagna wins; the
  number of offices held only breaks ties, and the strongest of all five wins when
  none aspects the Lagna. Previously the planet holding the most offices won. **The
  year lord shown for an existing chart and year can change** (33 of 51 years for
  the test birth). New sign-based Tajika aspect module
  `engine/compute/tajikaAspects.ts` (deeptamsha orbs are Phase 2); each candidate
  now carries `lagnaAspect`, `aspectsLagna` and `officeCount`, and the result
  carries `varshesha.selectionBasis`. See `docs/computation_varshaphal.md` and
  `.kiro/specs/varshesha-lagna-aspect/`.
- **Fix: Varshaphal day/night near sunrise and sunset.** Whether the year
  commences by day was read from the Sun's whole-sign house (7–12), which is wrong
  when the Varsha Pravesh falls close to the horizon. It now compares the Sun's
  longitude with the Ascendant degree. This changes the Dinaratri and Trirashi
  lords (and so possibly the year lord and `dayVarsha`) for those charts.
- **Fix: three Tajika rules in the Varshaphal (astrologer review).**
  - The Trirashi lord now follows the Tajika Neelakanthi sign table. The old
    one-pair-per-element table was wrong for Leo through Pisces.
  - A planet in the Varsha Lagna now aspects it by conjunction (Tajika's open
    inimical aspect, like the opposition), so a Varsha Lagna lord in its own
    Lagna can be year lord. `TajikaAspectKind` gains `'conjunction'`.
  - Kshetra Bala no longer gives moolatrikona full credit; the Moon in Taurus
    drops from 30 to 7.5.

  **The year lord can change again for an existing chart and year** — 90 of 306
  annual charts for the test birth date across six birth times.
- **Fix: Sade Sati in the Varshaphal.** The annual chart's transit block reckoned
  Sade Sati from the annual chart's Moon, as of the moment of the request, so it
  changed with the year asked for and the day it was run. It now uses the natal
  Moon and Lagna, as of the Varsha Pravesh (`annualChart.transits.asOf`). This
  reaches MCP users through `compute_varshaphal`; the Varshaphal tab does not
  show transits.
- **Fix: a longitude exactly on a nakshatra or pada boundary got the wrong pada and
  sub-lord.** 40° read as Rohini pada 4 with the Sun sub-lord; it is now Rohini pada 1
  with the Moon sub-lord, and the same holds at every nakshatra start. The same
  floating-point rounding put pada starts in the previous pada (30° as Krittika
  pada 1, so Aries) and missed exact sub-lord cut points (33°, 37°, 101°, …). Swiss
  Ephemeris longitudes almost never land on these, but the stored 4-decimal
  `moonLongitude` and `lagnaLongitude` can.

  Visible effects: Marriage Matchmaking now scores a Moon stored at 30, 60, 80, 90,
  150, 180, 200, 210, 270, 300, 320 or 330.0000° in its true sign. Before, the
  rashi-based kootas (Varna, Vashya, Graha Maitri, Bhakoot) used the neighbouring
  sign. The lagna pada a compute chart sends to AI Analysis also changes when no
  stored Ascendant entry exists and `lagnaLongitude` sits on a boundary. Away from
  boundaries nothing changes: no differences in nakshatra, pada or sub-lord across
  20 million random longitudes. Stored `UnifiedChart.nakshatras` and
  `CompatibilityMatch` rows are not rewritten.

- **Fix: a Moon exactly on a nakshatra boundary got the wrong birth Mahadasha, and
  nakshatra arithmetic is now shared.** At 40° the dasha engine read the nakshatra
  as Rohini but put the Moon at its very end, so the Moon MD balance came out ~0 and
  the Mars MD started at birth. It now reads 40° as the start of Rohini: a full
  10-year Moon MD. The same applied at the other boundaries. AI Analysis recomputes
  the tree from the stored 4-decimal `moonLongitude`, which can sit exactly on one.
  `computeVimshottari`, matchmaking's boundary-risk flag and the Sree Lagna now all
  take the Moon's position from `locateInNakshatra()`.

  Visible effects: a Moon stored at 39, 79, 119, 159, 199, 239, 279, 319 or
  359.0000° (exactly 1° from a boundary) is now flagged at nakshatra-boundary risk
  in Marriage Matchmaking. Pada and sub-lord now come from one exact test, so a
  longitude right at the start of pada 3 in a Mars- or Mercury-led nakshatra can
  no longer show an impossible pair (e.g. Revati pada 2 with the Mars sub-lord).
  Away from boundaries no nakshatra, pada, sub-lord, mahadasha lord, Sree Lagna
  sign or risk flag changes. `balance_years` changes only in its last bits. For the
  4-decimal longitudes AI Analysis recomputes from, about 1% of trees move a period
  boundary by up to 9 ms (about 0.05%, by 1–2 ms, for full-precision longitudes).

- **Fix: a Moon stored as 360.0000 made AI Analysis fail.** `Decimal(8,4)` rounds a
  Moon in [359.99995°, 360°) up to 360.0000, which `computeVimshottari` rejected,
  so the analyze route returned a 500. 360 now reads as 0°, the start of Ashwini.
  A NaN Moon is now rejected with `DashaIntegrityError` instead of a `TypeError`.

- **Saved matches now record which engine version computed them.** Every new
  Marriage Matchmaking result carries `engineVersion`
  (`matchmaking-engine-v1-pada-boundary-fix`) beside `tablesVersion` inside the
  saved `result`. The koota tables did not change, so `tablesVersion` stays
  `matchmaking-tables-v1.1-nadi-bhanga-fix`. Matches saved earlier have no
  `engineVersion`: the saved-match page shows them as "engine unversioned" with a
  note to run the pair again and save it. No rows are rewritten and no migration is
  needed. Only a match with a Moon stored at one of the twelve boundary longitudes
  above can actually score differently; each saved result records both Moons in
  `result.ashtakoota.boundaryRisk[].moonLongitude`.
- **Fix: Vimshottari sub-periods inside the first (birth) Mahadasha.** The
  engine squeezed all nine antardashas of the birth MD into the balance left at
  birth, always starting with the MD lord's own antardasha, and laid the
  pratyantardashas out the same way. It now follows the standard method
  (Parashara, Jagannatha Hora): the birth MD is the full-length MD, which began
  before birth, and its antardashas and pratyantardashas keep their full lengths
  and are clipped at birth. For a 1990-04-27 12:00 IST Delhi birth the period at
  birth changes from Moon / Moon / Moon to Moon / Rahu / Saturn.

  **Dasha periods inside the first Mahadasha change for existing charts** — the
  antardasha at birth changes for about 88% of charts, and the antardasha or
  pratyantardasha at a given date inside the first MD for about 95% of dates. This
  reaches the Dasha tab, the Duration Analyser, Duration Analysis, the AI
  pipeline's chart summary, the MCP `get_dasha_tree` / `get_active_dasha` tools and
  the Varshaphal natal dashas. Mahadasha dates, the balance at birth, and every
  date after the first Mahadasha ends are unchanged.

  **Run `npm run db:backfill-birth-md` on each environment after deploying**
  (add `-- --dry-run` to preview). It rewrites the first Mahadasha's sub-periods in
  every stored `UnifiedChart.dashaTree` and is safe to re-run. Until it runs, saved
  charts keep the old periods. Past AI Analysis reports and Duration Analysis runs
  are not rewritten; re-run them if they cover the first Mahadasha. Spec:
  `.kiro/specs/vimshottari-birth-mahadasha/`.

---

## v1.4 — Compute-first analysis, MCP for Claude Desktop, brand UI

**Date:** 2026-07-26
**Branch:** `ui-improvements` → `main` ([PR #1](https://github.com/bondmojo/vedicmojoai/pull/1))
**Scope:** 163 files, ~24.5k insertions / ~3.3k deletions

The theme of this release is **compute-first, LLM-narrates**: work that used to be an LLM
judgment call (period favourability, foundation extraction, yoga-adjacent geometry) is now
deterministic engine output, and a new MCP server lets Claude Desktop do the *reasoning* at
$0 API cost. It also lands the first real design system — brand palette, light/dark theming,
and a consolidated navigation.

---

### Highlights

| | |
|---|---|
| **MCP server** | Claude Desktop reads the deterministic engine directly — 23 tools, 6 domain resources, 9 ready-to-run prompts, zero paid pipeline calls |
| **Deterministic period scoring** | 0–100 score, intensity band, favourable flag, and auditable factor breakdown per dasha period — replaces LLM verdicts |
| **Duration Analyser (no-LLM)** | New `/duration-computation` UI over the same backbone: MD → AD → PD drill-down with computed drivers, no API spend |
| **Varshaphal + Chara Dasha + D60** | Tajika annual solar-return chart, Jaimini rasi dasha, and Shashtiamsa added to the compute engine |
| **Brand UI** | Indigo/gold token system, light + dark themes, shadcn-style component set, unified app nav |

---

### New features

#### VedicMojo MCP server (`mcp/`)
A separate stdio process (its own package) that exposes the deterministic engine to Claude
Desktop, so interpretation is billed to the Desktop subscription instead of the API.

- **Tools (23)** — discovery (`list_clients`, `get_client_chart`), compute (`compute_chart`,
  `compute_varshaphal`), focused extractors (`get_shadbala`, `get_divisional_chart`,
  `get_dasha_tree`, `get_active_dasha`, `get_chara_dasha`, `get_ashtakavarga`,
  `get_relationships`, `get_jaimini`, `get_bhava_bala`, `get_transits`), timeline
  (`get_timeline_periods`, `get_domain_dataset`), knowledge (`list_knowledge`,
  `get_domain_knowledge`, `get_framework`), and read-only report access.
- **Resources** — the 6 canonical domain rubrics (`knowledge://domains/{domain}`).
- **Prompts (8)** — `analyze_{career|health|wealth|marriage|property|cashflow}`,
  `duration_timeline`, `analyze_full_chart`.
- **Cost guard** — the server deliberately never calls `POST /api/unified-charts/[id]/analyze`
  or `POST /api/duration-analysis`; enforced by `tests/mcp-cost-guard.test.ts`.
- Backed by two new read-only, no-LLM routes: `POST /api/timeline` and
  `GET /api/knowledge/**`, both behind an optional `MCP_TOKEN` shared-secret guard
  (`lib/mcpAuth.ts`).
- Setup: `mcp/README.md`; architecture rationale: `docs/mcp-architecture-pattern.md`.

#### Deterministic period scoring engine
`engine/durationAnalysis/scoring.ts` + `scoringWeights.ts` turn period favourability into
auditable arithmetic instead of model opinion.

- 0–100 score, intensity band, favourable flag, and a persisted per-factor breakdown.
- Peak stress / peak favourable periods ranked by score, not chosen by the LLM.
- `DOMAIN_SCORING_WEIGHTS` — per-domain benefic/malefic houses, karakas, and factor weights.
- Reduced-confidence flag for paste-path / pre-migration charts missing optional inputs,
  surfaced through to the verdict and UI.
- DA-1 now narrates only — the pipeline overwrites any LLM-emitted verdict.
- Covered by `scoring.test.ts` and a `scoring.backtest.test.ts` fixture backtest.

#### Duration Analyser — deterministic UI (`/duration-computation`)
A no-LLM sibling of the paid Duration Analysis pipeline, on the same `POST /api/timeline`
backbone: pick a chart, drill MD → AD → PD, pick an analysis type (Career, Health, Money,
Family), and see every computed chart for that window. Each period gets a deterministic
**driver digest** (`engine/durationAnalysis/periodInsights.ts`) that selects and labels the
drishti / control / nakshatra / argala already present in the payload. See
`docs/duration-analyser.md` for the MCP-vs-UI exposure model.

#### Duration foundation sub-agents (Track 2)
`engine/durationAnalysis/foundation.ts` adds four cheap Haiku-tier natal-facet readers
(`FOUND-PLANETS`, `FOUND-NAKSHATRA`, `FOUND-UPAGRAHA`, `FOUND-BAV`) that run **once per
(chart, domain)** before DA-1 and are persisted to `DurationAnalysis.foundationOutput`.

#### Compute-engine additions
- **Varshaphal** (`engine/compute/varshaphal.ts`, `POST /api/compute/varshaphal`) — Tajika
  annual solar-return chart: Varsha Pravesh, annual chart (reusing `computeFullChart`, so
  annual Shadbala matches natal), Muntha, Panchavargeeya Bala, Varshesha. Stateless,
  on-demand, with a `Varshaphal` tab on the home page. Doc: `docs/computation_varshaphal.md`.
- **Chara Dasha** (`engine/compute/charaDasha.ts`) — Jaimini rasi dasha (KN Rao/Parashara
  method), returned by `POST /api/compute`, shown in the "Chara Dasha" tab and Copy-for-AI,
  and exposed via the `get_chara_dasha` MCP tool. Doc: `docs/computation_chara_dasha.md`.
- **D60 (Shashtiamsa)** added to the divisional set, alongside sign-level D30 treatment.
- **Bhava Bala** (`bhavaBala.ts`) and **planetary dignity** (`dignity.ts`) modules.

#### Brand UI + theming
- Two-layer token system (indigo primary / gold accent → semantic tokens → Tailwind
  utilities), documented in `docs/brand-color-system.md` with mockups under `docs/mockups/`.
- **Light and dark themes** via `next-themes` (`ThemeProvider`, `ThemeToggle`); dark remains
  the hero experience.
- shadcn-style component set under `components/ui/` (accordion, badge, button, card, input,
  select, table) plus `lib/utils.ts` / `lib/brandColors.ts`.
- New `AppNav` + `PageHeader`, a rebuilt `ChartSummaryTab`, and reworked `ChartGrid`,
  `DashaTimeline`, `DashaPeriodPicker`, North/South Indian chart renderers.

---

### Improvements

- **Truncation detection in `engine/llm.ts`** — `finishReason === 'length'` is now flagged
  explicitly (`⚠ TRUNCATED`) instead of logging SUCCESS on a JSON response that cannot parse.
- **Model config headroom** (`prisma/seed.ts`) — DA-1 and the DA1-* domain agents raised to
  32768 max output tokens, DA-3 to 16384, DA-2 to 8192, so reasoning models don't truncate
  mid-JSON. Foundation sub-agents seeded on the Haiku tier.
- **Shared chart creation** — `lib/unified-chart-create.ts` centralises the compute-path
  `UnifiedChart` creator used by `POST /api/unified-charts/from-compute`.
- **`npm run db:migrate-saved`** — promotes legacy `SavedChart` rows into `UnifiedChart`
  (`scripts/migrate-saved-to-unified.ts`).
- **Docker** — entrypoint, compose, and `.dockerignore` updated for the MCP-era layout.
- **Test coverage** — new suites for shadbala, varshaphal, duration foundation, period
  insights, scoring (+ backtest), and the MCP cost guard.

---

### Breaking changes

1. **Home page is now the Chart Compute UI.** `/compute` was removed; `/` serves it directly,
   and its components moved from `app/compute/components/` to `app/components/`.
2. **Legacy `/charts` UI deleted** — `/charts`, `/charts/[id]`, `/charts/[id]/dasha`,
   `/charts/[id]/run`, `/charts/new`, `/charts/newjson`. Chart CRUD lives entirely under
   `/unified-charts`.
3. **Legacy and dormant API routes deleted** — `/api/charts`, `/api/charts/[id]`,
   `/api/charts/[id]/dasha`, `POST /api/runs`, `/api/runs/[id]/rerun`, `/api/compute/save`,
   `/api/compute/charts`, `/api/compute/charts/[id]`, `/api/reports/[id]`. None had a
   remaining UI caller. **`POST /api/unified-charts/[id]/analyze` is now the only way to
   start a pipeline run.**

The legacy `Chart` table still exists — paste-path runs keep a `Chart` row for the
`PipelineRun` FK — but it has no dedicated UI.

---

### Database

One migration: `20260716112936_add_foundation_output` — adds nullable
`DurationAnalysis.foundationOutput` (JSONB). Null on pre-feature rows; no backfill required.

---

### Dependencies & config

- Added: `@radix-ui/react-accordion`, `@radix-ui/react-select`, `@radix-ui/react-slot`,
  `next-themes`, `lucide-react`, `class-variance-authority`, `clsx`, `tailwind-merge`,
  `tailwindcss-animate`.
- New env vars: `VEDICMOJO_BASE_URL` (default `http://localhost:3000`) and optional
  `MCP_TOKEN` for the MCP server — set in the Claude Desktop config, documented in
  `mcp/README.md`. When `MCP_TOKEN` is also set in the app's env it guards `/api/timeline`
  and `/api/knowledge/**`. `.env.example` adds `POSTGRES_DATA_DIR` for the Docker bind mount.

### Upgrade steps

```bash
npm install
npm run db:migrate
npm run db:seed          # re-seeds model_config (new token limits + FOUND-* rows)
cd mcp && npm install && npm run build   # only if using the Claude Desktop path
```

---

### Documentation

Updated in-tree with the code: `docs/HLD.md` (v1.4), `docs/DFD.md` (v1.4), `docs/ERD.md`,
`Agents.md`, `Claude.md`, and `skills/**`. New: `docs/ROADMAP.md`,
`docs/duration-analyser.md`, `docs/mcp-architecture-pattern.md`,
`docs/brand-color-system.md`, `docs/computation_varshaphal.md`,
`docs/computation_chara_dasha.md`, `mcp/README.md`.

### In flight — not in this release

The deterministic **named-yoga catalogue** (`engine/compute/yogas.ts`, the `yogas` column
migration, and the `get_yogas` MCP tool) is on the working tree but **not committed to this
branch**, so it is not part of PR #1. It ships in the next release.
