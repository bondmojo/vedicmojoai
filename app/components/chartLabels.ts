/**
 * Places the labels of one chart cell: the largest font that fits the cell's box,
 * with each row packed by the labels' own widths so neighbours never run together.
 * All units are those of the chart's 480-unit viewBox.
 */

export interface LabelBox {
  cx: number
  cy: number
  w: number
  h: number
}

export interface LabelLayout {
  fontSize: number
  positions: { x: number; y: number }[]
}

const MAX_FONT = 17
const MIN_FONT = 10
/** Estimated glyph width, inter-label gap and line height, as fractions of the font size. */
const CHAR_WIDTH = 0.6
const GAP = 0.5
const LINE_HEIGHT = 1.2

function packRows(labels: string[], fontSize: number, maxWidth: number): number[][] {
  const rows: number[][] = []
  let used = 0
  labels.forEach((label, index) => {
    const width = label.length * CHAR_WIDTH * fontSize
    const row = rows[rows.length - 1]
    if (row && used + GAP * fontSize + width <= maxWidth) {
      row.push(index)
      used += GAP * fontSize + width
    } else {
      rows.push([index])
      used = width
    }
  })
  return rows
}

export function layoutLabels(labels: string[], box: LabelBox): LabelLayout {
  let fontSize = MAX_FONT
  let rows = packRows(labels, fontSize, box.w)
  while (fontSize > MIN_FONT && rows.length * LINE_HEIGHT * fontSize > box.h) {
    fontSize -= 1
    rows = packRows(labels, fontSize, box.w)
  }

  const lineHeight = LINE_HEIGHT * fontSize
  const top = box.cy - (rows.length * lineHeight) / 2 + lineHeight / 2
  const positions: LabelLayout['positions'] = new Array(labels.length)
  rows.forEach((row, rowIndex) => {
    const widths = row.map((index) => labels[index].length * CHAR_WIDTH * fontSize)
    const rowWidth = widths.reduce((sum, width) => sum + width, 0) + GAP * fontSize * (row.length - 1)
    let x = box.cx - rowWidth / 2
    row.forEach((index, column) => {
      positions[index] = { x: x + widths[column] / 2, y: top + rowIndex * lineHeight }
      x += widths[column] + GAP * fontSize
    })
  })

  return { fontSize, positions }
}
