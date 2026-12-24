import fs from 'node:fs'
import path from 'node:path'
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { SURYA_SIDDHANTA_MAKARANDA_FIXTURES } from '../__fixtures__/suryaSiddhantaMakaranda'
import { SURYA_SIDDHANTA_MAKARANDA_V1 } from '../profiles'
import { SssIterationLimitError, bracketSearch, reduceAngle } from './eventSearch'
import { julday, revjul } from './julianDay'
import { drikLahiriProvider } from './drikLahiri'
import { SSS_EVENT_SEARCH_PARAMETERS, roundTripThroughLocalTime, sssDayEvents, sssEventAngle } from './sssEvents'
import { sssPlanetaryModel } from './sssModel'
import {
  N,
  SSS_EVALUATION_JD_RANGE,
  SssRangeError,
  assertSssBirthDate,
  assertSssEvaluationInstant,
  assertSssLatitude,
  sssAscendantAt,
  sssDayCount,
  sssLagna,
  sssMean,
  sssStateAt,
  sssSunriseHours,
} from './suryaSiddhantaMakaranda'
import type { Observer } from './types'

/**
 * Tasks 3.1–3.5. Expected values come only from the JHora fixtures
 * (`__fixtures__/suryaSiddhantaMakaranda.ts`) and the formula memo
 * (`docs/reference/surya-siddhanta-makaranda/jhora-8.0-sss-formula-memo-2026-11-22.md`).
 */

const SETTINGS = SURYA_SIDDHANTA_MAKARANDA_V1.settings
const AYANAMSA = SETTINGS.ayanamsa
const [INDIA, MOJO] = SURYA_SIDDHANTA_MAKARANDA_FIXTURES

function observerOf(fixture: typeof INDIA): Observer {
  return { latitude: fixture.birth.latitude, eastLongitude: fixture.birth.longitude, timezoneHoursEast: fixture.birth.timezone }
}

function arcsecondDelta(actual: number, expected: number): number {
  return ((((actual - expected) % 360) + 540) % 360 - 180) * 3600
}

const dms = (degrees: number, minutes: number, seconds: number) => degrees + minutes / 60 + seconds / 3600

// ─── memo §12 intermediates ─────────────────────────────────────────

const MEMO_12 = {
  india: {
    jd: 2432412.270844931,
    x: 1843946.9853356716,
    y: 1.4482101666666694,
    ayanamsaAtX: 21.724960152837156,
    xPrime: 1843946.9823754546,
    eotMinutes: -4.26271241158247,
    ayanamsaAtXPrime: 21.724960031270584,
    yearsSinceKali: 5048.33066875138,
    yearsSinceCreation: 1955885048.3306687,
    bodies: {
      Sun: [119.036727691, 77.292808664, 318.256080973, 117.580780405],
      Moon: [94.725511727, 272.654668249, 177.929156522, 94.909346172],
      Mars: [25.341707419, 130.045821621, 93.695020272, 67.070379001],
      Mercury: [63.597401185, 220.474815474, 304.560673494, 108.388564716],
      Jupiter: [222.196674490, 171.378624800, 256.840053201, 207.252108660],
      Venus: [108.425151599, 79.875071409, 349.388423908, 113.956177485],
      Saturn: [104.889652743, 236.626407075, 14.147074947, 111.976538934],
      Node: [217.289061771, null, 142.710938229, 217.289061771],
    },
  },
  mojo: {
    jd: 2445846.5625,
    x: 1857381.2697970695,
    y: -1.141511499999993,
    ayanamsaAtX: 22.27666292065618,
    xPrime: 1857381.2719578925,
    eotMinutes: 3.1115850806236267,
    ayanamsaAtXPrime: 22.276663009394213,
    yearsSinceKali: 5085.110867292955,
    yearsSinceCreation: 1955885085.1108673,
    bodies: {
      Sun: [39.915396329, 77.293994825, 37.378598496, 41.244482673],
      Moon: [349.752059206, 329.005752879, 339.253693673, 347.955113153],
      Mars: [225.173613521, 130.046446885, 174.741782808, 202.197073311],
      Mercury: [321.012941134, 220.475943400, 281.097544805, 20.598073353],
      Jupiter: [258.537607000, 171.381383315, 141.377789329, 260.890619400],
      Venus: [32.135471317, 79.876711193, 352.220074988, 37.319762739],
      Saturn: [194.123241881, 236.626526610, 205.792154448, 196.493763008],
      Node: [225.475362611, null, 134.524637389, 225.475362611],
    },
  },
} as const

describe('memo §1–§6 intermediates (memo §12)', () => {
  for (const fixture of [INDIA, MOJO]) {
    const expected = MEMO_12[fixture.id]
    const bound = sssPlanetaryModel.bind(SETTINGS, observerOf(fixture))

    it(`${fixture.id}: reproduces every §12 scalar bit for bit`, () => {
      const jd = bound.julianDayFromCivil(fixture.birth)
      expect(jd).toBe(expected.jd)
      const state = sssStateAt(jd, observerOf(fixture), AYANAMSA)
      expect(state.x).toBe(expected.x)
      expect(state.y).toBe(expected.y)
      expect(state.ayanamsaAtX).toBe(expected.ayanamsaAtX)
      expect(state.xPrime).toBe(expected.xPrime)
      expect(state.equationOfTimeMinutes).toBe(expected.eotMinutes)
      expect(state.sssAyanamsa).toBe(expected.ayanamsaAtXPrime)
      expect(state.years.Y).toBe(expected.yearsSinceKali)
      expect(state.years.T).toBe(expected.yearsSinceCreation)
      // With the SSS ayanamsa and no adjustment the mixing correction is exactly 0 (memo §6).
      expect(state.mixingCorrection).toBe(0)
      expect(state.activeAyanamsa).toBe(state.sssAyanamsa)
    })

    it(`${fixture.id}: mean, apogee, anomaly and true place of every body to the memo's 9 decimals`, () => {
      const state = sssStateAt(expected.jd, observerOf(fixture), AYANAMSA)
      const actual = {
        Sun: [state.sun.mean, state.sun.apogee, state.sun.anomaly, state.sun.trueLongitude],
        Moon: [state.moon.mean, state.moon.apogee, state.moon.anomaly, state.moon.trueLongitude],
        Mars: [state.planets.Mars.mean, state.planets.Mars.apogee, state.planets.Mars.anomaly, state.planets.Mars.trueLongitude],
        Mercury: [state.planets.Mercury.mean, state.planets.Mercury.apogee, state.planets.Mercury.anomaly, state.planets.Mercury.trueLongitude],
        Jupiter: [state.planets.Jupiter.mean, state.planets.Jupiter.apogee, state.planets.Jupiter.anomaly, state.planets.Jupiter.trueLongitude],
        Venus: [state.planets.Venus.mean, state.planets.Venus.apogee, state.planets.Venus.anomaly, state.planets.Venus.trueLongitude],
        Saturn: [state.planets.Saturn.mean, state.planets.Saturn.apogee, state.planets.Saturn.anomaly, state.planets.Saturn.trueLongitude],
        Node: [state.node.mean, null, state.node.anomaly, state.node.ketu],
      } as const
      for (const [body, values] of Object.entries(expected.bodies) as Array<[string, readonly (number | null)[]]>) {
        values.forEach((value: number | null, column: number) => {
          if (value === null) return
          const got = actual[body as keyof typeof actual][column] as number
          expect(Math.abs(got - value), `${fixture.id} ${body} column ${column}: ${got} vs ${value}`).toBeLessThanOrEqual(5.000001e-10)
        })
      }
    })
  }
})

describe('SSS ayanamsa (memo §6)', () => {
  it('matches the memo values India 21°43′29.86″ and Mojo 22°16′35.99″', () => {
    const india = sssPlanetaryModel.bind(SETTINGS, observerOf(INDIA))
    const mojo = sssPlanetaryModel.bind(SETTINGS, observerOf(MOJO))
    expect(Math.abs(arcsecondDelta(india.ayanamsaAt(MEMO_12.india.jd), dms(21, 43, 29.86)))).toBeLessThanOrEqual(0.01)
    expect(Math.abs(arcsecondDelta(mojo.ayanamsaAt(MEMO_12.mojo.jd), dms(22, 16, 35.99)))).toBeLessThanOrEqual(0.01)
  })
})

// ─── Natal goldens (requirements 8.4) ───────────────────────────────

describe('India and Mojo natal goldens', () => {
  for (const fixture of [INDIA, MOJO]) {
    it(`${fixture.id}: Lagna and nine grahas within 0.01″, with JHora's retrograde flags`, () => {
      const bound = sssPlanetaryModel.bind(SETTINGS, observerOf(fixture))
      const jd = bound.julianDayFromCivil(fixture.birth)
      const ascendant = bound.ascendantAt(jd)
      const planets = bound.planetsAt(jd, ascendant.signNumber)
      for (const expected of fixture.natal) {
        const actual = expected.body === 'Lagna'
          ? { longitude: ascendant.longitude, retrograde: false }
          : planets.find((planet) => planet.planet === expected.body)!
        const delta = arcsecondDelta(actual.longitude, expected.longitude)
        expect(Math.abs(delta), `${fixture.id} ${expected.body} delta ${delta.toFixed(4)}″`).toBeLessThanOrEqual(0.01)
        expect(actual.retrograde, `${fixture.id} ${expected.body} retrograde`).toBe(expected.retrograde)
      }
    })
  }

  it('Ketu is the node and Rahu is node + 180°, both retrograde with a negative uniform speed', () => {
    const bound = sssPlanetaryModel.bind(SETTINGS, observerOf(MOJO))
    const planets = bound.planetsAt(MEMO_12.mojo.jd, 2)
    const rahu = planets.find((planet) => planet.planet === 'Rahu')!
    const ketu = planets.find((planet) => planet.planet === 'Ketu')!
    expect(ketu.longitude).toBe(N(sssStateAt(MEMO_12.mojo.jd, observerOf(MOJO), AYANAMSA).node.unnormalisedNode))
    expect(rahu.longitude).toBe(N(sssStateAt(MEMO_12.mojo.jd, observerOf(MOJO), AYANAMSA).node.unnormalisedNode + 180))
    expect(rahu.retrograde && ketu.retrograde).toBe(true)
    expect(rahu.speed).toBeLessThan(0)
    expect(rahu.speed).toBeCloseTo(ketu.speed, 12)
    // Mean node: −232238 revolutions per mahayuga's civil days, per day of the
    // apparent day count; the equation of time's drift changes it by ~1e-4.
    expect(rahu.speed / (-360 * 232238 / 1577917828)).toBeCloseTo(1, 3)
  })

  it('reports retrograde from the śīghra limits even where the numeric speed has the other sign', () => {
    // The flag is the model's own; it is never inferred from speed (requirements 2.5).
    const bound = sssPlanetaryModel.bind(SETTINGS, observerOf(MOJO))
    const planets = bound.planetsAt(MEMO_12.mojo.jd, 2)
    for (const body of ['Mars', 'Jupiter', 'Saturn']) {
      const planet = planets.find((entry) => entry.planet === body)!
      expect(planet.retrograde).toBe(true)
      const state = sssStateAt(MEMO_12.mojo.jd, observerOf(MOJO), AYANAMSA).planets[body as 'Mars']
      expect(state.foldedShighraAnomaly).toBeGreaterThanOrEqual({ Mars: 169.392457108346, Jupiter: 123.999650368356, Saturn: 114.8 }[body]!)
    }
  })

  it('disagrees with Drik/Lahiri on the same birth data (no hidden Drik substitution)', () => {
    const bound = sssPlanetaryModel.bind(SETTINGS, observerOf(MOJO))
    const sss = bound.planetsAt(MEMO_12.mojo.jd, 2)
    const drik = drikLahiriProvider.computePlanets(drikLahiriProvider.birthInputToJulianDay(MOJO.birth), 2)
    const moonGap = Math.abs(arcsecondDelta(sss[1].longitude, drik[1].longitude))
    expect(moonGap).toBeGreaterThan(60)
  })
})

// ─── Observer dependence (requirements 2.10, 8.13) ──────────────────

describe('observer-bound evaluation (memo §2)', () => {
  const jd = MEMO_12.india.jd
  const at = (eastLongitude: number): Observer => ({ latitude: 28.6, eastLongitude, timezoneHoursEast: 5.5 })
  const UJJAIN = 75.7684565

  it('mean places shift by (daily motion − Rᵢ/4320000) × y/360 between observers', () => {
    for (const [body, perY] of [['Moon', -0.1925], ['Sun', -0.0144]] as const) {
      for (const eastLongitude of [77.2, -74.0]) {
        const ujjain = sssDayCount(jd, at(UJJAIN))
        const place = sssDayCount(jd, at(eastLongitude))
        const shift = sssMean(body, place.x, place.y) - sssMean(body, ujjain.x, ujjain.y)
        expect(shift / (place.y / 360)).toBeCloseTo(perY, 3)
      }
    }
  })

  it('true Moon and Sun at one UT instant differ by the memo §2 amount: ≈ −2.8″ Delhi, ≈ +4.8′ New York for the Moon', () => {
    const moonAt = (eastLongitude: number) => sssStateAt(jd, at(eastLongitude), AYANAMSA).longitudes.Moon
    const sunAt = (eastLongitude: number) => sssStateAt(jd, at(eastLongitude), AYANAMSA).longitudes.Sun
    const delhi = arcsecondDelta(moonAt(77.2), moonAt(UJJAIN))
    const newYork = arcsecondDelta(moonAt(-74.0), moonAt(UJJAIN))
    expect(delhi).toBeLessThan(-1)
    expect(delhi).toBeGreaterThan(-5)
    expect(newYork / 60).toBeGreaterThan(3.5)
    expect(newYork / 60).toBeLessThan(6)
    // Sun: about 22″ at New York.
    expect(arcsecondDelta(sunAt(-74.0), sunAt(UJJAIN))).toBeGreaterThan(15)
    expect(arcsecondDelta(sunAt(-74.0), sunAt(UJJAIN))).toBeLessThan(30)
  })

  it('the ayanamsa varies with longitude by up to ~0.15″', () => {
    const ayanamsaAt = (eastLongitude: number) => sssStateAt(jd, at(eastLongitude), AYANAMSA).sssAyanamsa
    const spread = Math.abs(arcsecondDelta(ayanamsaAt(-179), ayanamsaAt(179)))
    expect(spread).toBeGreaterThan(0.05)
    expect(spread).toBeLessThan(0.2)
  })

  it('the bound model keeps its observer; there is no location-free SSS evaluation', () => {
    const delhi = sssPlanetaryModel.bind(SETTINGS, at(77.2))
    const newYork = sssPlanetaryModel.bind(SETTINGS, at(-74.0))
    expect(delhi.longitudeAt(jd, 'Moon').longitude).not.toBe(newYork.longitudeAt(jd, 'Moon').longitude)
    expect(delhi.observer.eastLongitude).toBe(77.2)
  })
})

// ─── Range, latitude and loop caps (requirements 2.1, 2.7, 8.15) ────

describe('supported range and limits', () => {
  it('accepts both inclusive birth-date edges and rejects the first dates outside', () => {
    expect(() => assertSssBirthDate('1800-01-01')).not.toThrow()
    expect(() => assertSssBirthDate('2399-12-31')).not.toThrow()
    for (const date of ['1799-12-31', '2400-01-01']) {
      expect(() => assertSssBirthDate(date)).toThrow(SssRangeError)
      try {
        assertSssBirthDate(date)
      } catch (error) {
        expect(error).toMatchObject({ range: 'birth', code: 'CALCULATION_RANGE_INVALID' })
      }
    }
    const bound = sssPlanetaryModel.bind(SETTINGS, observerOf(INDIA))
    expect(() => bound.julianDayFromCivil({ date: '1799-12-31', time: '23:59:59', timezone: 5.5 })).toThrow(SssRangeError)
    expect(() => bound.julianDayFromCivil({ date: '1800-01-01', time: '00:00:00', timezone: 5.5 })).not.toThrow()
  })

  it('accepts both evaluation-range edges and rejects the first instants outside', () => {
    const first = SSS_EVALUATION_JD_RANGE.first
    const last = SSS_EVALUATION_JD_RANGE.endExclusive
    expect(first).toBe(julday(1650, 1, 1, 0))
    expect(() => assertSssEvaluationInstant(first)).not.toThrow()
    expect(() => assertSssEvaluationInstant(julday(2549, 12, 31, 23.999))).not.toThrow()
    expect(() => assertSssEvaluationInstant(first - 1e-6)).toThrow(SssRangeError)
    expect(() => assertSssEvaluationInstant(last)).toThrow(SssRangeError)
    expect(() => sssStateAt(last, observerOf(INDIA), AYANAMSA)).toThrow(expect.objectContaining({ range: 'evaluation' }))
  })

  it('requires |latitude| < 66° at bind time', () => {
    expect(() => assertSssLatitude(65.999999)).not.toThrow()
    expect(() => assertSssLatitude(-65.999999)).not.toThrow()
    for (const latitude of [66, -66, 70, Number.NaN]) {
      expect(() => sssPlanetaryModel.bind(SETTINGS, { latitude, eastLongitude: 0, timezoneHoursEast: 0 }))
        .toThrow(expect.objectContaining({ range: 'latitude', code: 'CALCULATION_LATITUDE_UNSUPPORTED' }))
    }
  })

  it('raises a typed error when the sunrise or Lagna loop reaches its cap, and the fixtures need far fewer', () => {
    const { x, y } = sssDayCount(MEMO_12.india.jd, observerOf(INDIA))
    const needed = sssSunriseHours(Math.trunc(x) + 0.5, y, INDIA.birth.latitude).iterations
    expect(needed).toBeLessThan(10)
    expect(() => sssSunriseHours(Math.trunc(x) + 0.5, y, INDIA.birth.latitude, 1)).toThrow(SssIterationLimitError)

    const state = sssStateAt(MEMO_12.mojo.jd, observerOf(MOJO), AYANAMSA)
    const lagna = sssLagna(MEMO_12.mojo.jd, observerOf(MOJO), state.x, state.xPrime, state.y, state.sssAyanamsa)
    expect(lagna.iterations).toBeLessThan(20)
    expect(() => sssLagna(MEMO_12.mojo.jd, observerOf(MOJO), state.x, state.xPrime, state.y, state.sssAyanamsa, 0))
      .toThrow(SssIterationLimitError)

    expect(() => bracketSearch({
      d: (t) => reduceAngle(t * 360),
      start: 0.5,
      step: 0.01,
      tolerance: 1e-9,
      maxStepBacks: 2,
      maxRefinements: 10,
      name: 'test',
    })).toThrow(SssIterationLimitError)
  })
})

// ─── Julian Day and wrap properties (memo §1) ───────────────────────

describe('memo §1 julday / revjul', () => {
  it('round-trips civil dates and keeps fractional seconds', () => {
    fc.assert(fc.property(
      fc.integer({ min: 1650, max: 2549 }),
      fc.integer({ min: 1, max: 12 }),
      fc.integer({ min: 1, max: 28 }),
      fc.double({ min: 0, max: 23.999999, noNaN: true }),
      (year, month, day, hour) => {
        const back = revjul(julday(year, month, day, hour))
        expect([back.year, back.month, back.day]).toEqual([year, month, day])
        expect(Math.abs(back.hour - hour) * 3600).toBeLessThan(1e-4)
      }
    ))
    // India: 1.002 s survives the conversion.
    const jd = julday(1947, 8, 15, -5.5 + 1.002 / 3600)
    expect((jd - julday(1947, 8, 15, -5.5)) * 86400).toBeCloseTo(1.002, 4)
  })

  it('agrees with the Gregorian calendar across month, leap-day and century boundaries', () => {
    expect(julday(2000, 1, 1, 12)).toBe(2451545)
    expect(julday(2000, 3, 1, 0) - julday(2000, 2, 28, 0)).toBe(2)
    expect(julday(1900, 3, 1, 0) - julday(1900, 2, 28, 0)).toBe(1)
    expect(revjul(2451545)).toEqual({ year: 2000, month: 1, day: 1, hour: 12 })
  })

  it('N() is a bit-exact passthrough on [0, 360) and wraps others into it', () => {
    fc.assert(fc.property(fc.double({ min: 0, max: 360, maxExcluded: true, noNaN: true }), (value) => {
      expect(Object.is(N(value), value === 0 ? 0 : value)).toBe(true)
    }))
    fc.assert(fc.property(fc.double({ min: -1e4, max: 1e4, noNaN: true }), (value) => {
      const wrapped = N(value)
      expect(wrapped).toBeGreaterThanOrEqual(0)
      expect(wrapped).toBeLessThan(360)
    }))
  })
})

// ─── Bracket search and day events (memo §9 steps 3–7, §11.1) ───────

describe('bracket search', () => {
  it('finds a 0°/360° rollover from a later start and returns the later bracket end', () => {
    const root = 10.123456789
    const d = (t: number) => reduceAngle((t - root) * 360)
    const result = bracketSearch({ d, start: root + 0.3, step: 0.05, tolerance: 1.1574074074074073e-05, maxStepBacks: 50, maxRefinements: 100, name: 'test' })
    expect(result.instant).toBe(result.later)
    expect(result.instant).toBeGreaterThanOrEqual(root - 1e-12)
    expect(result.instant - root).toBeLessThanOrEqual(1.1574074074074073e-05)
  })
})

describe('SSS sunrise and sunset events (memo §11.1)', () => {
  for (const fixture of [INDIA, MOJO]) {
    it(`${fixture.id}: Lagna meets the Sun at sunrise and Sun + 180° at sunset, around the birth`, () => {
      const jd = MEMO_12[fixture.id].jd
      const events = sssDayEvents(jd, observerOf(fixture), AYANAMSA)
      expect(events.sunrise).toBeLessThanOrEqual(jd)
      expect(events.sunrise).toBeLessThan(events.sunset)
      expect(events.sunset).toBeLessThan(events.nextSunrise)
      expect(events.nextSunrise - events.sunrise).toBeGreaterThan(0.99)
      expect(events.nextSunrise - events.sunrise).toBeLessThan(1.01)
      for (const [instant, offset] of [[events.sunrise, 0], [events.sunset, 180], [events.nextSunrise, 0]] as const) {
        const ascendant = sssAscendantAt(instant, observerOf(fixture), AYANAMSA)
        const gap = arcsecondDelta(ascendant.lagna, ascendant.instant.longitudes.Sun + offset)
        // The later end of a 1/15 s bracket: at or just past the root, by less
        // than the Lagna's motion in 1/15 s (≲ 1.1″).
        expect(gap).toBeGreaterThanOrEqual(-0.001)
        expect(gap).toBeLessThan(1.1)
        // Stored through local date and time (memo §11.1 step 4).
        expect(instant).toBe(roundTripThroughLocalTime(instant, fixture.birth.timezone))
      }
    })

    it(`${fixture.id}: each event is the later end of a ≤ 1/15 s bracket`, () => {
      const jd = MEMO_12[fixture.id].jd
      const events = sssDayEvents(jd, observerOf(fixture), AYANAMSA)
      for (const [instant, kind] of [[events.sunrise, 'sunrise'], [events.sunset, 'sunset'], [events.nextSunrise, 'sunrise']] as const) {
        expect(sssEventAngle(kind, instant, observerOf(fixture), AYANAMSA)).toBeLessThan(120)
        expect(sssEventAngle(kind, instant - SSS_EVENT_SEARCH_PARAMETERS.toleranceDays * 1.01, observerOf(fixture), AYANAMSA))
          .toBeGreaterThan(240)
      }
    })
  }

  it('India (a 00:00 birth) anchors to the previous civil day’s sunrise', () => {
    const events = sssDayEvents(MEMO_12.india.jd, observerOf(INDIA), AYANAMSA)
    const localSunrise = revjul(events.sunrise + 5.5 / 24)
    expect([localSunrise.year, localSunrise.month, localSunrise.day]).toEqual([1947, 8, 14])
    expect(SSS_EVENT_SEARCH_PARAMETERS).toMatchObject({
      stepDays: 0.08333333333333333,
      toleranceDays: 7.716049382716049e-07,
      sunriseOffsetDegrees: 0,
    })
  })
})

// ─── Provider isolation (requirements 8.10) ─────────────────────────

describe('SSS model isolation', () => {
  const SSS_MODULES = [
    'suryaSiddhantaMakaranda.ts',
    'sssModel.ts',
    'sssEvents.ts',
    'eventSearch.ts',
    'julianDay.ts',
  ].map((file) => path.join(__dirname, file))

  function transitiveImports(entry: string, seen = new Set<string>()): Set<string> {
    if (seen.has(entry)) return seen
    seen.add(entry)
    const source = fs.readFileSync(entry, 'utf8')
    for (const match of source.matchAll(/(?:import|export)[^'"]*from\s+['"]([^'"]+)['"]/g)) {
      const specifier = match[1]
      if (!specifier.startsWith('.')) {
        seen.add(specifier)
        continue
      }
      const resolved = path.resolve(path.dirname(entry), specifier)
      const file = [`${resolved}.ts`, path.join(resolved, 'index.ts')].find((candidate) => fs.existsSync(candidate))
      if (file) transitiveImports(file, seen)
    }
    return seen
  }

  it('never imports Swiss Ephemeris, the Drik provider or planets.ts, even transitively', () => {
    for (const entry of SSS_MODULES) {
      const imports = [...transitiveImports(entry)]
      expect(imports.filter((item) => /swisseph|drikLahiri|[\\/]planets\.ts$|astronomy[\\/]index\.ts$/.test(item)), entry).toEqual([])
    }
  })
})
