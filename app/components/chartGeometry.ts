/**
 * chartGeometry.ts — shared SVG layout constants for NorthIndianChart and
 * SouthIndianChart.
 *
 * Extracted verbatim from both components (mechanical, behaviour-preserving
 * move) so the two layouts have one source of truth instead of two
 * independent copies. No values changed.
 */

// ─── South Indian (4×4 grid) sizing — also reused as the North Indian
// canvas size below, since both charts render into a 480×480 viewBox. ────
export const CELL_SIZE = 120
export const GRID_SIZE = 4 * CELL_SIZE // 480

// ─── North Indian (diamond) canvas ──────────────────────────────────
/** SVG viewBox side length for the North Indian diamond chart. */
export const CANVAS = 480
const NORTH_M = CANVAS / 2 // 240

/**
 * Structure lines: outer square, 2 diagonals, inner diamond. No midlines.
 */
export const NORTH_LINES = [
  `M 0,0 L ${CANVAS},0 L ${CANVAS},${CANVAS} L 0,${CANVAS} Z`,   // outer square
  `M 0,0 L ${CANVAS},${CANVAS}`,                                 // diagonal TL→BR
  `M ${CANVAS},0 L 0,${CANVAS}`,                                 // diagonal TR→BL
  `M ${NORTH_M},0 L ${CANVAS},${NORTH_M} L ${NORTH_M},${CANVAS} L 0,${NORTH_M} Z`, // inner diamond
]

/**
 * Cell centroids (counter-clockwise from top), keyed by house 1–12. Corner
 * triangles nudged slightly toward center so text fits.
 */
export const NORTH_CELL: Record<number, [number, number]> = {
  1:  [NORTH_M, 118],          // top rhombus
  2:  [NORTH_M - 118, 58],     // top-left upper triangle
  3:  [60, NORTH_M - 118],     // left upper triangle
  4:  [118, NORTH_M],          // left rhombus
  5:  [60, NORTH_M + 118],     // left lower triangle
  6:  [NORTH_M - 118, CANVAS - 58], // bottom-left lower triangle
  7:  [NORTH_M, CANVAS - 118], // bottom rhombus
  8:  [NORTH_M + 118, CANVAS - 58], // bottom-right lower triangle
  9:  [CANVAS - 60, NORTH_M + 118], // right lower triangle
  10: [CANVAS - 118, NORTH_M], // right rhombus
  11: [CANVAS - 60, NORTH_M - 118], // right upper triangle
  12: [NORTH_M + 118, 58],     // top-right upper triangle
}

/**
 * Where each house's labels go: the largest rectangle that sits well inside the
 * house's diamond or triangle.
 */
export const NORTH_BOX: Record<number, { cx: number; cy: number; w: number; h: number }> = {
  1:  { cx: 240, cy: 124, w: 150, h: 90 },
  2:  { cx: 120, cy: 38,  w: 124, h: 58 },
  3:  { cx: 40,  cy: 120, w: 72,  h: 120 },
  4:  { cx: 120, cy: 240, w: 150, h: 90 },
  5:  { cx: 40,  cy: 360, w: 72,  h: 120 },
  6:  { cx: 120, cy: 442, w: 124, h: 58 },
  7:  { cx: 240, cy: 356, w: 150, h: 90 },
  8:  { cx: 360, cy: 442, w: 124, h: 58 },
  9:  { cx: 440, cy: 360, w: 72,  h: 120 },
  10: { cx: 360, cy: 240, w: 150, h: 90 },
  11: { cx: 440, cy: 120, w: 72,  h: 120 },
  12: { cx: 360, cy: 38,  w: 124, h: 58 },
}

/**
 * Sign-number label positions (small, faded, at the tip of each house nearest
 * the chart centre, clear of the labels), keyed by house 1–12.
 */
export const NORTH_SIGN_POS: Record<number, [number, number]> = {
  1:  [240, 220],
  2:  [120, 102],
  3:  [102, 120],
  4:  [220, 240],
  5:  [102, 360],
  6:  [120, 378],
  7:  [240, 260],
  8:  [360, 378],
  9:  [378, 360],
  10: [260, 240],
  11: [378, 120],
  12: [360, 102],
}

// ─── South Indian (4×4 grid) layout ─────────────────────────────────
// Fixed 4×4 grid. The 4 center cells are empty.
//
//  Pis(12) Ari(1)  Tau(2)  Gem(3)
//  Aqu(11) [    ]  [    ]  Can(4)
//  Cap(10) [    ]  [    ]  Leo(5)
//  Sag(9)  Sco(8)  Lib(7)  Vir(6)

/** Row/col plus the zodiac sign occupying that fixed cell. */
export const SOUTH_LAYOUT: { row: number; col: number; signNumber: number }[] = [
  { row: 0, col: 0, signNumber: 12 },
  { row: 0, col: 1, signNumber: 1  },
  { row: 0, col: 2, signNumber: 2  },
  { row: 0, col: 3, signNumber: 3  },
  { row: 1, col: 3, signNumber: 4  },
  { row: 2, col: 3, signNumber: 5  },
  { row: 3, col: 3, signNumber: 6  },
  { row: 3, col: 2, signNumber: 7  },
  { row: 3, col: 1, signNumber: 8  },
  { row: 3, col: 0, signNumber: 9  },
  { row: 2, col: 0, signNumber: 10 },
  { row: 1, col: 0, signNumber: 11 },
]
