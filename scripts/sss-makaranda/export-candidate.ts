#!/usr/bin/env npx tsx
/**
 * Writes the production SSS provider's output for a JHora fixture as an
 * `SssOracleCandidate` JSON, for `npm run sss:compare-pvr -- --candidate`.
 * Development-only; never imported by a route.
 *
 *   npm run sss:export-candidate -- --fixture india --out /abs/path/india.json
 */
import fs from 'node:fs'
import path from 'node:path'
import { SURYA_SIDDHANTA_MAKARANDA_FIXTURES } from '../../engine/compute/__fixtures__/suryaSiddhantaMakaranda'
import { buildSssFixtureCandidate } from '../../engine/compute/verification/sssFixtureCandidate'

function argument(name: string): string | undefined {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}

const fixtureId = argument('--fixture')
const out = argument('--out')
const fixture = SURYA_SIDDHANTA_MAKARANDA_FIXTURES.find((entry) => entry.id === fixtureId)
if (!fixture || !out) {
  process.stderr.write('Usage: npm run sss:export-candidate -- --fixture india|mojo --out path.json\n')
  process.exit(1)
}

const candidate = buildSssFixtureCandidate(fixture)
fs.writeFileSync(path.resolve(out), `${JSON.stringify(candidate, null, 2)}\n`)
process.stdout.write(`Wrote ${fixture.id} candidate to ${path.resolve(out)}\n`)
