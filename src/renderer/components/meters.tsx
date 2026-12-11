import { cx } from './ui'

/**
 * A thin bar of a value against its target or limit (a layer, an envelope, the load line): 6a's 4 px track in `line`, the accent fill. `over` = past the limit is
 * bad (red); without it a full bar is just full.
 */
export function Meter({
  value,
  max,
  over = false,
  mark,
  tick,
  className,
  ...rest
}: {
  value: number
  max: number | null
  /** Past the max is an overrun (an envelope, the load line): red. */
  over?: boolean
  /** A line at this fraction of the bar (the load line, the minimum shields). */
  mark?: number
  /** A second, quieter line (the envelope's Equilibrium – the part of the month gone, D73). */
  tick?: number
  className?: string
  'data-testid'?: string
}) {
  const frac = max && max > 0 ? Math.max(0, value) / max : value > 0 ? 1 : 0
  const bad = over && max != null && value > max
  return (
    <div className={cx('relative h-1 w-full rounded-[2px] bg-line', className)} data-testid={rest['data-testid']} data-frac={frac.toFixed(3)}>
      <div className={cx('h-full rounded-[2px] transition-[width] duration-150', bad ? 'bg-down' : 'bg-accent')} style={{ width: `${Math.min(100, frac * 100)}%` }} />
      {mark != null && mark > 0 && mark < 1 && <div className="absolute top-[-2px] h-2 w-px bg-fg-strong/70" style={{ left: `${mark * 100}%` }} />}
      {tick != null && tick > 0 && tick < 1 && <div className="absolute top-[-2px] h-2 w-px bg-muted" style={{ left: `${tick * 100}%` }} data-testid="meter-equilibrium" />}
    </div>
  )
}
