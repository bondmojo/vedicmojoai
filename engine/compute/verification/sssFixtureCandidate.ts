/**
 * Computes the production SSS chart (and, when supported, its Vimshottari
 * tree) for a JHora fixture's birth data and adapts it for the harness.
 */

import type { SssFixture } from '../__fixtures__/suryaSiddhantaMakaranda'
import { computeFullChart } from '../index'
import { sssCandidateFromChart } from './sssCandidateExport'
import type { SssOracleCandidate } from './sssOracleComparison'

export function buildSssFixtureCandidate(fixture: SssFixture): SssOracleCandidate {
  const chart = computeFullChart({ ...fixture.birth, calculationProfile: 'surya_siddhanta_makaranda_v1' })
  return sssCandidateFromChart(fixture.id, chart)
}
