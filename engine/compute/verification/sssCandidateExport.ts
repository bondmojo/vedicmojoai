/**
 * Adapter from a production SSS `ComputedChart` (and its Vimshottari tree)
 * to the oracle harness's `SssOracleCandidate` shape. Development-only: used
 * by `scripts/sss-makaranda/export-candidate.ts` and tests, never by a route.
 */

import type { SssFixtureId } from '../__fixtures__/suryaSiddhantaMakaranda'
import type { ComputedChart } from '../types'
import type {
  SssCandidateDashaPeriod,
  SssCandidatePoint,
  SssOracleCandidate,
} from './sssOracleComparison'

/** Engine point names → JHora fixture names. */
const POINT_NAMES: Readonly<Record<string, string>> = Object.freeze({
  Dhuma: 'Dhooma',
  'Prana Lagna': 'Pranapada',
})
const FIXTURE_UPAGRAHAS = new Set(['Gulika', 'Mandi', 'Dhooma', 'Vyatipata'])
const ADDITIONAL_POINTS = new Set(['Bhrigu Bindu'])

export interface SssCandidateDashas {
  readonly mahadasha?: readonly SssCandidateDashaPeriod[]
  readonly antardasha?: readonly SssCandidateDashaPeriod[]
  readonly pratyantardasha?: readonly SssCandidateDashaPeriod[]
}

export function sssCandidateFromChart(
  fixtureId: SssFixtureId,
  chart: ComputedChart,
  dashas: SssCandidateDashas = {}
): SssOracleCandidate {
  const nakshatraOf = (body: string) =>
    chart.nakshatras.find((entry) => entry.planet === (body === 'Lagna' ? 'Ascendant' : body))
  const natal = [
    { body: 'Lagna', longitude: chart.lagnaLongitude, retrograde: false },
    ...chart.planets.map((planet) => ({ body: planet.planet, longitude: planet.longitude, retrograde: planet.retrograde })),
  ].map((entry) => ({
    ...entry,
    nakshatra: nakshatraOf(entry.body)?.nakshatra,
    pada: nakshatraOf(entry.body)?.pada,
  }))

  const rename = (name: string) => POINT_NAMES[name] ?? name
  const upagrahas: SssCandidatePoint[] = chart.upagrahas
    .map((point) => ({ name: rename(point.name), longitude: point.longitude }))
    .filter((point) => FIXTURE_UPAGRAHAS.has(point.name))
  const lagnas = chart.specialLagnas.map((point) => ({ name: rename(point.name), longitude: point.longitude }))

  return {
    fixtureId,
    candidateKind: 'production_provider',
    targetProfile: 'surya_siddhanta_makaranda_v1',
    calculationProfile: chart.calculationProfile ?? undefined,
    implementationId: `vedicmojoai:${chart.calculationSettings.componentVersions.planetaryModel ?? 'unknown'}`,
    provenance: {
      parameterSetId: chart.calculationSettings.componentVersions.planetaryModel ?? '',
      formulaSourceIds: [
        'jhora-8.0-sss-formula-memo-2026-11-22#§1',
        'jhora-8.0-sss-formula-memo-2026-11-22#§2',
        'jhora-8.0-sss-formula-memo-2026-11-22#§3',
        'jhora-8.0-sss-formula-memo-2026-11-22#§4',
        'jhora-8.0-sss-formula-memo-2026-11-22#§5',
        'jhora-8.0-sss-formula-memo-2026-11-22#§6',
        'jhora-8.0-sss-formula-memo-2026-11-22#§7',
        'jhora-8.0-sss-formula-memo-2026-11-22#§8',
        'jhora-8.0-sss-formula-memo-2026-11-22#§9',
        'jhora-8.0-sss-formula-memo-2026-11-22#§11',
      ],
    },
    birth: {
      date: chart.input.date,
      time: chart.input.time,
      timezone: chart.input.timezone,
      latitude: chart.input.latitude,
      longitude: chart.input.longitude,
    },
    natal,
    upagrahas,
    specialLagnas: lagnas.filter((point) => !ADDITIONAL_POINTS.has(point.name)),
    additionalPoints: lagnas.filter((point) => ADDITIONAL_POINTS.has(point.name)),
    ayanamsa: chart.ayanamsa,
    ...dashas,
  }
}
