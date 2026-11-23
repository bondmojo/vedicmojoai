/**
 * Pure TypeScript Gregorian `julday` / `revjul` (memo §1).
 *
 * JHora feeds its SSS block a Julian Day built by Swiss Ephemeris' Gregorian
 * `swe_julday`, and its dasha search round-trips instants through
 * `swe_revjul`. These reimplement the memo's stated operation order so the
 * SSS path matches JHora bit for bit without loading the native module
 * (requirements 8.10). No other module may compute an SSS Julian Day.
 */

export interface CivilDate {
  readonly year: number
  readonly month: number
  readonly day: number
}

export interface CivilDateTime extends CivilDate {
  /** Hours of the day, kept at full precision. */
  readonly hour: number
}

/** memo §1 `julday(Y, M, D, hour)`, Gregorian calendar. */
export function julday(year: number, month: number, day: number, hour: number): number {
  const u = month < 3 ? year - 1 : year
  let mPrime = month + 1
  if (mPrime < 4) mPrime += 12
  let jd = Math.floor((u + 4712) * 365.25) + Math.floor(30.6 * mPrime + 0.000001) + day + hour / 24 - 63.5
  jd = jd - (Math.floor(Math.abs(u) / 100) - Math.floor(Math.abs(u) / 400)) + 2
  return jd
}

/** memo §1 `revjul(jd)`, Gregorian calendar. The hour is kept at full precision. */
export function revjul(jd: number): CivilDateTime {
  let u0 = jd + 32082.5
  let u1 = u0 + Math.floor(u0 / 36525) - Math.floor(u0 / 146100) - 38
  if (jd >= 1830691.5) u1 += 1
  u0 = u0 + Math.floor(u1 / 36525) - Math.floor(u1 / 146100) - 38
  const u2 = Math.floor(u0 + 123)
  const u3 = Math.floor((u2 - 122.2) / 365.25)
  const u4 = Math.floor((u2 - Math.floor(365.25 * u3)) / 30.6001)
  let month = u4 - 1
  if (month > 12) month -= 12
  const day = u2 - Math.floor(365.25 * u3) - Math.floor(30.6001 * u4)
  const year = u3 + Math.floor((u4 - 2) / 12) - 4800
  const hour = (jd - Math.floor(jd + 0.5) + 0.5) * 24
  return { year, month, day, hour }
}

/** The civil date part of `revjul(jd)` ("revjul-date" in memo §8). */
export function revjulDate(jd: number): CivilDate {
  const { year, month, day } = revjul(jd)
  return { year, month, day }
}

const MS_PER_DAY = 86_400_000

/** UTC Date → UT Julian day through `julday`, keeping milliseconds. */
export function dateToJulianDayPure(date: Date): number {
  const hour =
    date.getUTCHours() +
    date.getUTCMinutes() / 60 +
    (date.getUTCSeconds() + date.getUTCMilliseconds() / 1000) / 3600
  return julday(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(), hour)
}

/**
 * UT Julian day → UTC Date through `revjul`. `second` rounds to the nearest
 * whole second, `millisecond` to the nearest millisecond.
 */
export function julianDayToDatePure(jd: number, precision: 'second' | 'millisecond' = 'millisecond'): Date {
  const { year, month, day, hour } = revjul(jd)
  const unit = precision === 'second' ? 1000 : 1
  const ms = Math.round((hour * 3_600_000) / unit) * unit
  // Date.UTC normalizes an hour value of 24:00 into the next day.
  return new Date(Date.UTC(year, month - 1, day) + ms)
}

/** Whole milliseconds between two Julian days (for diagnostics and tests). */
export function julianDayDifferenceMs(a: number, b: number): number {
  return (a - b) * MS_PER_DAY
}
