/**
 * Computes the production SSS chart and its Vimshottari tree for a JHora
 * fixture's birth data and adapts both for the harness.
 */

import type { DashaTree } from '@/lib/types'
import { DASHA_SEQUENCE } from '../../constants'
import type { SssFixture } from '../__fixtures__/suryaSiddhantaMakaranda'
import { computeFullChart } from '../index'
import { locateInNakshatra } from '../nakshatras'
import { birthInputToUtcDate } from '../time'
import {
  calendarSeedForBirthInput,
  computeVimshottariForSettings,
  trueSiderealSolarYearCalendar,
} from '../vimshottariCalendar'
import { sssCandidateFromChart, type SssCandidateDashas } from './sssCandidateExport'
import type { SssOracleCandidate } from './sssOracleComparison'

const SSS = 'surya_siddhanta_makaranda_v1' as const

export interface SssFixtureDashaResult {
  readonly tree: DashaTree
  /** The birth MD's full-length start (JHora displays it; the tree clips at birth). */
  readonly firstMahadashaStart: Date
}

export function computeSssFixtureDashas(fixture: SssFixture): SssFixtureDashaResult {
  const input = { ...fixture.birth, calculationProfile: SSS }
  const seed = calendarSeedForBirthInput(input)
  const tree = computeVimshottariForSettings({
    settings: seed.astronomy.settings,
    moonLongitude: seed.moonLongitude,
    birthDate: birthInputToUtcDate(fixture.birth),
    calendarSeed: () => seed,
  })
  const { nakshatraIndex, fraction } = locateInNakshatra(seed.moonLongitude)
  const firstYears = DASHA_SEQUENCE[nakshatraIndex % 9].years
  const firstMahadashaStart = trueSiderealSolarYearCalendar(seed).dateAtYears(-fraction * firstYears)
  return { tree, firstMahadashaStart }
}

/** The fixture's displayed expansions: every MD, the ADs of one MD, the PDs of one AD. */
export function candidateDashasForFixture(fixture: SssFixture, result: SssFixtureDashaResult): SssCandidateDashas {
  const mdLord = /^MD:([^:]+):/.exec(fixture.antardasha[0]?.parentId ?? '')?.[1]
  const adLord = /\/AD:([^:]+):/.exec(fixture.pratyantardasha[0]?.parentId ?? '')?.[1]
  const md = result.tree.mahadashas.find((entry) => entry.lord === mdLord)
  const ad = md?.antardashas.find((entry) => entry.lord === adLord)
  return {
    mahadasha: result.tree.mahadashas.map((entry, index) => ({
      level: 'MD' as const,
      parentLord: null,
      lord: entry.lord,
      start: (index === 0 ? result.firstMahadashaStart : entry.start).toISOString(),
      end: entry.end.toISOString(),
    })),
    antardasha: md?.antardashas.map((entry) => ({
      level: 'AD' as const,
      parentLord: md.lord,
      lord: entry.lord,
      start: entry.start.toISOString(),
      end: entry.end.toISOString(),
    })),
    pratyantardasha: ad?.pratyantardashas.map((entry) => ({
      level: 'PD' as const,
      parentLord: ad.lord,
      lord: entry.lord,
      start: entry.start.toISOString(),
      end: entry.end.toISOString(),
    })),
  }
}

export function buildSssFixtureCandidate(fixture: SssFixture): SssOracleCandidate {
  const chart = computeFullChart({ ...fixture.birth, calculationProfile: SSS })
  return sssCandidateFromChart(fixture.id, chart, candidateDashasForFixture(fixture, computeSssFixtureDashas(fixture)))
}
