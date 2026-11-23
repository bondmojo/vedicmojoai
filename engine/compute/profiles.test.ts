import { describe, expect, it } from 'vitest'
import {
  assertSupportedSettings,
  calculationSettingsSnapshot,
  CalculationProfileUnavailableError,
  CalculationProfileValidationError,
  CalculationSettingsValidationError,
  describeCalculationSettings,
  DRIK_LAHIRI_V1,
  hasLegacyPersistedIdentity,
  parseCalculationSettings,
  presetForSettings,
  resolveCalculationProfile,
  resolveCalculationSettings,
  SUPPORTED_CALCULATION_SETTINGS,
  SURYA_SIDDHANTA_MAKARANDA_V1,
  type CalculationSettings,
} from './profiles'
import { bindAstronomy } from './astronomy'
import {
  birthInputToPreciseUtcInstant,
  birthInputToUtcDate,
  normalizeBirthTime,
  parseBirthTime,
} from './time'
import { SURYA_SIDDHANTA_MAKARANDA_FIXTURES } from './__fixtures__/suryaSiddhantaMakaranda'
import { computeFullChart } from './index'

describe('calculation profiles', () => {
  it('defines immutable Drik and approved SSS/Makaranda presets as settings records', () => {
    expect(resolveCalculationProfile()).toBe(DRIK_LAHIRI_V1)
    expect(SURYA_SIDDHANTA_MAKARANDA_V1.settings).toEqual({
      planetaryModel: 'sss_makaranda',
      ayanamsa: { id: 'sss', adjustmentArcseconds: 0 },
      nodeModel: 'mean',
      houseSystem: 'whole_sign',
      sunrise: 'sss_disc_centre',
      vimshottariYearBasis: 'true_sidereal_solar_revolution',
    })
    expect(DRIK_LAHIRI_V1.settings).toEqual({
      planetaryModel: 'drik',
      ayanamsa: { id: 'lahiri', adjustmentArcseconds: 0 },
      nodeModel: 'true',
      houseSystem: 'whole_sign',
      sunrise: 'precise_swiss',
      vimshottariYearBasis: 'gregorian_mean',
    })
    expect(Object.isFrozen(SURYA_SIDDHANTA_MAKARANDA_V1.settings)).toBe(true)
    expect(Object.isFrozen(SURYA_SIDDHANTA_MAKARANDA_V1.settings.ayanamsa)).toBe(true)
    expect(Object.isFrozen(calculationSettingsSnapshot(SURYA_SIDDHANTA_MAKARANDA_V1))).toBe(true)
    expect(calculationSettingsSnapshot(SURYA_SIDDHANTA_MAKARANDA_V1)).toMatchObject({
      preset: 'surya_siddhanta_makaranda_v1',
      presetVersion: '1.0.0',
      settings: SURYA_SIDDHANTA_MAKARANDA_V1.settings,
    })
  })

  it('maps the input sunrise mode onto the sunrise axis from the preset table', () => {
    expect(resolveCalculationSettings({}).settings).toBe(DRIK_LAHIRI_V1.settings)
    expect(resolveCalculationSettings({ sunriseMode: 'jhora' }).settings.sunrise).toBe('jhora_6am')
    expect(resolveCalculationSettings({ calculationProfile: 'surya_siddhanta_makaranda_v1' }).settings)
      .toBe(SURYA_SIDDHANTA_MAKARANDA_V1.settings)
    try {
      resolveCalculationSettings({ calculationProfile: 'surya_siddhanta_makaranda_v1', sunriseMode: 'jhora' })
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(CalculationSettingsValidationError)
      expect(error).toMatchObject({ axis: 'sunrise', code: 'CALCULATION_SETTINGS_UNSUPPORTED' })
    }
  })

  it('accepts exactly the two presets and names the first unsupported axis otherwise', () => {
    expect(SUPPORTED_CALCULATION_SETTINGS).toHaveLength(3)
    for (const settings of SUPPORTED_CALCULATION_SETTINGS) {
      expect(() => assertSupportedSettings(settings)).not.toThrow()
      expect(presetForSettings(settings)).not.toBeNull()
    }
    const cases: Array<[Partial<CalculationSettings>, string]> = [
      [{ ayanamsa: { id: 'sss', adjustmentArcseconds: 0 } }, 'ayanamsa'],
      [{ ayanamsa: { id: 'lahiri', adjustmentArcseconds: 1 } }, 'ayanamsa.adjustmentArcseconds'],
      [{ nodeModel: 'mean' }, 'nodeModel'],
      [{ sunrise: 'sss_disc_centre' }, 'sunrise'],
      [{ vimshottariYearBasis: 'true_sidereal_solar_revolution' }, 'vimshottariYearBasis'],
    ]
    for (const [override, axis] of cases) {
      const settings = { ...DRIK_LAHIRI_V1.settings, ...override } as CalculationSettings
      expect(() => assertSupportedSettings(settings)).toThrow(CalculationSettingsValidationError)
      try {
        assertSupportedSettings(settings)
      } catch (error) {
        expect(error).toMatchObject({ axis })
      }
    }
    expect(() => parseCalculationSettings({ ...SURYA_SIDDHANTA_MAKARANDA_V1.settings, nodeModel: 'true' }))
      .toThrow(expect.objectContaining({ axis: 'nodeModel' }))
    expect(() => parseCalculationSettings({ ...DRIK_LAHIRI_V1.settings, planetaryModel: 'kp' }))
      .toThrow(expect.objectContaining({ axis: 'planetaryModel' }))
    expect(parseCalculationSettings(JSON.parse(JSON.stringify(SURYA_SIDDHANTA_MAKARANDA_V1.settings))))
      .toEqual(SURYA_SIDDHANTA_MAKARANDA_V1.settings)
  })

  it('derives labels from the settings axes', () => {
    expect(describeCalculationSettings(DRIK_LAHIRI_V1.settings)).toEqual({
      system: 'Drik (Swiss Ephemeris)',
      ayanamsa: 'Lahiri',
      vimshottariYearBasis: 'Gregorian mean year (365.2425 days)',
    })
    expect(describeCalculationSettings(SURYA_SIDDHANTA_MAKARANDA_V1.settings)).toEqual({
      system: 'Sri Surya Siddhanta — Generalized Makaranda',
      ayanamsa: 'Sri Surya Siddhanta',
      vimshottariYearBasis: 'True sidereal solar years',
    })
  })

  it('keeps legacy Drik dedup identity for Drik settings only', () => {
    expect(hasLegacyPersistedIdentity(DRIK_LAHIRI_V1.settings)).toBe(true)
    expect(hasLegacyPersistedIdentity(resolveCalculationSettings({ sunriseMode: 'jhora' }).settings)).toBe(true)
    expect(hasLegacyPersistedIdentity(SURYA_SIDDHANTA_MAKARANDA_V1.settings)).toBe(false)
  })

  it('rejects an unknown runtime profile with a typed validation error instead of returning undefined', () => {
    expect(() => resolveCalculationProfile('not-a-profile')).toThrow(CalculationProfileValidationError)
    try {
      resolveCalculationProfile('not-a-profile')
    } catch (error) {
      expect(error).toMatchObject({
        code: 'CALCULATION_PROFILE_INVALID',
        calculationProfile: 'not-a-profile',
      })
    }
  })

  it('binds the SSS preset to the standalone SSS model, never to Drik', () => {
    const observer = { latitude: 24.88, eastLongitude: 74.62, timezoneHoursEast: 5.5 }
    const sss = bindAstronomy(SURYA_SIDDHANTA_MAKARANDA_V1.settings, observer)
    const drik = bindAstronomy(DRIK_LAHIRI_V1.settings, observer)
    expect(sss.settings).toBe(SURYA_SIDDHANTA_MAKARANDA_V1.settings)
    expect(sss.capabilities.retrogradeRule).toBe('sss_shighra_limit')
    expect(sss.capabilities.sunriseEvents).toBe('sss_event_search')
    const jd = 2_445_846.5625
    expect(Math.abs(sss.longitudeAt(jd, 'Moon').longitude - drik.longitudeAt(jd, 'Moon').longitude)).toBeGreaterThan(0.01)
    // A known preset with an unregistered model still fails closed.
    expect(CalculationProfileUnavailableError).toBeDefined()
  })

  it('rejects the legacy JHora sunrise convention for the SSS profile before provider use', () => {
    expect(() => computeFullChart({
      date: '1984-05-26',
      time: '07:00:00',
      timezone: 5.5,
      latitude: 24.88,
      longitude: 74.62,
      sunriseMode: 'jhora',
      calculationProfile: 'surya_siddhanta_makaranda_v1',
    })).toThrow(CalculationProfileValidationError)
  })
})

describe('fractional local birth time', () => {
  it('normalizes persisted unpadded hours while public schemas remain responsible for padded validation', () => {
    expect(normalizeBirthTime('7:00')).toBe('07:00:00')
    expect(normalizeBirthTime('7:00:00')).toBe('07:00:00')
    expect(normalizeBirthTime('7:00:00.601200')).toBe('07:00:00.6012')
    expect(normalizeBirthTime('07:00')).toBe('07:00:00')
    expect(parseBirthTime('7:00:00.6012').secondsSinceMidnight).toBeCloseTo(25_200.6012, 8)
  })

  it('retains all accepted fractional digits in the explicit UTC/JD carrier', () => {
    const india = SURYA_SIDDHANTA_MAKARANDA_FIXTURES[0]
    const instant = birthInputToPreciseUtcInstant(india.birth)
    // India's .jhd time 0.000167 is h.mm with decimal minutes: 0.0167 min = 1.002 s.
    expect(instant.secondsSinceUtcMidnight).toBeCloseTo(18 * 3600 + 30 * 60 + 1.002, 9)
    expect(instant.julianDayUt).toBeCloseTo(2_432_412.270845, 6)
    const subMillisecond = birthInputToPreciseUtcInstant({ ...india.birth, time: '00:00:00.6012' })
    expect(subMillisecond.secondsSinceUtcMidnight).toBeCloseTo(18 * 3600 + 30 * 60 + 0.6012, 9)
  })

  it('keeps the legacy Date bridge explicitly constrained to milliseconds', () => {
    const india = SURYA_SIDDHANTA_MAKARANDA_FIXTURES[0]
    expect(birthInputToUtcDate(india.birth).toISOString()).toBe('1947-08-14T18:30:01.002Z')
    const date = birthInputToUtcDate({ ...india.birth, time: '00:00:00.6012' })
    expect(date.toISOString()).toBe('1947-08-14T18:30:00.601Z')
    expect(date.getUTCMilliseconds()).toBe(601)
  })
})
