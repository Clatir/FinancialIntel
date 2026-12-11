/** The SVG parts the charts share (W1 of the charts 6a, D119): a point with a ring, the grid, the bubble under the pointer. */
import type { ReactNode } from 'react'
import { cx } from '../ui'

/** A point: `r` of the colour with a 2 px ring in the panel's colour. */
export function ChartDot({ x, y, r = 4, color, ring }: { x: number; y: number; r?: number; color: string; ring: string }) {
  return (
    <>
      <circle cx={x} cy={y} r={r + 2} fill={ring} />
      <circle cx={x} cy={y} r={r} fill={color} />
    </>
  )
}

/** The horizontal grid: a 1 px solid line at each `y` between `x1` and `x2`. */
export function ChartGrid({ ys, x1, x2, color }: { ys: readonly number[]; x1: number; x2: number; color: string }) {
  return (
    <>
      {ys.map((y) => (
        <line key={y} x1={x1} x2={x2} y1={y} y2={y} stroke={color} strokeWidth={1} />
      ))}
    </>
  )
}

/**
 * The bubble of a hover: HTML over the chart (its words in the page's font), beside the pointer's line – to its right in the
 * chart's left half, to its left in the right one (`side` from `bubbleSide`).
 */
export function ChartBubble({ x, top, side, width, children, testId }: { x: number; top: number; side: 'left' | 'right'; width: number; children: ReactNode; testId?: string }) {
  const style = side === 'right' ? { left: x + 10, top } : { right: width - x + 10, top }
  return (
    <div className={cx('pointer-events-none absolute z-10 flex flex-col gap-0.5 whitespace-nowrap rounded-md border border-line bg-panel px-2 py-1 text-[12px]')} style={style} data-testid={testId}>
      {children}
    </div>
  )
}
