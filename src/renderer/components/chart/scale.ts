/**
 * The chart primitives' arithmetic (W1 of the charts 6a, D118): linear scales, „nice” steps of an axis, a line's path, the
 * point under a pointer. Pure – the SVG components and the tests share it.
 */

/** A step of an axis: 1, 2, 2,5 or 5 × 10ⁿ, about `count` of them over the span. */
export function niceStep(span: number, count: number): number {
  const raw = Math.max(1, span / count)
  const pow = 10 ** Math.floor(Math.log10(raw))
  return ([1, 2, 2.5, 5, 10].find((k) => k * pow >= raw) ?? 10) * pow
}

/** The axis' ends rounded out to the step and its ticks, the ends included: `lo` ≤ the data's lowest, `hi` ≥ its highest. */
export function niceTicks(min: number, max: number, count = 4): { lo: number; hi: number; ticks: number[] } {
  const step = niceStep(max - min, count)
  const lo = Math.floor(min / step) * step
  const hi = Math.max(lo + step, Math.ceil(max / step) * step)
  const ticks: number[] = []
  for (let v = lo; v <= hi + step / 1000; v += step) ticks.push(Math.round(v))
  return { lo, hi, ticks }
}

/** A linear map of `[d0, d1]` onto `[r0, r1]` (a flat domain – the middle of the range). */
export function linearScale(d0: number, d1: number, r0: number, r1: number): (v: number) => number {
  const span = d1 - d0
  return (v) => (span === 0 ? (r0 + r1) / 2 : r0 + ((v - d0) / span) * (r1 - r0))
}

/** `M x,y L x,y …` of the points (one decimal – the markup stays short). */
export function linePath(points: ReadonlyArray<readonly [number, number]>): string {
  return points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
}

/** The index of the point nearest to `px` when `n` points are spread evenly over `[x0, x1]` (none – −1). */
export function nearestIndex(px: number, x0: number, x1: number, n: number): number {
  if (n <= 0) return -1
  if (n === 1 || x1 <= x0) return 0
  const i = Math.round(((px - x0) / (x1 - x0)) * (n - 1))
  return Math.min(n - 1, Math.max(0, i))
}

/** Which side of the pointer's line a bubble stands on, so that it stays inside the chart: left half – to the right of it. */
export function bubbleSide(x: number, width: number): 'left' | 'right' {
  return x > width / 2 ? 'left' : 'right'
}
