/**
 * The geometry of the wealth chart (W1 of the charts 6a, D118): where each week, the running peak, the second line, the new
 * highs and the deepest drop stand in a box of `width` × `height` px. Pure – the chart draws it, a test checks it.
 */
import type { StructureMark, WealthPoint } from '@shared/calc/intel'
import { linearScale, niceTicks } from '../../components/chart/scale'

export interface WealthBox {
  width: number
  height: number
  /** The room kept for the amounts' axis (right) and the months' words (bottom). */
  right: number
  bottom: number
  top: number
}

/** The sizes of the two faces: the computer's 12 px words, the phone's 11 px. */
export const WEALTH_BOX = {
  desktop: { right: 58, bottom: 24, top: 12, font: 12 },
  phone: { right: 54, bottom: 22, top: 12, font: 11 }
} as const

export interface WealthGeometry {
  /** The plot's right edge (the axis' words stand beyond it) and bottom (the months' words stand under it). */
  plotRight: number
  plotBottom: number
  x: (i: number) => number
  y: (v: number) => number
  /** The axis' ticks in grosze with their y. */
  ticks: Array<{ value: number; y: number }>
  /** The main line, the running peak (value − drawdown), the second line (null where it has no week). */
  line: Array<[number, number]>
  peak: Array<[number, number]>
  second: Array<[number, number] | null>
  /** The indexes of the weeks that broke a new high (the structure's marks: not a change of direction, going up). */
  highs: number[]
  /** The deepest drop from the peak: its week and the drop (< 0); none when the line never fell. */
  trough: { index: number; drawdown: number } | null
}

/** The index of each mark that is a new high of the trend, in the order of the weeks (a mark outside the weeks – skipped). */
export function newHighs(points: readonly WealthPoint[], marks: readonly StructureMark[]): number[] {
  const at = new Map(points.map((p, i) => [p.date, i]))
  return [...new Set(marks.filter((m) => m.kind !== 'choch' && m.direction === 'up').map((m) => at.get(m.date)))].filter((i): i is number => i != null).sort((a, b) => a - b)
}

/** The week of the deepest drop from the peak (the first of equals); none if no week is below its peak. */
export function deepestDrop(points: readonly WealthPoint[]): WealthGeometry['trough'] {
  let found: WealthGeometry['trough'] = null
  points.forEach((p, i) => {
    if (p.drawdown < (found?.drawdown ?? 0)) found = { index: i, drawdown: p.drawdown }
  })
  return found
}

export function wealthGeometry(points: readonly WealthPoint[], net: readonly WealthPoint[] | undefined, marks: readonly StructureMark[], box: WealthBox): WealthGeometry {
  const n = points.length
  const netAt = new Map((net ?? []).map((p) => [p.date, p.value]))
  const peaks = points.map((p) => p.value - p.drawdown)
  const every = [...points.map((p) => p.value), ...peaks, ...points.flatMap((p) => netAt.get(p.date) ?? [])]
  // The axis starts at zero (the whole sum is shown) unless the money went below it.
  const { lo, hi, ticks } = niceTicks(Math.min(0, ...every), Math.max(0, ...every), 4)
  const plotRight = box.width - box.right
  const plotBottom = box.height - box.bottom
  const x = (i: number) => (n > 1 ? (i * plotRight) / (n - 1) : 0)
  const y = linearScale(lo, hi, plotBottom, box.top)
  return {
    plotRight,
    plotBottom,
    x,
    y,
    ticks: ticks.map((value) => ({ value, y: y(value) })),
    line: points.map((p, i) => [x(i), y(p.value)]),
    peak: peaks.map((v, i) => [x(i), y(v)]),
    second: points.map((p, i) => {
      const v = netAt.get(p.date)
      return v == null ? null : [x(i), y(v)]
    }),
    highs: newHighs(points, marks),
    trough: deepestDrop(points)
  }
}

/** Where the deepest drop's words stand: right of its line, or – too near the chart's end for `textWidth` px – left of it. */
export function captionSide(x: number, textWidth: number, plotRight: number): 'start' | 'end' {
  return x + 8 + textWidth > plotRight + 4 ? 'end' : 'start'
}
