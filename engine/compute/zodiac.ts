/**
 * Pure zodiac helpers shared by every planetary model.
 *
 * Moved out of `planets.ts` / `astronomy/drikLahiri.ts` so that importing them
 * no longer loads the native Swiss Ephemeris module (design "Engine
 * boundaries"). The functions are unchanged.
 */

export const SIGNS = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
] as const

export function getSignName(signNumber: number): string {
  return SIGNS[((signNumber - 1) % 12 + 12) % 12]
}

export function longitudeToSign(longitude: number): number {
  return Math.floor((((longitude % 360) + 360) % 360) / 30) + 1
}

/**
 * Modulo wrap used by the transit and Gochar accessors, which have always
 * normalized this way (`normLong` in the pre-extraction `transits.ts` /
 * `gochar.ts`). Not bit-exact for an already-in-range double — see
 * {@link wrapLongitudeExact}.
 */
export function normalizeLongitude(longitude: number): number {
  return ((longitude % 360) + 360) % 360
}

/**
 * Wrap used by the natal placement path, where it must be a bit-exact no-op for
 * a longitude already in [0, 360).
 *
 * The pre-extraction `computePlanetPositions` normalized with a branch
 * (`if (lon < 0) lon += 360; if (lon >= 360) lon -= 360`) and `computeAscendant`
 * did not normalize at all, so both left an in-range double untouched.
 * `normalizeLongitude` does not: its intermediate `longitude + 360` crosses a
 * binade and drops low mantissa bits, perturbing in-range values by ~1 ULP
 * (~6e-14°). That is far below any display or acceptance tolerance, but natal
 * longitudes feed `Math.floor(lon / 30)` sign and nakshatra boundaries, so the
 * exact form is retained here rather than rounded first.
 */
export function wrapLongitudeExact(longitude: number): number {
  if (longitude >= 0 && longitude < 360) return longitude
  const wrapped = longitude % 360
  if (wrapped >= 0) return wrapped
  // A tiny negative magnitude rounds `wrapped + 360` up to exactly 360, which is
  // out of range. The legacy branchy form caught this with its second `if`; keep
  // that behavior so the result is always in [0, 360).
  const shifted = wrapped + 360
  return shifted < 360 ? shifted : 0
}

export function signNumberForLongitude(longitude: number): number {
  return Math.floor(normalizeLongitude(longitude) / 30) + 1
}

/** Sign number from an exactly-wrapped longitude. See {@link wrapLongitudeExact}. */
export function signNumberForLongitudeExact(longitude: number): number {
  return Math.floor(wrapLongitudeExact(longitude) / 30) + 1
}
