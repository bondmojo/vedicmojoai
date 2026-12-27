/**
 * NorthIndianChart — North Indian (Kundali) diamond chart using SVG.
 *
 * Correct geometry:
 * - Outer square
 * - Two main diagonals (TL→BR and TR→BL)
 * - Inner diamond connecting the 4 side-midpoints (TM, MR, BM, ML)
 * NO horizontal/vertical center lines.
 *
 * Houses are FIXED positions and proceed COUNTER-CLOCKWISE from the top:
 *   H1 = top rhombus, H2 = top-left(upper), H3 = left(upper),
 *   H4 = left rhombus, H5 = left(lower), H6 = bottom-left(lower),
 *   H7 = bottom rhombus, H8 = bottom-right(lower), H9 = right(lower),
 *   H10 = right rhombus, H11 = right(upper), H12 = top-right(upper)
 *
 * The SIGN occupying each house = (lagnaSign + house - 1). Planets are
 * placed by their house number.
 */
'use client'

import { PLANET_ABBR, PLANET_TEXT_CLASS, MARKER_FILL, ChartData, dignitySuffix } from './chartTypes'
import { CANVAS, NORTH_LINES, NORTH_BOX, NORTH_SIGN_POS } from './chartGeometry'
import { layoutLabels } from './chartLabels'

const S = CANVAS
const M = S / 2 // 240

// Structure lines: outer square, 2 diagonals, inner diamond. No midlines.
const LINES = NORTH_LINES

// ─── Cell content ──────────────────────────────────────────────────

interface Item { label: string; className: string }

function getCellItems(house: number, chart: ChartData): Item[] {
  const items: Item[] = []

  for (const p of chart.planets) {
    if (p.house === house) {
      const abbr = PLANET_ABBR[p.planet] ?? p.planet.substring(0, 2)
      const label = (p.retrograde ? `(${abbr})` : abbr) + dignitySuffix(p.dignity, p.vargottama)
      items.push({ label, className: PLANET_TEXT_CLASS })
    }
  }
  if (chart.arudhaPadas) {
    for (const ap of chart.arudhaPadas) {
      if (ap.house_in_chart === house) items.push({ label: ap.abbr, className: MARKER_FILL.arudha })
    }
  }
  if (chart.specialLagnas) {
    for (const sl of chart.specialLagnas) {
      if (sl.house === house) items.push({ label: sl.abbr, className: MARKER_FILL.specialLagna })
    }
  }
  if (chart.upagrahas) {
    for (const ug of chart.upagrahas) {
      if (ug.house === house) items.push({ label: `(${ug.abbr})`, className: MARKER_FILL.upagraha })
    }
  }
  return items
}

function CellText({ house, chart }: { house: number; chart: ChartData }) {
  const items = getCellItems(house, chart)
  if (items.length === 0) return null

  const { fontSize, positions } = layoutLabels(items.map((item) => item.label), NORTH_BOX[house])

  return (
    <>
      {items.map((item, i) => (
        <text key={`${house}-${i}`}
          x={positions[i].x} y={positions[i].y}
          textAnchor="middle" dominantBaseline="central"
          fontSize={fontSize} fontWeight="500" className={item.className}>
          {item.label}
        </text>
      ))}
    </>
  )
}

// ─── Main component ───────────────────────────────────────────────

export default function NorthIndianChart({
  chart,
  size = 360,
}: {
  chart: ChartData
  size?: number
}) {
  const houses = Array.from({ length: 12 }, (_, i) => i + 1)

  // Sign number occupying a house
  const houseSign = (h: number) => ((chart.lagnaSignNumber - 1 + h - 1) % 12) + 1

  return (
    <div className="rounded-xl border border-border bg-card p-1 sm:p-3 shadow-sm">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold text-ink">{chart.shortName} — {chart.name}</h3>
        <span className="text-xs text-gray-500">Lagna: {chart.lagna}</span>
      </div>

      <svg viewBox={`0 0 ${S} ${S}`} width={size} height={size}
        className="block mx-auto" style={{ maxWidth: '100%', height: 'auto', aspectRatio: '1 / 1' }}
        preserveAspectRatio="xMidYMid meet">

        <rect width={S} height={S} className="fill-white dark:fill-[#111827]" rx={4} />

        {LINES.map((d, i) => (
          <path key={i} d={d} className="stroke-neutral-200 dark:stroke-[#374151]" strokeWidth={1.5} fill="none" />
        ))}

        {/* Sign numbers (small, faded, at inner tip of each house) */}
        {houses.map((h) => {
          const [sx, sy] = NORTH_SIGN_POS[h]
          const sn = houseSign(h)
          return (
            <text key={`sign-${h}`} x={sx} y={sy}
              textAnchor="middle" dominantBaseline="central"
              fontSize="14" className="fill-gray-500">
              {sn}
            </text>
          )
        })}

        {/* Lagna marker on H1 */}
        <g>
          <rect x={M - 20} y={28} width={40} height={18} rx={3} fill="#4f46e5" />
          <text x={M} y={37} textAnchor="middle" dominantBaseline="central"
            fontSize="13" fontWeight="bold" fill="white">Asc</text>
        </g>

        {/* Planet / arudha / special-lagna content */}
        {houses.map((h) => <CellText key={h} house={h} chart={chart} />)}
      </svg>

      {/* Sign legend line */}
      <div className="mt-1 text-center text-[10px] text-gray-600">
        Sign numbers shown faded · Lagna in H1
      </div>
    </div>
  )
}
