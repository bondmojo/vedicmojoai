/**
 * engine/computeVimshottari.ts — Deterministic Vimshottari Dasha computation.
 *
 * Pure function. No LLM, no external dependencies, no side effects.
 * Computes the full 120-year Vimshottari dasha tree from the Moon's
 * sidereal longitude and birth datetime.
 *
 * Self-verifying: throws DashaIntegrityError if the computed tree
 * does not sum to exactly 120 years (± 1 day tolerance).
 */

import { DashaIntegrityError } from '@/lib/errors'
import type { AntarDasha, DashaTree, MahaDasha, Planet, PratyanDasha } from '@/lib/types'
import {
  DASHA_SEQUENCE,
  DASHA_YEARS,
  TOTAL_DASHA_YEARS,
  YEAR_DAYS,
} from './constants'
import { locateInNakshatra } from './compute/nakshatras'

// ─── Helper Functions ───────────────────────────────────────────────

const MS_PER_DAY = 24 * 60 * 60 * 1000

/**
 * Adds a fractional number of days to a date.
 * Returns a new Date object — never mutates the input.
 */
function addDays(date: Date, days: number): Date {
  const result = new Date(date.getTime())
  result.setTime(result.getTime() + days * 24 * 60 * 60 * 1000)
  return result
}

/**
 * Gets the starting index in DASHA_SEQUENCE for a given nakshatra lord.
 * The dasha sequence starts from the birth nakshatra's lord.
 */
function getDashaSequenceStartIndex(nakshatraLord: Planet): number {
  const idx = DASHA_SEQUENCE.findIndex((d) => d.lord === nakshatraLord)
  if (idx === -1) {
    throw new DashaIntegrityError(`Unknown dasha lord: ${nakshatraLord}`)
  }
  return idx
}

// ─── Main Computation ───────────────────────────────────────────────

/**
 * Computes the full Vimshottari dasha tree from birth data.
 *
 * @param moonLongitudeDeg - Moon's sidereal longitude in degrees (0–360).
 * @param birthDatetime - Birth date and time.
 * @returns Complete DashaTree covering 120 years from the balance of first dasha.
 * @throws {DashaIntegrityError} If inputs are invalid or integrity check fails.
 *
 * @example
 * ```typescript
 * const tree = computeVimshottari(146.75, new Date('1990-04-15T06:30:00+05:30'))
 * console.log(tree.balance_years) // e.g., 12.34
 * console.log(tree.mahadashas.length) // 9
 * ```
 */
export function computeVimshottari(
  moonLongitudeDeg: number,
  birthDatetime: Date
): DashaTree {
  // ─── Input validation ─────────────────────────────────────────
  // 360 is accepted as 0°: a Decimal(8,4) moonLongitude rounds a Moon in
  // [359.99995°, 360°) up to 360.0000, and locateInNakshatra normalizes it.
  // The negated form also rejects NaN, which `< 0 || > 360` lets through.
  if (!(moonLongitudeDeg >= 0 && moonLongitudeDeg <= 360)) {
    throw new DashaIntegrityError(
      `Moon longitude must be 0–360, got ${moonLongitudeDeg}`
    )
  }
  if (isNaN(birthDatetime.getTime())) {
    throw new DashaIntegrityError('Invalid birth datetime')
  }

  // ─── Step 1: Determine birth nakshatra and its lord ───────────
  // Index and elapsed fraction come from one quotient (locateInNakshatra).
  // Taking the fraction from `lon % span` instead put a Moon at exactly 40°
  // at the very end of Rohini: a ~0 Moon balance and a Mars MD from birth.
  // The input check accepts [0, 360]; the locator's normalization reads 360
  // as 0° (the start of Ashwini) and −0 as 0, and changes no other accepted value.
  const { nakshatraIndex, fraction: positionInNakshatra } = locateInNakshatra(moonLongitudeDeg)
  const nakshatraLord = DASHA_SEQUENCE[nakshatraIndex % 9].lord

  // Actually look up in the full nakshatra table for correctness:
  // The nakshatra lord follows the repeating Ketu-Venus-Sun-Moon-Mars-Rahu-Jup-Sat-Merc pattern
  const dashaLordIndex = nakshatraIndex % 9
  const birthNakshatraLord = DASHA_SEQUENCE[dashaLordIndex].lord
  const birthNakshatraYears = DASHA_SEQUENCE[dashaLordIndex].years

  // ─── Step 2: Compute balance of first dasha ───────────────────
  // positionInNakshatra (Step 1) is how far the Moon has traversed its nakshatra, in [0, 1).
  // Balance = remaining portion × lord's total years
  const balanceYears = (1 - positionInNakshatra) * birthNakshatraYears

  // ─── Step 3: Lay out 9 Mahadashas covering 120 years ──────────
  const mahadashas: MahaDasha[] = []
  let currentDate = new Date(birthDatetime.getTime())

  // Start from the birth nakshatra lord, cycle through all 9
  for (let i = 0; i < 9; i++) {
    const seqIndex = (dashaLordIndex + i) % 9
    const lord = DASHA_SEQUENCE[seqIndex].lord
    const fullYears = DASHA_SEQUENCE[seqIndex].years

    // First MD uses balance; rest use full duration
    const effectiveYears = i === 0 ? balanceYears : fullYears
    const durationDays = effectiveYears * YEAR_DAYS

    const start = new Date(currentDate.getTime())
    const end = addDays(start, durationDays)

    // ─── Step 4: Compute Antardashas for this Mahadasha ─────────
    // The birth MD is the tail of a full-length MD that began before birth, so
    // its sub-periods are laid out over the full length and clipped at birth.
    const antardashas =
      i === 0
        ? computeBirthMahadashaAntardashas(lord, start, durationDays)
        : computeAntardashas(lord, start, durationDays)

    mahadashas.push({
      lord,
      start,
      end,
      duration_days: durationDays,
      antardashas,
    })

    currentDate = end
  }

  // ─── Step 5: Compute Pratyantardashas for ALL 9 MDs ───────────
  // PDs are pure arithmetic (cheap) and stored in full (~73KB serialized)
  // so that Duration Analysis can slice any date range without recomputing.
  // The birth MD's PDs were already laid out (and clipped) in Step 4.
  for (const md of mahadashas.slice(1)) {
    for (const ad of md.antardashas) {
      ad.pratyantardashas = computePratyantardashas(
        md.lord,
        ad.lord,
        ad.start,
        ad.duration_days
      )
    }
  }

  // ─── Step 6: Integrity checks ─────────────────────────────────
  const toleranceDays = 1

  // Check 1: Contiguity — each MD starts where the previous ended
  for (let i = 1; i < mahadashas.length; i++) {
    const gap = Math.abs(mahadashas[i].start.getTime() - mahadashas[i - 1].end.getTime())
    if (gap > 1000) {
      throw new DashaIntegrityError(
        `Dasha contiguity failed: gap of ${(gap / 86400000).toFixed(4)} days between MD ${i - 1} and ${i}`
      )
    }
  }

  // Check 2: Each MD's antardashas run contiguously from the MD start and sum
  // to the MD's duration. For the birth MD that is the balance: its clipped ADs
  // start at birth, not at the (pre-birth) start of the full-length MD.
  for (const md of mahadashas) {
    let cursor = md.start.getTime()
    for (const ad of md.antardashas) {
      if (Math.abs(ad.start.getTime() - cursor) > 1000) {
        throw new DashaIntegrityError(
          `AD contiguity failed for ${md.lord}-${ad.lord}: starts ${ad.start.toISOString()}, expected ${new Date(cursor).toISOString()}`
        )
      }
      cursor = ad.end.getTime()
    }

    const adSum = md.antardashas.reduce((sum, ad) => sum + ad.duration_days, 0)
    if (Math.abs(adSum - md.duration_days) > toleranceDays) {
      throw new DashaIntegrityError(
        `AD sum check failed for ${md.lord}: AD sum ${adSum.toFixed(2)} != MD duration ${md.duration_days.toFixed(2)}`
      )
    }
  }

  // Check 3: Total = balanceYears + (120 - birthLordYears) in days
  // (First MD is partial, remaining 8 are full; sum of all 9 lords' years = 120)
  const totalDays = mahadashas.reduce((sum, md) => sum + md.duration_days, 0)
  const expectedTotalYears = balanceYears + (TOTAL_DASHA_YEARS - birthNakshatraYears)
  const expectedDays = expectedTotalYears * YEAR_DAYS

  if (Math.abs(totalDays - expectedDays) > toleranceDays) {
    throw new DashaIntegrityError(
      `Dasha total check failed: ${totalDays.toFixed(2)} days != expected ${expectedDays.toFixed(2)} days`
    )
  }

  return {
    balance_years: balanceYears,
    mahadashas,
  }
}

// ─── Antardasha Computation ─────────────────────────────────────────

/**
 * Computes the antardashas (with their pratyantardashas) of the birth MD.
 *
 * The birth MD is the tail of a full-length MD that began before birth, at
 * `birth − elapsed`, where elapsed = full MD length − balance. Its ADs and PDs
 * keep their full proportions and are clipped to [birth, birth + balance];
 * any that end at or before birth are dropped. The AD and PD running at birth
 * therefore follow from the Moon's elapsed fraction of its nakshatra
 * (Parashara, JHora), and the clipped ADs sum to the balance.
 *
 * Exported for scripts/backfill-birth-mahadasha.ts, which rebuilds the birth
 * MD of charts stored before this layout.
 */
export function computeBirthMahadashaAntardashas(
  mdLord: Planet,
  birth: Date,
  balanceDays: number
): AntarDasha[] {
  const fullDays = DASHA_YEARS[mdLord] * YEAR_DAYS
  const fullStart = addDays(birth, balanceDays - fullDays)
  const end = addDays(birth, balanceDays)

  const antardashas = computeAntardashas(mdLord, fullStart, fullDays)
  for (const ad of antardashas) {
    ad.pratyantardashas = computePratyantardashas(mdLord, ad.lord, ad.start, ad.duration_days)
  }

  return clipPeriods(antardashas, birth, end).map((ad) => ({
    ...ad,
    pratyantardashas: clipPeriods(ad.pratyantardashas, birth, end),
  }))
}

/**
 * Clips periods to [from, to). Periods entirely outside are dropped; a clipped
 * period's duration_days is its clipped length. Never mutates the input.
 */
function clipPeriods<T extends { start: Date; end: Date; duration_days: number }>(
  periods: T[],
  from: Date,
  to: Date
): T[] {
  const clipped: T[] = []
  for (const period of periods) {
    const start = Math.max(period.start.getTime(), from.getTime())
    const end = Math.min(period.end.getTime(), to.getTime())
    if (end <= start) continue

    if (start === period.start.getTime() && end === period.end.getTime()) {
      clipped.push(period)
    } else {
      clipped.push({
        ...period,
        start: new Date(start),
        end: new Date(end),
        duration_days: (end - start) / MS_PER_DAY,
      })
    }
  }
  return clipped
}

/**
 * Computes the 9 antardashas within a mahadasha.
 *
 * The first antardasha belongs to the mahadasha lord itself.
 * Subsequent ADs follow the dasha sequence from the MD lord.
 * Each AD's duration = (MD duration × AD lord years) / 120.
 */
function computeAntardashas(
  mdLord: Planet,
  mdStart: Date,
  mdDurationDays: number
): AntarDasha[] {
  const antardashas: AntarDasha[] = []
  const mdLordIndex = getDashaSequenceStartIndex(mdLord)
  let currentDate = new Date(mdStart.getTime())

  for (let i = 0; i < 9; i++) {
    const adSeqIndex = (mdLordIndex + i) % 9
    const adLord = DASHA_SEQUENCE[adSeqIndex].lord
    const adLordYears = DASHA_YEARS[adLord]

    // AD duration = MD_duration × (AD_lord_years / 120)
    const adDurationDays = mdDurationDays * (adLordYears / TOTAL_DASHA_YEARS)

    const start = new Date(currentDate.getTime())
    const end = addDays(start, adDurationDays)

    antardashas.push({
      lord: adLord,
      start,
      end,
      duration_days: adDurationDays,
      pratyantardashas: [], // populated in Step 5 of computeVimshottari
    })

    currentDate = end
  }

  return antardashas
}

// ─── Pratyantardasha Computation ────────────────────────────────────

/**
 * Computes the 9 pratyantardashas within an antardasha.
 *
 * The first PD belongs to the antardasha lord itself.
 * Each PD's duration = (AD duration × PD lord years) / 120.
 *
 * Exported for scripts/backfill-pratyantardashas.ts, which fills PDs into
 * charts computed before full-PD storage.
 */
export function computePratyantardashas(
  _mdLord: Planet,
  adLord: Planet,
  adStart: Date,
  adDurationDays: number
): PratyanDasha[] {
  const pratyantardashas: PratyanDasha[] = []
  const adLordIndex = getDashaSequenceStartIndex(adLord)
  let currentDate = new Date(adStart.getTime())

  for (let i = 0; i < 9; i++) {
    const pdSeqIndex = (adLordIndex + i) % 9
    const pdLord = DASHA_SEQUENCE[pdSeqIndex].lord
    const pdLordYears = DASHA_YEARS[pdLord]

    // PD duration = AD_duration × (PD_lord_years / 120)
    const pdDurationDays = adDurationDays * (pdLordYears / TOTAL_DASHA_YEARS)

    const start = new Date(currentDate.getTime())
    const end = addDays(start, pdDurationDays)

    pratyantardashas.push({
      lord: pdLord,
      start,
      end,
      duration_days: pdDurationDays,
    })

    currentDate = end
  }

  return pratyantardashas
}

// ─── Calendar-mapped Vimshottari (settings year basis ≠ gregorian_mean) ──

/**
 * Maps signed dasha years from birth to a UTC instant. Supplied by a
 * Vimshottari year-basis strategy (engine/compute/vimshottariCalendar.ts);
 * never a fixed day count.
 */
export interface DashaCalendar {
  dateAtYears(signedYearsFromBirth: number): Date
}

export interface CalendarVimshottariOptions {
  /**
   * Whether AD/PD boundaries under this calendar are validated (requirements
   * 5.7). When false the tree is MD-only with `fractionalDashaStatus:
   * 'unvalidated'`.
   */
  readonly subperiods: boolean
}

/** Years-from-birth boundaries of one level: start + Σ parent × child / 120, closed on the parent's end. */
function childBoundaries(startYears: number, endYears: number, parentYears: number, parentLord: Planet): Array<{ lord: Planet; start: number; end: number; years: number }> {
  const index = getDashaSequenceStartIndex(parentLord)
  const children: Array<{ lord: Planet; start: number; end: number; years: number }> = []
  let cursor = startYears
  for (let i = 0; i < 9; i++) {
    const lord = DASHA_SEQUENCE[(index + i) % 9].lord
    const years = (parentYears * DASHA_YEARS[lord]) / TOTAL_DASHA_YEARS
    // The last child ends exactly where its parent ends, so the boundary is the
    // same instant (one search), not a rounding-different neighbour.
    const end = i === 8 ? endYears : cursor + years
    children.push({ lord, start: cursor, end, years })
    cursor = end
  }
  return children
}

/**
 * Vimshottari with dasha years mapped to instants by a calendar strategy
 * (JHora year type 3 for SSS: memo §9). Generic dasha ratios and the 120-year
 * structure are unchanged; only years → instant differs. The balance comes
 * from the shared `locateInNakshatra()`.
 *
 * Boundaries in years from birth: the first MD starts at −fraction × Y₁; ADs
 * and PDs add Y_parent × Y_child / 120 cumulatively (memo §9). The birth MD
 * is laid out over its full length and clipped at birth, like the Drik tree.
 */
export function computeVimshottariWithCalendar(
  moonLongitudeDeg: number,
  birthDatetime: Date,
  calendar: DashaCalendar,
  options: CalendarVimshottariOptions
): DashaTree {
  if (!(moonLongitudeDeg >= 0 && moonLongitudeDeg <= 360)) {
    throw new DashaIntegrityError(`Moon longitude must be 0–360, got ${moonLongitudeDeg}`)
  }
  if (isNaN(birthDatetime.getTime())) {
    throw new DashaIntegrityError('Invalid birth datetime')
  }

  const { nakshatraIndex, fraction } = locateInNakshatra(moonLongitudeDeg)
  const firstIndex = nakshatraIndex % 9
  const firstYears = DASHA_SEQUENCE[firstIndex].years
  const balanceYears = (1 - fraction) * firstYears

  const instants = new Map<number, Date>()
  const dateAt = (years: number): Date => {
    if (years === 0) return new Date(birthDatetime.getTime())
    let date = instants.get(years)
    if (!date) {
      date = calendar.dateAtYears(years)
      instants.set(years, date)
    }
    return new Date(date.getTime())
  }
  const span = (startYears: number, endYears: number) => {
    const start = dateAt(Math.max(startYears, 0))
    const end = dateAt(endYears)
    return { start, end, duration_days: (end.getTime() - start.getTime()) / MS_PER_DAY }
  }

  const mahadashas: MahaDasha[] = []
  let mdStart = -fraction * firstYears
  for (let i = 0; i < 9; i++) {
    const { lord, years } = DASHA_SEQUENCE[(firstIndex + i) % 9]
    const mdEnd = mdStart + years
    const antardashas: AntarDasha[] = []
    if (options.subperiods) {
      for (const ad of childBoundaries(mdStart, mdEnd, years, lord)) {
        if (ad.end <= 0) continue
        const pratyantardashas: PratyanDasha[] = childBoundaries(ad.start, ad.end, ad.years, ad.lord)
          .filter((pd) => pd.end > 0)
          .map((pd) => ({ lord: pd.lord, ...span(pd.start, pd.end) }))
        antardashas.push({ lord: ad.lord, ...span(ad.start, ad.end), pratyantardashas })
      }
    }
    mahadashas.push({ lord, ...span(mdStart, mdEnd), antardashas })
    mdStart = mdEnd
  }

  // ─── Integrity (requirements 8.7) ──────────────────────────────
  for (let i = 0; i < mahadashas.length; i++) {
    const md = mahadashas[i]
    if (!(md.end.getTime() > md.start.getTime())) {
      throw new DashaIntegrityError(`MD ${md.lord} does not advance: ${md.start.toISOString()} → ${md.end.toISOString()}`)
    }
    if (i > 0 && md.start.getTime() !== mahadashas[i - 1].end.getTime()) {
      throw new DashaIntegrityError(`Dasha contiguity failed between MD ${i - 1} and ${i}`)
    }
    // A true sidereal solar year is ≈ 365.26 days; a full MD must average one.
    if (i > 0) {
      const daysPerYear = md.duration_days / DASHA_YEARS[md.lord]
      if (!(daysPerYear > 365.2 && daysPerYear < 365.32)) {
        throw new DashaIntegrityError(`MD ${md.lord} averages ${daysPerYear} days per dasha year`)
      }
    }
    if (options.subperiods) {
      let cursor = md.start.getTime()
      for (const ad of md.antardashas) {
        if (ad.start.getTime() !== cursor) throw new DashaIntegrityError(`AD contiguity failed for ${md.lord}-${ad.lord}`)
        let pdCursor = ad.start.getTime()
        for (const pd of ad.pratyantardashas) {
          if (pd.start.getTime() !== pdCursor) throw new DashaIntegrityError(`PD contiguity failed for ${md.lord}-${ad.lord}-${pd.lord}`)
          pdCursor = pd.end.getTime()
        }
        if (pdCursor !== ad.end.getTime()) throw new DashaIntegrityError(`PDs do not fill ${md.lord}-${ad.lord}`)
        cursor = ad.end.getTime()
      }
      if (cursor !== md.end.getTime()) throw new DashaIntegrityError(`ADs do not fill MD ${md.lord}`)
    }
  }

  return {
    balance_years: balanceYears,
    mahadashas,
    fractionalDashaStatus: options.subperiods ? 'complete' : 'unvalidated',
  }
}
