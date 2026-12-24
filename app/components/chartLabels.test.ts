import { describe, expect, it } from 'vitest'
import { layoutLabels } from './chartLabels'

const BOX = { cx: 100, cy: 100, w: 150, h: 90 }

/** Left and right edge of each label, estimated the way the layout does. */
function spans(labels: string[]) {
  const { fontSize, positions } = layoutLabels(labels, BOX)
  return positions.map((p, i) => {
    const half = (labels[i].length * 0.6 * fontSize) / 2
    return { left: p.x - half, right: p.x + half, y: p.y }
  })
}

describe('layoutLabels', () => {
  it('uses the largest font when the labels fit', () => {
    expect(layoutLabels(['Su', 'Mo'], BOX).fontSize).toBe(17)
  })

  it('never overlaps labels sharing a row, and keeps each row inside the box', () => {
    const labels = ['(Sa)++^', '†(Ke)', 'Su-', '(Sa)++', 'GL', '(Me)-', '(Uk)', 'A10', 'Mo--', 'Ma+', 'AL', 'HL']
    const placed = spans(labels)
    for (const [i, a] of placed.entries()) {
      expect(a.left).toBeGreaterThanOrEqual(BOX.cx - BOX.w / 2 - 0.01)
      expect(a.right).toBeLessThanOrEqual(BOX.cx + BOX.w / 2 + 0.01)
      for (const b of placed.slice(i + 1)) {
        if (a.y !== b.y) continue
        expect(Math.min(a.right, b.right)).toBeLessThan(Math.max(a.left, b.left))
      }
    }
  })

  it('shrinks a crowded cell, but not below the smallest font', () => {
    const crowded = Array.from({ length: 60 }, () => '(Sa)++')
    expect(layoutLabels(crowded, BOX).fontSize).toBe(10)
  })
})
