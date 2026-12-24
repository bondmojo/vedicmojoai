/**
 * JHora's shared bracket search (memo §9 steps 3–7; reused by §11.1).
 *
 * Given an angle function `d(t)` in [0, 360) that increases with time and
 * wraps through 0 at the event, it steps back from `start` until two samples
 * straddle the wrap, then narrows the bracket with JHora's interpolation and
 * 1/1024, 1/16 probes, falling back to bisection, and returns the **later**
 * end of the final bracket.
 *
 * - §9 (dasha years): step back 10 days, stop at a 1-second bracket.
 * - §11.1 (sunrise/sunset events): 2-hour scan steps, backward for the
 *   sunrise and forward for the sunset and next sunrise, stop at a 1/15-second
 *   bracket; see `sssEvents.ts`.
 */

/** Typed failure: a loop reached its cap (requirements 2.7, 8.15). Never a partial value. */
export class SssIterationLimitError extends Error {
  readonly code = 'SSS_ITERATION_LIMIT'
  readonly loop: string
  readonly limit: number

  constructor(loop: string, limit: number) {
    super(`The SSS ${loop} loop reached its iteration cap (${limit}) without converging.`)
    this.name = 'SssIterationLimitError'
    this.loop = loop
    this.limit = limit
  }
}

/** straddle(dᵤ, dᵥ) with JHora's 240/120 thresholds (memo §9 step 4). */
export function straddle(du: number, dv: number): boolean {
  return (du > 240 && dv < 120) || (du < 120 && dv > 240)
}

/** Reduce to [0, 360) by repeatedly adding or subtracting 360 (memo §9 step 3). */
export function reduceAngle(value: number): number {
  if (!Number.isFinite(value)) throw new RangeError(`Cannot reduce a non-finite angle: ${value}`)
  let reduced = value
  // Loop until in range: a tiny negative value + 360 rounds to exactly 360.
  while (reduced >= 360 || reduced < 0) reduced += reduced < 0 ? 360 : -360
  return reduced
}

export interface BracketSearchOptions {
  /** Angle function in [0, 360); the event is its wrap through 0. */
  readonly d: (t: number) => number
  /** The scan's starting instant (after the event for a backward scan, before it for a forward one). */
  readonly start: number
  /** Scan step, in days (positive). */
  readonly step: number
  /** Scan direction; memo §9 scans backward, §11.1 both ways. Default backward. */
  readonly direction?: 'backward' | 'forward'
  /** Stop once |prev − cur| ≤ this, in days. */
  readonly tolerance: number
  /** Cap on scan steps. */
  readonly maxStepBacks: number
  /** Cap on refinement rounds. */
  readonly maxRefinements: number
  /** Loop name for the typed cap error. */
  readonly name: string
}

export interface BracketSearchResult {
  /** The later end of the final bracket (memo §9 step 7). */
  readonly instant: number
  readonly earlier: number
  readonly later: number
  readonly stepBacks: number
  readonly refinements: number
}

/** memo §9 steps 5–7, with VedicMojoAI iteration caps. */
export function bracketSearch(options: BracketSearchOptions): BracketSearchResult {
  const { d, start, step, tolerance, maxStepBacks, maxRefinements, name } = options
  const signedStep = options.direction === 'forward' ? step : -step

  // Step 5: scan until two samples straddle the wrap.
  let cur = start
  let dCur = d(cur)
  let prev = cur
  let dPrev = dCur
  let stepBacks = 0
  while (!straddle(dPrev, dCur)) {
    if (stepBacks >= maxStepBacks) throw new SssIterationLimitError(`${name} scan`, maxStepBacks)
    prev = cur
    dPrev = dCur
    cur = cur + signedStep
    dCur = d(cur)
    stepBacks++
  }

  // Step 6: narrow the bracket to the tolerance.
  let refinements = 0
  refine: while (Math.abs(prev - cur) > tolerance) {
    if (refinements >= maxRefinements) throw new SssIterationLimitError(`${name} refinement`, maxRefinements)
    refinements++
    if (dPrev === dCur) break

    const [ts, ds, tl, dl] = dPrev < dCur ? [prev, dPrev, cur, dCur] : [cur, dCur, prev, dPrev]
    const x0 = (ts * (360 - dl) + tl * ds) / (ds + (360 - dl))

    for (const k of [1024, 16]) {
      const a = (prev - x0) / k + x0
      const b = (cur - x0) / k + x0
      const dA = d(a)
      if (!straddle(dA, dPrev)) {
        const dB = d(b)
        if (straddle(dB, dA)) {
          prev = a
          dPrev = dA
          cur = b
          dCur = dB
          continue refine
        }
      }
    }

    const m = (prev + cur) * 0.5
    const dM = d(m)
    if (straddle(dM, dPrev)) {
      cur = m
      dCur = dM
    } else {
      prev = m
      dPrev = dM
    }
  }

  const later = Math.max(prev, cur)
  const earlier = Math.min(prev, cur)
  return { instant: later, earlier, later, stepBacks, refinements }
}
