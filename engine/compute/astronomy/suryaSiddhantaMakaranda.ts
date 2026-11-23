/**
 * Sri Surya Siddhanta — generalized Makaranda planetary model (JHora 8.0).
 *
 * A standalone, pure TypeScript implementation of the formula memo
 * `docs/reference/surya-siddhanta-makaranda/jhora-8.0-sss-formula-memo-2026-11-22.md`
 * (§1–§8), in the memo's stated operation order — several results depend on
 * the order of floating-point operations. It imports no Swiss Ephemeris, no
 * Drik provider and no `planets.ts` (requirements 1.3, 8.10).
 *
 * Every evaluation takes an {@link Observer}: SSS values depend on the
 * observer's east longitude (memo §2), so there is no location-free SSS
 * function in this module (requirements 2.10).
 *
 * Intermediates (day count, desantara, mean places, apogees, anomalies, each
 * correction step, the equation of time and the ayanamsa) are returned as
 * structured fields so the memo §12 values can be pinned by tests.
 */

import type { AyanamsaSetting } from '../profiles'
import type { Observer } from './types'
import { julday, revjulDate } from './julianDay'
import { reduceAngle, SssIterationLimitError } from './eventSearch'

// ─── Constants (memo notation) ──────────────────────────────────────

export const RAD = 0.017453292519943295
export const DEG = 57.29577951308232
/** Radius in arc-minutes. */
export const R_ARCMIN = 3437.746770784939
/** 24° in radians, as memo §7 prints it. Also used for ε in §8 (see note in `rho`). */
export const EPSILON_24_RAD = 0.41887902047863906
/** Civil days per mahayuga. */
export const CIVIL_DAYS_PER_MAHAYUGA = 1577917828

/** VedicMojoAI loop caps (requirements 2.7); far above what the fixtures need. */
export const SSS_SUNRISE_ITERATION_CAP = 200
export const SSS_LAGNA_ITERATION_CAP = 500

export type SssBody = 'Sun' | 'Moon' | 'Mars' | 'Mercury' | 'Jupiter' | 'Venus' | 'Saturn' | 'Node'
export type SssPlanet = 'Mars' | 'Mercury' | 'Jupiter' | 'Venus' | 'Saturn'

/** memo §3 table: revolutions per mahayuga Rᵢ, bija Bᵢ, apogee revolutions per kalpa Pᵢ. */
export const SSS_BODY_CONSTANTS: Readonly<Record<SssBody, { R: number; B: number; P: number }>> = Object.freeze({
  Sun: { R: 4320000, B: 0, P: 387 },
  Moon: { R: 57753336, B: 0, P: 488203000 },
  Mars: { R: 2296832, B: 7.1151017357437, P: 204 },
  Mercury: { R: 17937060, B: 31.215202568113, P: 368 },
  Jupiter: { R: 364220, B: -15.6076012840565, P: 900 },
  Venus: { R: 7022376, B: -23.4114019260847, P: 535 },
  Saturn: { R: 146568, B: 23.4114019260847, P: 39 },
  Node: { R: -232238, B: -7.80380064202824, P: 0 },
})

/** memo §4 epicycle tables: e/o for steps 1–4, manda shift c, retrograde limit. */
export const SSS_EPICYCLES: Readonly<Record<SssPlanet, {
  e: readonly [number, number, number, number]
  o: readonly [number, number, number, number]
  c: number
  retrogradeLimit: number
}>> = Object.freeze({
  Mars: { e: [235, 75, 75, 235], o: [232, 72, 72, 232], c: 5.769713121, retrogradeLimit: 169.392457108346 },
  Mercury: { e: [133, 30, 30, 133], o: [132, 28, 28, 132], c: 2.229731213, retrogradeLimit: 145.003089170517 },
  Jupiter: { e: [70, 33, 33, 70], o: [72, 32, 32, 72], c: 2.547318183, retrogradeLimit: 123.999650368356 },
  Venus: { e: [262, 12, 12, 262], o: [260, 11, 11, 260], c: 0.8753862433, retrogradeLimit: 167.0 },
  Saturn: { e: [39, 49, 49, 39], o: [40, 48, 48, 40], c: 3.822553729, retrogradeLimit: 114.8 },
})

/** Mercury and Venus: the tabulated mean is the śīghrocca (memo §3–§4). */
const SHIGHROCCA_IS_OWN_MEAN: Readonly<Record<SssPlanet, boolean>> = Object.freeze({
  Mars: false,
  Mercury: true,
  Jupiter: false,
  Venus: true,
  Saturn: false,
})

// ─── Supported range (VedicMojoAI product choices, requirements 2.1) ─

export const SSS_BIRTH_DATE_RANGE = Object.freeze({ first: '1800-01-01', last: '2399-12-31' })
/** Internal evaluations: [1650-01-01 00:00 UT, 2550-01-01 00:00 UT). */
export const SSS_EVALUATION_JD_RANGE = Object.freeze({
  first: julday(1650, 1, 1, 0),
  endExclusive: julday(2550, 1, 1, 0),
  label: '1650-01-01 through 2549-12-31',
})
/** |φ| < 66°: at |φ| ≥ 66° the SSS Lagna is undefined (memo §8). */
export const SSS_MAX_ABS_LATITUDE_EXCLUSIVE = 66

export type SssRangeKind = 'birth' | 'evaluation' | 'latitude'

/**
 * Typed range/latitude error. It extends no Drik type and is never followed by
 * a fallback. Routes map it to HTTP 400 (it carries a `code` and `range`).
 */
export class SssRangeError extends RangeError {
  readonly code: 'CALCULATION_RANGE_INVALID' | 'CALCULATION_LATITUDE_UNSUPPORTED'
  readonly range: SssRangeKind

  constructor(range: SssRangeKind, message: string) {
    super(message)
    this.name = 'SssRangeError'
    this.range = range
    this.code = range === 'latitude' ? 'CALCULATION_LATITUDE_UNSUPPORTED' : 'CALCULATION_RANGE_INVALID'
  }
}

export function assertSssLatitude(latitude: number): void {
  if (!(Math.abs(latitude) < SSS_MAX_ABS_LATITUDE_EXCLUSIVE)) {
    throw new SssRangeError(
      'latitude',
      `Sri Surya Siddhanta requires |latitude| < ${SSS_MAX_ABS_LATITUDE_EXCLUSIVE}°; the SSS Lagna is undefined at ${latitude}°.`
    )
  }
}

export function assertSssBirthDate(date: string): void {
  if (!(date >= SSS_BIRTH_DATE_RANGE.first && date <= SSS_BIRTH_DATE_RANGE.last)) {
    throw new SssRangeError(
      'birth',
      `Sri Surya Siddhanta supports birth dates ${SSS_BIRTH_DATE_RANGE.first} through ${SSS_BIRTH_DATE_RANGE.last}; got ${date}.`
    )
  }
}

export function assertSssEvaluationInstant(julianDayUt: number): void {
  if (!(julianDayUt >= SSS_EVALUATION_JD_RANGE.first && julianDayUt < SSS_EVALUATION_JD_RANGE.endExclusive)) {
    throw new SssRangeError(
      'evaluation',
      `Sri Surya Siddhanta evaluations are supported for ${SSS_EVALUATION_JD_RANGE.label}; JD ${julianDayUt} is outside.`
    )
  }
}

// ─── Notation helpers ───────────────────────────────────────────────

/** N(a): add or subtract 360 until in [0, 360). */
export function N(a: number): number {
  return reduceAngle(a)
}

export function frac(v: number): number {
  return v - Math.trunc(v)
}

/** JHora computes every asin as atan(v / √(1 − v²)) (memo §1). */
export function jhAsin(v: number): number {
  return Math.atan(v / Math.sqrt(1 - v * v))
}

// ─── §2 Day count and desantara ─────────────────────────────────────

export interface SssDayCount {
  /** Days since the Kali epoch in local mean time from midnight. */
  readonly x: number
  /** Desantara in degrees: east longitude minus Ujjain. */
  readonly y: number
}

/** memo §2. `L_stored = −eastLongitude`. */
export function sssDayCount(julianDayUt: number, observer: Observer): SssDayCount {
  const lStored = -observer.eastLongitude
  const x = ((julianDayUt - 2415022.0) + 1826556.5) - lStored * 0.002777777777777778
  const y = (-lStored) - 75.7684565
  return { x, y }
}

// ─── §3 Mean places, apogees and anomalies ──────────────────────────

export interface SssYears {
  /** SS sidereal years since Kali. */
  readonly Y: number
  /** Years since creation, built from Y for precision (memo §3 step 3). */
  readonly T: number
}

export function sssYears(x: number): SssYears {
  const Y = x * 0.002737785151635919
  const n = Math.trunc(Y - 3179)
  const T = ((Y - (n + 3179)) + n) + 1955883179
  return { Y, T }
}

/** memo §3 step 6: mean place. Not re-normalised after the desantara term. */
export function sssMean(body: SssBody, x: number, y: number): number {
  const { R, B } = SSS_BODY_CONSTANTS[body]
  const { T } = sssYears(x)
  const revs = x / (CIVIL_DAYS_PER_MAHAYUGA / R)
  const Z = y * 0.002777777777777778
  return N(frac(revs) * 360 + B * T * 1e-10) - R * 2.3148148148148148e-07 * Z
}

/** memo §3 step 8: apogee, with the Moon's extra terms. */
export function sssApogee(body: SssBody, x: number, y: number): number {
  const { P } = SSS_BODY_CONSTANTS[body]
  const { Y, T } = sssYears(x)
  let U = N(frac(P * ((Y + 1955880000) * 2.3148148148148147e-10)) * 360)
  if (body === 'Moon') {
    const Z = y * 0.002777777777777778
    U = (U - T * 7.80380064202824e-10) - Z * 0.1130099537037037
  }
  return U
}

/** memo §3 step 10, Sun/Moon/node folding into (b, s). */
export function foldLuminary(A: number): { b: number; s: 1 | -1 } {
  if (A <= 180) return { b: A > 90 ? 180 - A : A, s: 1 }
  if (A <= 270) return { b: A - 180, s: -1 }
  return { b: 360 - A, s: -1 }
}

// ─── §4 True places ─────────────────────────────────────────────────

export interface SssLuminaryState {
  readonly mean: number
  readonly apogee: number
  readonly anomaly: number
  readonly bhuja: number
  readonly sign: 1 | -1
  readonly trueLongitude: number
}

/** memo §4, Sun. */
export function sssSunState(x: number, y: number): SssLuminaryState {
  const M = sssMean('Sun', x, y)
  const U = sssApogee('Sun', x, y)
  const A = N(U - M)
  const { b, s } = foldLuminary(A)
  const br = b * RAD
  const k = (6383.39600310841 / (1 - Math.cos(br) * 0.8860136684023698)) * 0.00015665642543765852
  const q =
    Math.sin(br) *
    ((b * 0.02276247586910956 + 4904.05431317952) + k * (13.962634015954622 - b * 0.003325821600036921)) *
    7.71604938271605e-06
  const trueLongitude = N(jhAsin(q) * DEG * s + M)
  return { mean: M, apogee: U, anomaly: A, bhuja: b, sign: s, trueLongitude }
}

/** `Sun_true(t)`: the §3–§4 Sun at day count t with the chart's y, no further equation of time. */
export function sssSunTrue(t: number, y: number): number {
  return sssSunState(t, y).trueLongitude
}

/** memo §4, Moon. */
export function sssMoonState(x: number, y: number): SssLuminaryState {
  const M = sssMean('Moon', x, y)
  const U = sssApogee('Moon', x, y)
  const A = N(U - M)
  const folded = foldLuminary(A)
  const b = folded.b === 0 ? 1e-11 : folded.b
  const S = Math.sin(b * RAD)
  const theta = (S * 5.046428631 + b) * RAD
  const r = (32 - S * 0.33333333333333215) * 0.002777777777777778 * R_ARCMIN
  const trueLongitude = N(
    Math.atan((r * Math.sin(theta)) / (r * Math.cos(theta) + R_ARCMIN)) * DEG * folded.s + M
  )
  return { mean: M, apogee: U, anomaly: A, bhuja: b, sign: folded.s, trueLongitude }
}

/** Epicycle equation E(a, e, o, c), in degrees (memo §4). */
export function epicycle(a: number, e: number, o: number, c: number): number {
  const angle = a === 0 ? 1e-11 : a
  const S = Math.sin(angle * RAD)
  const theta = (S * c + angle) * RAD
  const r = (e - (e - o) * S) * 0.002777777777777778 * R_ARCMIN
  return Math.atan((r * Math.sin(theta)) / (r * Math.cos(theta) + R_ARCMIN)) * DEG
}

/** fold(a) of memo §4; at a ≥ 360 the sign carries over from the previous step. */
export function foldPlanet(a: number, previousSign: 1 | -1): { a: number; s: 1 | -1 } {
  if (a <= 180) return { a, s: 1 }
  if (a >= 360) return { a: 360 - a, s: previousSign }
  return { a: 360 - a, s: -1 }
}

export interface SssPlanetState {
  /** The body's own tabulated mean (the śīghrocca for Mercury and Venus). */
  readonly mean: number
  /** Manda apogee. */
  readonly apogee: number
  /** §3 anomaly: śīghrocca − mean planet. */
  readonly anomaly: number
  readonly meanPlanet: number
  readonly shighrocca: number
  readonly steps: {
    readonly a1: number; readonly s1: 1 | -1; readonly P1: number
    readonly a2: number; readonly s2: 1 | -1; readonly P2: number
    readonly a3: number; readonly s3: 1 | -1; readonly P3: number
    readonly a4: number; readonly s4: 1 | -1
  }
  /** Final folded śīghra anomaly (a₄). */
  readonly foldedShighraAnomaly: number
  readonly trueLongitude: number
  /** memo §4 retrograde rule: a₄ ≥ limit (and ≤ 360 − limit). */
  readonly retrograde: boolean
}

/** memo §4, the five planets: four-step correction. `sunMean` is the Sun's M₁ at the same (x, y). */
export function sssPlanetState(planet: SssPlanet, x: number, y: number, sunMean: number): SssPlanetState {
  const ownMean = sssMean(planet, x, y)
  const U = sssApogee(planet, x, y)
  const table = SSS_EPICYCLES[planet]
  const shighraOwn = SHIGHROCCA_IS_OWN_MEAN[planet]
  const meanPlanet = shighraOwn ? sunMean : ownMean
  const shighrocca = shighraOwn ? ownMean : sunMean
  const A = shighraOwn ? N(ownMean - sunMean) : N(sunMean - ownMean)

  // Step 1: half śīghra.
  let a1: number
  let s1: 1 | -1
  if (A <= 180 || A > 360) {
    a1 = A
    s1 = 1
  } else {
    a1 = 360 - A
    s1 = -1
  }
  const P1 = N(epicycle(a1, table.e[0], table.o[0], 0) * 0.5 * s1 + meanPlanet)

  // Step 2: half manda.
  let a2raw = U - P1
  if (a2raw < 0) a2raw += 360
  const f2 = foldPlanet(a2raw, s1)
  const P2 = epicycle(f2.a, table.e[1], table.o[1], table.c) * f2.s * 0.5 + P1

  // Step 3: full manda, from the original mean.
  let a3raw = U - P2
  if (a3raw >= 360) a3raw -= 360
  if (a3raw < 0) a3raw += 360
  const f3 = foldPlanet(a3raw, f2.s)
  let P3 = epicycle(f3.a, table.e[2], table.o[2], table.c) * f3.s + meanPlanet
  if (P3 >= 360) P3 -= 360
  if (P3 < 0) P3 += 360

  // Step 4: full śīghra.
  let a4raw = shighrocca - P3
  if (a4raw < 0) a4raw += 360
  const f4 = foldPlanet(a4raw, f3.s)
  const trueLongitude = N(epicycle(f4.a, table.e[3], table.o[3], 0) * f4.s + P3)

  return {
    mean: ownMean,
    apogee: U,
    anomaly: A,
    meanPlanet,
    shighrocca,
    steps: { a1, s1, P1, a2: f2.a, s2: f2.s, P2, a3: f3.a, s3: f3.s, P3, a4: f4.a, s4: f4.s },
    foldedShighraAnomaly: f4.a,
    trueLongitude,
    retrograde: f4.a >= table.retrogradeLimit && f4.a <= 360 - table.retrogradeLimit,
  }
}

export interface SssNodeState {
  readonly mean: number
  readonly apogee: number
  readonly anomaly: number
  /** Unnormalised mean of body 8 (memo §4 "Nodes"). */
  readonly unnormalisedNode: number
  readonly ketu: number
  readonly rahu: number
}

export function sssNodeState(x: number, y: number): SssNodeState {
  const M = sssMean('Node', x, y)
  const U = sssApogee('Node', x, y)
  return {
    mean: M,
    apogee: U,
    anomaly: N(U - M),
    unnormalisedNode: M,
    ketu: N(M),
    rahu: N(M + 180),
  }
}

// ─── §6 SSS ayanamsa ────────────────────────────────────────────────

/** f(x): ±27° libration over 7,200 years (memo §6). */
export function sssAyanamsaAtDayCount(x: number): number {
  const t = x * 0.002737785151635915 * 0.0001388888888888889
  const a = frac(t) * 108
  if (a >= -27 && a <= 27) return -a
  if (a > 27 && a <= 81) return a - 54
  if (a > 81 && a < 108) return 108 - a
  if (a >= -81 && a < -27) return a + 54
  if (a >= -108 && a < -81) return -(a + 108)
  throw new RangeError(`SSS ayanamsa phase out of range: ${a}`)
}

/**
 * The active ayanamsa at day count x (memo §5–§6). Only the SSS ayanamsa is
 * implemented under the SSS model: f(x) + adjustment. Other ayanamsas as JHora
 * mixes them are untraced (memo §11.3) and not on the supported list.
 */
export function activeAyanamsaAtDayCount(x: number, ayanamsa: AyanamsaSetting): number {
  if (ayanamsa.id !== 'sss') {
    throw new RangeError(`The SSS model has no ${ayanamsa.id} ayanamsa implementation (memo §11.3)`)
  }
  return sssAyanamsaAtDayCount(x) + ayanamsa.adjustmentArcseconds / 3600
}

// ─── §5 Equation of time and apparent day count ─────────────────────

/** Equation of time in days from the Sun's mean M, anomaly A and active ayanamsa (memo §5). */
export function sssEquationOfTime(M: number, A: number, ay: number): number {
  const L = N(M + ay) * RAD
  const Ar = N(A) * RAD
  const tanE = Math.tan(0.20943951023931953)
  const ye = tanE * tanE
  let v = (Math.sin(L + L) * ye - Math.sin(4 * L) * ye * ye * 0.5) - Math.sin(Ar) * 0.037968001610174
  v = v - Math.sin(Ar + Ar) * 0.0004504903582094299
  v = v + Math.cos(L + L) * Math.sin(Ar) * ye * 0.075936003220348
  return v * DEG * 0.002777777777777778
}

export interface SssApparentDayCount {
  readonly activeAyanamsaAtX: number
  readonly e1: number
  readonly e2: number
  /** x′ = e₂ + x. */
  readonly xPrime: number
}

/** memo §5: two equation-of-time steps with the active ayanamsa evaluated at x. */
export function sssApparentDayCount(x: number, y: number, ayanamsa: AyanamsaSetting): SssApparentDayCount {
  const ay = activeAyanamsaAtDayCount(x, ayanamsa)
  const sun1 = sssSunState(x, y)
  const e1 = sssEquationOfTime(sun1.mean, sun1.anomaly, ay)
  const sun2 = sssSunState(e1 + x, y)
  const e2 = sssEquationOfTime(sun2.mean, sun2.anomaly, ay)
  return { activeAyanamsaAtX: ay, e1, e2, xPrime: e2 + x }
}

// ─── §7 SSS sunrise ─────────────────────────────────────────────────

export interface SssSunriseResult {
  /** Local apparent hours. */
  readonly hours: number
  readonly iterations: number
}

/** memo §7. `dayCount` selects civil day d = trunc(dayCount). */
export function sssSunriseHours(
  dayCount: number,
  y: number,
  latitude: number,
  cap: number = SSS_SUNRISE_ITERATION_CAP
): SssSunriseResult {
  const d = Math.trunc(dayCount)
  let h = 6
  for (let iteration = 1; iteration <= cap; iteration++) {
    const X = h * 0.041666666666666664 + d
    let lambda = sssSunTrue(X, y) + sssAyanamsaAtDayCount(X)
    if (lambda > 360) lambda -= 360
    let b: number
    let sign: 1 | -1
    if (lambda <= 90) {
      b = lambda
      sign = 1
    } else if (lambda <= 180) {
      b = 180 - lambda
      sign = 1
    } else if (lambda <= 270) {
      b = lambda - 180
      sign = -1
    } else {
      b = 360 - lambda
      sign = -1
    }
    const delta = jhAsin(Math.sin(b * RAD) * Math.sin(EPSILON_24_RAD))
    const p = Math.tan(delta) * Math.tan(latitude * RAD)
    const cara = p >= 1 ? 900 : jhAsin(p) * 572.9577951308232
    const next = (60 - (cara * 0.016666666666666666 * sign + 45)) * 0.4
    if (!Number.isFinite(next)) throw new SssRangeError('latitude', `SSS sunrise is undefined at latitude ${latitude}°.`)
    if (Math.abs(next - h) <= 1.1574074074074074e-06) return { hours: next, iterations: iteration }
    h = next
  }
  throw new SssIterationLimitError('sunrise', cap)
}

// ─── §8 Lagna ───────────────────────────────────────────────────────

/**
 * Rising part ρ(φ, λ, s) in minutes of time (memo §8). The cosine term really
 * uses 24·sin λ degrees. ε = 24° is taken as {@link EPSILON_24_RAD}; cos ε is
 * the same double whether ε is that constant or 24·rad (they differ by one ulp,
 * sin ε by one ulp too — an effect ~10⁻¹⁴°, below every tolerance).
 */
export function rho(latitude: number, lambda: number, s: 1 | -1): number {
  const sinL = Math.sin(lambda * RAD)
  const arg = (Math.cos(EPSILON_24_RAD) * sinL) / Math.cos((24 * sinL) * RAD)
  const first = arg === 1 ? 360 : arg === -1 ? -360 : 4 * jhAsin(arg) * DEG
  const delta = jhAsin(Math.sin(EPSILON_24_RAD) * sinL)
  return first + s * 4 * jhAsin(Math.tan(latitude * RAD) * Math.tan(delta)) * DEG
}

/** B = ρ(φ, 90, +1) + ρ(φ, 90, −1); JHora caches it per latitude. */
export function obliqueAscensionBase(latitude: number): number {
  return rho(latitude, 90, 1) + rho(latitude, 90, -1)
}

/** Oblique ascension OA(λ_nirayana, ay), in minutes of time (memo §8). */
export function obliqueAscension(lambda: number, ay: number, latitude: number, base: number): number {
  const L = N(lambda + ay)
  const q = Math.trunc(L * 0.011111111111111112)
  let result: number
  switch (q) {
    case 0: result = rho(latitude, L, -1) + 0; break
    case 1: result = base - rho(latitude, 180 - L, 1); break
    case 2: result = rho(latitude, L - 180, 1) + base; break
    case 3: result = 2 * base - rho(latitude, 360 - L, -1); break
    default: result = rho(latitude, L - 360, -1) + 2 * base; break
  }
  return N(result * 0.25) * 4
}

/** Shortest arc between p and q (memo §8 `dist`). */
export function shortestArc(p: number, q: number): number {
  let value = Math.abs(p - q)
  while (value >= 360) value -= 360
  if (value > 180) value = 360 - value
  return value
}

export interface SssLagnaState {
  /** Local apparent JD of the instant. */
  readonly jBirth: number
  readonly thisSunriseHours: number
  readonly nextSunriseHours: number
  /** julday of this sunrise in the local apparent frame. */
  readonly j1: number
  /** Minutes since sunrise scaled to a 1440-minute sunrise-to-sunrise day. */
  readonly t: number
  readonly sunAtSunrise: number
  readonly sunNow: number
  readonly solvedL: number
  readonly iterations: number
  /** Lagna before the §6 mixing correction. */
  readonly sssLagna: number
}

/** memo §8, from the §2/§5 day counts of the instant. */
export function sssLagna(
  julianDayUt: number,
  observer: Observer,
  x: number,
  xPrime: number,
  y: number,
  sssAyanamsaAtXPrime: number,
  cap: number = SSS_LAGNA_ITERATION_CAP
): SssLagnaState {
  const lStored = -observer.eastLongitude
  const jBirth = (julianDayUt - lStored * 0.002777777777777778) + (xPrime - x)
  const n = Math.trunc(xPrime)
  const h1 = sssSunriseHours(n + 0.5, y, observer.latitude).hours
  const birthDate = revjulDate(jBirth)
  let j1 = julday(birthDate.year, birthDate.month, birthDate.day, h1)
  let thisSunrise: number
  let nextSunrise: number
  if (j1 <= jBirth) {
    thisSunrise = h1
    nextSunrise = sssSunriseHours(n + 1.5, y, observer.latitude).hours
  } else {
    nextSunrise = h1
    thisSunrise = sssSunriseHours(n - 0.5, y, observer.latitude).hours
    const previousDate = revjulDate(jBirth - 1)
    j1 = julday(previousDate.year, previousDate.month, previousDate.day, thisSunrise)
  }
  const t = ((jBirth - j1) * 34560) / ((nextSunrise + 24) - thisSunrise)
  const sunAtSunrise = sssSunTrue(xPrime + (j1 - jBirth), y)
  const sunNow = sssSunTrue(xPrime, y)

  const ay = sssAyanamsaAtXPrime
  const base = obliqueAscensionBase(observer.latitude)
  if (!Number.isFinite(base)) {
    throw new SssRangeError('latitude', `The SSS Lagna is undefined at latitude ${observer.latitude}°.`)
  }
  const target = obliqueAscension(sunAtSunrise, ay, observer.latitude, base) + t
  let L = N(t * 0.25 + sunAtSunrise)
  let iterations = 0
  for (;;) {
    const oa = obliqueAscension(L, ay, observer.latitude, base)
    if (shortestArc(oa * 0.25, target * 0.25) <= 0.00020833333333333335) break
    if (iterations >= cap) throw new SssIterationLimitError('Lagna', cap)
    L = N((target - oa) * 0.25 + L)
    iterations++
  }
  const sssLagnaValue = N((N(L) + sunNow) - sunAtSunrise)
  return {
    jBirth,
    thisSunriseHours: thisSunrise,
    nextSunriseHours: nextSunrise,
    j1,
    t,
    sunAtSunrise,
    sunNow,
    solvedL: L,
    iterations,
    sssLagna: sssLagnaValue,
  }
}

// ─── Full chain at one instant ──────────────────────────────────────

export type SssGraha = 'Sun' | 'Moon' | 'Mars' | 'Mercury' | 'Jupiter' | 'Venus' | 'Saturn' | 'Rahu' | 'Ketu'

export interface SssInstantState {
  readonly julianDayUt: number
  readonly x: number
  readonly y: number
  readonly ayanamsaAtX: number
  readonly apparent: SssApparentDayCount
  readonly xPrime: number
  /** (x′ − x) × 1440, in minutes. */
  readonly equationOfTimeMinutes: number
  /** f(x′): the reported SSS ayanamsa. */
  readonly sssAyanamsa: number
  /** Active ayanamsa at x′ (SSS: f(x′) + adjustment). */
  readonly activeAyanamsa: number
  /** f(x′) − active(x′), added to every graha and the Lagna (memo §6). */
  readonly mixingCorrection: number
  readonly years: SssYears
  readonly sun: SssLuminaryState
  readonly moon: SssLuminaryState
  readonly planets: Readonly<Record<SssPlanet, SssPlanetState>>
  readonly node: SssNodeState
  /** Final sidereal longitudes (mixed), [0, 360). */
  readonly longitudes: Readonly<Record<SssGraha, number>>
  readonly retrograde: Readonly<Record<SssGraha, boolean>>
}

function mix(value: number, correction: number): number {
  const mixed = value + correction
  return mixed >= 0 && mixed < 360 ? mixed : N(mixed)
}

/** memo §2–§6 for every graha at one UT instant, observer-bound. */
export function sssStateAt(julianDayUt: number, observer: Observer, ayanamsa: AyanamsaSetting): SssInstantState {
  assertSssEvaluationInstant(julianDayUt)
  const { x, y } = sssDayCount(julianDayUt, observer)
  const apparent = sssApparentDayCount(x, y, ayanamsa)
  const xPrime = apparent.xPrime
  const sssAyanamsa = sssAyanamsaAtDayCount(xPrime)
  const activeAyanamsa = activeAyanamsaAtDayCount(xPrime, ayanamsa)
  const mixingCorrection = sssAyanamsa - activeAyanamsa

  const sun = sssSunState(xPrime, y)
  const moon = sssMoonState(xPrime, y)
  const planets = {
    Mars: sssPlanetState('Mars', xPrime, y, sun.mean),
    Mercury: sssPlanetState('Mercury', xPrime, y, sun.mean),
    Jupiter: sssPlanetState('Jupiter', xPrime, y, sun.mean),
    Venus: sssPlanetState('Venus', xPrime, y, sun.mean),
    Saturn: sssPlanetState('Saturn', xPrime, y, sun.mean),
  }
  const node = sssNodeState(xPrime, y)

  const longitudes = {
    Sun: mix(sun.trueLongitude, mixingCorrection),
    Moon: mix(moon.trueLongitude, mixingCorrection),
    Mars: mix(planets.Mars.trueLongitude, mixingCorrection),
    Mercury: mix(planets.Mercury.trueLongitude, mixingCorrection),
    Jupiter: mix(planets.Jupiter.trueLongitude, mixingCorrection),
    Venus: mix(planets.Venus.trueLongitude, mixingCorrection),
    Saturn: mix(planets.Saturn.trueLongitude, mixingCorrection),
    Rahu: mix(node.rahu, mixingCorrection),
    Ketu: mix(node.ketu, mixingCorrection),
  }
  return {
    julianDayUt,
    x,
    y,
    ayanamsaAtX: apparent.activeAyanamsaAtX,
    apparent,
    xPrime,
    equationOfTimeMinutes: (xPrime - x) * 1440,
    sssAyanamsa,
    activeAyanamsa,
    mixingCorrection,
    years: sssYears(xPrime),
    sun,
    moon,
    planets,
    node,
    longitudes,
    retrograde: {
      Sun: false,
      Moon: false,
      Mars: planets.Mars.retrograde,
      Mercury: planets.Mercury.retrograde,
      Jupiter: planets.Jupiter.retrograde,
      Venus: planets.Venus.retrograde,
      Saturn: planets.Saturn.retrograde,
      // Nodes always report retrograde (requirements 2.3; fixtures A6).
      Rahu: true,
      Ketu: true,
    },
  }
}

export interface SssAscendantState extends SssLagnaState {
  readonly instant: SssInstantState
  /** Lagna after the §6 mixing correction, [0, 360). */
  readonly lagna: number
}

/** memo §8 Lagna at one UT instant through the full chain, observer-bound. */
export function sssAscendantAt(julianDayUt: number, observer: Observer, ayanamsa: AyanamsaSetting): SssAscendantState {
  assertSssLatitude(observer.latitude)
  const instant = sssStateAt(julianDayUt, observer, ayanamsa)
  const lagnaState = sssLagna(julianDayUt, observer, instant.x, instant.xPrime, instant.y, instant.sssAyanamsa)
  return { ...lagnaState, instant, lagna: mix(lagnaState.sssLagna, instant.mixingCorrection) }
}
