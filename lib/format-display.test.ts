import { describe, expect, it } from 'vitest'
import { dignityText, formatDay, formatDms, formatUtcInstant } from './format-display'

describe('formatDms', () => {
  it('carries rounded seconds into minutes instead of showing 60', () => {
    expect(formatDms(13 + 48 / 60 + 59.7 / 3600)).toBe('13°49\'00"')
  })

  it('never rounds a graha into the next sign', () => {
    expect(formatDms(29.99999999)).toBe('29°59\'59"')
    expect(formatDms(59.99999999)).toBe('59°59\'59"')
  })
})

describe('dates and labels', () => {
  it('writes days and UTC instants in words', () => {
    expect(formatDay('2026-05-15T12:00:00Z', 'UTC')).toBe('15 May 2026')
    expect(formatUtcInstant('2024-01-01T12:34:56.000Z')).toBe('1 Jan 2024, 12:34:56 UTC')
  })

  it('writes a dignity key as words', () => {
    expect(dignityText('great_enemy')).toBe('Great enemy')
  })
})
