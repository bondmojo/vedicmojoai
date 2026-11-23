import { describe, expect, it } from 'vitest'
import { SURYA_SIDDHANTA_MAKARANDA_FIXTURES } from '../__fixtures__/suryaSiddhantaMakaranda'
import { buildSssFixtureCandidate } from './sssFixtureCandidate'
import { compareSssCandidateToPvrOracle } from './sssOracleComparison'

/**
 * The production SSS provider against the JHora fixtures through the oracle
 * harness: every comparable check passes (natal and all points at 0.01″,
 * dashas at ±2 s). Only the two `oracle_missing` checks (numeric ayanamsa,
 * machine-readable vargas) remain, because the fixtures carry no value.
 */

describe('production SSS candidate vs the JHora oracle harness', () => {
  for (const fixture of SURYA_SIDDHANTA_MAKARANDA_FIXTURES) {
    it(`${fixture.id}: every comparable check passes`, () => {
      const report = compareSssCandidateToPvrOracle(fixture, buildSssFixtureCandidate(fixture))
      const failing = report.checks.filter((check) => check.status === 'fail').map((check) => check.key)
      expect(failing).toEqual([])
      expect(report.summary.candidate_missing).toBe(0)
      expect(report.checks.filter((check) => check.status === 'oracle_missing').map((check) => check.key))
        .toEqual(['ayanamsa.longitude', 'varga.machineReadablePlacements'])
      expect(report.outcome).toBe('partial')
      expect(report.checks.filter((check) => check.category === 'natal' && check.key.endsWith('.longitude'))
        .every((check) => check.status === 'pass')).toBe(true)
    })
  }
})
