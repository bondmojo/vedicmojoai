/**
 * Checks that a *built* app reads the Swiss Ephemeris data files.
 *
 * Vitest cannot: it does not go through webpack, and the bug this guards against
 * existed only in the bundled app, which silently fell back to a less precise
 * model.
 *
 *   npm run check:ephemeris                      start the local .next build and check it
 *   npm run check:ephemeris -- https://host      check an app that is already running
 *
 * Exits 1 unless /api/health reports checks.ephemeris = "ok".
 */

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'

const STARTUP_TIMEOUT_MS = 30_000

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })
}

/** Any HTTP answer counts: /api/health is 503 when only the database is down. */
async function readEphemerisCheck(baseUrl) {
  const response = await fetch(new URL('/api/health', baseUrl), { signal: AbortSignal.timeout(15_000) })
  const body = await response.json()
  return body?.checks?.ephemeris
}

async function checkLocalBuild() {
  if (!existsSync('.next/BUILD_ID')) throw new Error('No build found. Run `npm run build` first.')
  const port = await freePort()
  const nextBin = createRequire(import.meta.url).resolve('next/dist/bin/next')
  const server = spawn(process.execPath, [nextBin, 'start', '-H', '127.0.0.1', '-p', String(port)], {
    stdio: ['ignore', 'ignore', 'inherit'],
  })
  let exited = false
  server.once('exit', () => { exited = true })
  try {
    const deadline = Date.now() + STARTUP_TIMEOUT_MS
    for (;;) {
      if (exited) throw new Error('`next start` exited before answering.')
      try {
        return await readEphemerisCheck(`http://127.0.0.1:${port}`)
      } catch (error) {
        if (Date.now() > deadline) throw error
        await new Promise((resolve) => setTimeout(resolve, 300))
      }
    }
  } finally {
    server.kill()
  }
}

const target = process.argv[2]
try {
  const ephemeris = target ? await readEphemerisCheck(target) : await checkLocalBuild()
  if (ephemeris === 'ok') {
    console.log(`Ephemeris OK: ${target ?? 'the local build'} uses the Swiss Ephemeris files.`)
  } else {
    console.error(`Ephemeris check failed: ${target ?? 'the local build'} reported "${ephemeris ?? 'nothing'}".`)
    process.exitCode = 1
  }
} catch (error) {
  console.error(`Ephemeris check could not run: ${error.message}`)
  process.exitCode = 1
}
