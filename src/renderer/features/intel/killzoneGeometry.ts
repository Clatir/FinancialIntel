/**
 * The killzone map's arithmetic (W2 of the charts 6a, D118, T790): the cells' steps on the ramp (the quartiles of the costs, the
 * dearest the darkest step), the phone's parts of the day, the words about the dearest cell. Pure – the map draws it.
 */
import type { KillzoneCell } from '@shared/calc/intel'

export const DAY_SHORT = ['pon', 'wt', 'śr', 'czw', 'pt', 'sob', 'nd'] as const

/** The phone's parts of the day (hours `from` up to, not including, `to`); a leading part of the night is added when there are purchases in it. */
export const DAY_PARTS: ReadonlyArray<readonly [number, number]> = [
  [6, 9],
  [9, 12],
  [12, 15],
  [15, 18],
  [18, 21],
  [21, 24]
]

/** The parts to draw: the fixed ones, plus 00–06 before them (a column on the phone) when a purchase was made at night. */
export function dayParts(cells: Iterable<KillzoneCell>): ReadonlyArray<readonly [number, number]> {
  for (const c of cells) if (c.hour < 6) return [[0, 6], ...DAY_PARTS]
  return DAY_PARTS
}

/** A cell of the map: one hour (the computer) or a part of the day (the phone): weekday 1–7, hours `from` … `to` − 1. */
export interface HeatCell {
  weekday: number
  from: number
  to: number
  cost: number
  count: number
}

/** The hours' cells put together into the parts of the day (an empty part – no cell). Key: `weekday:from`. */
export function partCells(cells: ReadonlyMap<string, KillzoneCell>, parts: ReadonlyArray<readonly [number, number]>): Map<string, HeatCell> {
  const out = new Map<string, HeatCell>()
  for (const c of cells.values()) {
    const part = parts.find(([a, b]) => c.hour >= a && c.hour < b)
    if (!part) continue
    const key = `${c.weekday}:${part[0]}`
    const h = out.get(key) ?? { weekday: c.weekday, from: part[0], to: part[1], cost: 0, count: 0 }
    h.cost += c.cost
    h.count += c.count
    out.set(key, h)
  }
  return out
}

/**
 * The ramp's step 0–4 of each cost (the costs of the cells with purchases): the dearest cells – the darkest step 4, the rest by
 * the quartile of their place among the cells (the least – the lightest step 0).
 */
export function rampSteps(costs: readonly number[]): number[] {
  const max = Math.max(0, ...costs)
  const sorted = [...costs].sort((a, b) => a - b)
  return costs.map((v) => {
    if (v >= max) return 4
    const below = sorted.filter((x) => x < v).length
    return Math.min(3, Math.floor((below / sorted.length) * 4))
  })
}

/** „11–12” for the hour 11, „9–12” for a part 9 … 12 (the hours' range of a cell, as in „najwięcej: wt 11–12”). */
export const hoursText = (from: number, to: number): string => `${from}–${to}`

/** „wt 11–12”: the weekday and the hours of a cell. */
export const cellText = (weekday: number, from: number, to: number): string => `${DAY_SHORT[weekday - 1] ?? ''} ${hoursText(from, to)}`

/** A cell's pitch across (its width with the 2 px gap): the room shared by the columns – on the phone never under 46 (44 + gap). */
export function mapPitch(width: number, label: number, cols: number, phone: boolean): number {
  if (width <= label || cols <= 0) return 0
  return Math.max(phone ? 46 : 0, (width - label) / cols)
}
