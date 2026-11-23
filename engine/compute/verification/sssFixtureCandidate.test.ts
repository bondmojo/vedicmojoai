import { describe, expect, it } from 'vitest'
import { SURYA_SIDDHANTA_MAKARANDA_FIXTURES } from '../__fixtures__/suryaSiddhantaMakaranda'
import { buildSssFixtureCandidate } from './sssFixtureCandidate'
import { compareSssCandidateToPvrOracle } from './sssOracleComparison'

/**
 * The production SSS provider against the JHora fixtures through the oracle
 * harness. Every failing check must be one of the reported gaps; anything else
 * is a regression. The gaps are reported, not hidden by a wider tolerance.
 */
const KNOWN_GAPS: Readonly<Record<string, readonly string[]>> = {
  india: [],
  mojo: [
    // Fixture inconsistency: Taurus 15°28′31.31″ is Rohini pada 2, transcribed 3.
    'natal.Rahu.pada',
    // memo §11.3: untraced event-search landing offset (~6.2 ms for Mojo).
    'specialLagna.Bhava Lagna.longitude',
    'specialLagna.Hora Lagna.longitude',
    'specialLagna.Ghati Lagna.longitude',
    'specialLagna.Vighati Lagna.longitude',
    'specialLagna.Pranapada.longitude',
    // memo §11.2 "as for Drik": JHora's degree rule for these is not in the memo.
    'specialLagna.Varnada Lagna.longitude',
    'specialLagna.Indu Lagna.longitude',
  ],
}

describe('production SSS candidate vs the JHora oracle harness', () => {
  for (const fixture of SURYA_SIDDHANTA_MAKARANDA_FIXTURES) {
    it(`${fixture.id}: only the reported gaps fail`, () => {
      const report = compareSssCandidateToPvrOracle(fixture, buildSssFixtureCandidate(fixture))
      const failing = report.checks.filter((check) => check.status === 'fail').map((check) => check.key)
      expect([...failing].sort()).toEqual([...KNOWN_GAPS[fixture.id]].sort())
      expect(report.checks.filter((check) => check.category === 'natal' && check.key.endsWith('.longitude'))
        .every((check) => check.status === 'pass')).toBe(true)
    })
  }
})
