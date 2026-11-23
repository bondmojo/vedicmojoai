import { describe, expect, it } from 'vitest'
import {
  bhavaLagna,
  bhriguBindu,
  computeSunrisePoints,
  ghatiLagna,
  horaLagna,
  hoursSinceSunrise,
  localWeekday,
  pranapada,
  saturnPart,
  SunrisePointInvariantError,
  vighatiLagna,
} from './sunrisePoints'

/** Model-neutral rules of memo §11.2 on synthetic inputs. */
describe('model-neutral sunrise points', () => {
  it('advances the Sun at sunrise by 15°, 30°, 75° and 300° per clock hour', () => {
    expect(bhavaLagna(10, 2)).toBe(40)
    expect(horaLagna(10, 2)).toBe(70)
    expect(ghatiLagna(10, 2)).toBe(160)
    expect(vighatiLagna(10, 2)).toBe(250)
    expect(horaLagna(350, 1)).toBe(20)
  })

  it('Pranapada adds 300°·e plus 0°/240°/120° for a movable/fixed/dual natal Sun', () => {
    expect(pranapada(5, 0.1)).toBeCloseTo(35, 12) // Aries, movable
    expect(pranapada(35, 0.1)).toBeCloseTo((35 + 30 + 240) % 360, 12) // Taurus, fixed
    expect(pranapada(65, 0.1)).toBeCloseTo((65 + 30 + 120) % 360, 12) // Gemini, dual
  })

  it('Bhrigu Bindu is the forward midpoint, also when the Moon is below Rahu', () => {
    expect(bhriguBindu(40, 100)).toBe(70)
    // Moon below Rahu: the plain average (190) would be 180° off.
    expect(bhriguBindu(350, 30)).toBe(10)
  })

  it('treats a negative elapsed time as an invariant failure, never adding 24 h', () => {
    expect(hoursSinceSunrise(2_450_000.75, 2_450_000.5)).toBeCloseTo(6, 9)
    expect(() => hoursSinceSunrise(2_450_000.4, 2_450_000.5)).toThrow(SunrisePointInvariantError)
  })

  it('day parts start from the weekday lord; night parts from the fifth lord', () => {
    const events = { sunrise: 10, sunset: 10.5, nextSunrise: 11 }
    // Saturday day: Saturn rules the first part.
    expect(saturnPart(10.1, events, 6)).toMatchObject({ isDay: true, partIndex: 0, partStart: 10 })
    // Sunday day: Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn → seventh part.
    expect(saturnPart(10.1, events, 0).partIndex).toBe(6)
    // Thursday night: starts from the fifth lord counting Jupiter as first (Moon) → Saturn is sixth.
    const thursdayNight = saturnPart(10.7, events, 4)
    expect(thursdayNight).toMatchObject({ isDay: false, partIndex: 5 })
    expect(thursdayNight.partStart).toBeCloseTo(10.5 + 5 * (0.5 / 8), 12)
    expect(thursdayNight.partMiddle).toBeCloseTo(10.5 + 5.5 * (0.5 / 8), 12)
    expect(() => saturnPart(11.2, events, 4)).toThrow(SunrisePointInvariantError)
  })

  it('reads the weekday from the local civil date of the instant', () => {
    expect(localWeekday(2_451_545.0, 0)).toBe(6) // 2000-01-01 12:00 UT, Saturday
    expect(localWeekday(2_451_544.4, 0)).toBe(5) // 1999-12-31 21:36 UT, Friday
    expect(localWeekday(2_451_544.4, 5.5)).toBe(6) // 2000-01-01 03:06 IST, Saturday
  })

  it('takes Gulika and Mandi from the supplied Lagna function at the start and middle of Saturn’s part', () => {
    const events = { sunrise: 2_451_545.0 - 5.5 / 24 + 0.25, sunset: 2_451_545.0 - 5.5 / 24 + 0.75, nextSunrise: 2_451_545.0 - 5.5 / 24 + 1.25 }
    const seen: number[] = []
    const points = computeSunrisePoints({
      birthJulianDayUt: events.sunrise + 0.1,
      events,
      timezoneHoursEast: 5.5,
      sunAtSunrise: 100,
      natalSun: 101,
      moon: 200,
      rahu: 150,
      lagnaAt: (jd) => {
        seen.push(jd)
        return jd - events.sunrise
      },
    })
    expect(points.saturnPart.weekday).toBe(6)
    expect(points.gulika).toBe(0)
    expect(points.mandi).toBeCloseTo(0.5 / 16, 12)
    expect(seen).toHaveLength(2)
    expect(points.hoursSinceSunrise).toBeCloseTo(2.4, 6)
  })
})
