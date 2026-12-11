/**
 * The analyses' charts (E8, D117; the look of variant A, D118): the wealth week by week – an SVG with the drop from the peak as a
 * field between the line and the running peak, the new highs as points, the deepest drop said on the chart (and a small one
 * for the bridge) – and when one spends the most (weekday × hour, SVG). The words are 12 px (11 on the phone), never scaled.
 */
import { useContext, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import type { KillzoneCell, StructureMark, WealthPoint } from '@shared/calc/intel'
import { axisAmount, monthTicks } from '../../components/chart/axis'
import { ChartBubble, ChartDot, ChartGrid } from '../../components/chart/primitives'
import { bubbleSide, linePath, linearScale, nearestIndex } from '../../components/chart/scale'
import { useChartSize, useChartWidth } from '../../components/chart/useChartSize'
import { AMOUNT_MASK, amountsHidden, plnText } from '../../components/fields'
import { CompactContext, cx, usePanelFill } from '../../components/ui'
import { plDate } from '../../lib/format'
import type { ChartColors } from '../../lib/theme'
import { useChartColors } from '../../store/theme'
import { selectionKey } from './killzoneDrill'
import { cellText, dayParts, DAY_SHORT, partCells, rampSteps, type HeatCell } from './killzoneGeometry'
import { captionSide, WEALTH_BOX, wealthGeometry, type WealthGeometry } from './wealthGeometry'

const zl = (g: number) => `${plnText(g)} zł`

/** The wealth (the budget's money) at each week's end; the drop from the peak as a field; the new highs as points. */
export function WealthChart({
  points,
  marks,
  net,
  height = 280,
  testId = 'intel-wealth-chart',
  legend
}: {
  /** The line the drop from the peak and the highs are of (the accounts' money, or the net worth – F24). */
  points: readonly WealthPoint[]
  marks: readonly StructureMark[]
  /** The other line, thin and muted (F24: the net worth beside the accounts, or the accounts beside it). */
  net?: readonly WealthPoint[]
  height?: number
  testId?: string
  /** Names of the two lines for the legend under the chart (UX-42) and the bubble; none – no legend. */
  legend?: { main: string; second: string }
}) {
  const ref = useRef<HTMLDivElement>(null)
  const size = useChartSize(ref)
  const colors = useChartColors()
  const fill = usePanelFill()
  const hidden = amountsHidden()
  // The phone: no hover – a finger on the chart moves the line and the readout under the chart says its week; a vertical
  // drag scrolls the screen, never the chart (`touch-action: pan-y`).
  const compact = useContext(CompactContext)
  const face = compact ? WEALTH_BOX.phone : WEALTH_BOX.desktop
  // The finger's week with the line it was read on (review R2 of G5): new points – the chart drawn anew, no finger on it – say the latest.
  const [pointed, setPointed] = useState<Pointed | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const geo = useMemo<WealthGeometry | null>(
    () => (size.width > face.right && size.height > face.bottom + face.top && points.length > 1 ? wealthGeometry(points, net, marks, { width: size.width, height: size.height, ...face }) : null),
    [points, net, marks, size.width, size.height, face]
  )
  const months = useMemo(() => (geo ? monthTicks(points.map((p) => p.date), geo.x, { left: 0, right: geo.plotRight, charWidth: face.font * 0.62, gap: 12 }) : []), [geo, points, face.font])
  const shown = compact ? wealthShown(points, pointedAt(pointed, points)) : undefined
  const shownNet = compact && shown ? net?.find((p) => p.date === shown.date) : undefined
  const fingerAt = compact && pointedAt(pointed, points) != null && shown ? points.indexOf(shown) : -1
  const active = compact ? (fingerAt >= 0 ? fingerAt : null) : hover
  const activePoint = active != null ? points[active] : undefined
  const activeNet = activePoint ? net?.find((p) => p.date === activePoint.date) : undefined

  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (!geo) return
    const mouse = e.pointerType === 'mouse'
    if (compact ? mouse && e.buttons === 0 : !mouse) return
    const i = nearestIndex(e.clientX - e.currentTarget.getBoundingClientRect().left, 0, geo.plotRight, points.length)
    if (i < 0) return
    if (compact) setPointed({ of: points, time: points[i]!.date })
    else setHover(i)
  }
  const first = points[0]
  const last = points.at(-1)
  const label = first && last ? `Majątek tydzień po tygodniu, od ${plDate(first.date)} do ${plDate(last.date)}${hidden ? '' : `, na końcu ${zl(last.value)}`}` : 'Majątek tydzień po tygodniu'
  return (
    <div className={cx(fill ? 'flex min-h-0 w-full flex-1 flex-col' : 'w-full')}>
      <div
        ref={ref}
        style={fill ? { minHeight: 200 } : { height }}
        className={cx('relative w-full', fill && 'flex-1')}
        data-testid={testId}
        data-points={points.length}
        data-marks={marks.length}
        data-second={net?.length ?? 0}
      >
        {geo && (
          <svg
            width={size.width}
            height={size.height}
            className="absolute left-0 top-0 block"
            style={{ touchAction: 'pan-y', fontSize: face.font }}
            role="img"
            aria-label={label}
            onPointerDown={move}
            onPointerMove={move}
            onPointerLeave={() => setHover(null)}
          >
            <WealthDrawing geo={geo} colors={colors} points={points} face={face} hidden={hidden} compact={compact} months={months} height={size.height} />
            {activePoint && active != null && (
              <g pointerEvents="none" data-testid="intel-wealth-cursor" data-date={activePoint.date}>
                <line x1={geo.x(active)} x2={geo.x(active)} y1={face.top} y2={geo.plotBottom} stroke={colors.crosshair} strokeWidth={1} />
                {activeNet && geo.second[active] && <ChartDot x={geo.x(active)} y={geo.second[active]![1]} r={3} color={colors.context} ring={colors.background} />}
                <ChartDot x={geo.x(active)} y={geo.line[active]![1]} r={4} color={colors.series} ring={colors.background} />
              </g>
            )}
          </svg>
        )}
        {geo && !compact && activePoint && active != null && (
          <ChartBubble x={geo.x(active)} top={face.top + 4} side={bubbleSide(geo.x(active), geo.plotRight)} width={size.width} testId="intel-wealth-bubble">
            <span className="num text-muted">tydzień do {plDate(activePoint.date)}</span>
            <span className="num text-fg-strong">{hidden ? AMOUNT_MASK : zl(activePoint.value)}</span>
            {activeNet && legend && (
              <span className="num text-muted">
                {legend.second} {hidden ? AMOUNT_MASK : zl(activeNet.value)}
              </span>
            )}
          </ChartBubble>
        )}
      </div>
      {shown && (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 pt-1 text-[12px]" data-testid="intel-wealth-readout" data-date={shown.date}>
          <span className="num text-dim">tydzień do {plDate(shown.date)}</span>
          <span className="num text-fg-strong">{hidden ? AMOUNT_MASK : zl(shown.value)}</span>
          {shownNet && <span className="num text-muted">druga linia {hidden ? AMOUNT_MASK : zl(shownNet.value)}</span>}
          <span className="num text-down">spadek od szczytu {hidden ? AMOUNT_MASK : zl(shown.drawdown)}</span>
          <span className="text-dim">Dotknij wykresu i przesuń palcem, by wybrać tydzień.</span>
        </div>
      )}
      {legend && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 text-[12px] text-muted" data-testid="intel-wealth-legend">
          <LegendItem swatch={<line x1="0" y1="4" x2="16" y2="4" stroke={colors.series} strokeWidth="2" strokeLinecap="round" />} label={legend.main} />
          {!!net?.length && <LegendItem swatch={<line x1="0" y1="4" x2="16" y2="4" stroke={colors.context} strokeWidth="1.5" strokeLinecap="round" />} label={legend.second} />}
          {!compact && <LegendItem swatch={<circle cx="5" cy="4" r="3.5" fill={colors.series} />} label="nowy szczyt" />}
          <LegendItem swatch={<rect x="0" y="0" width="12" height="8" rx="2" fill={colors.drawdownField} />} label="spadek od szczytu" />
        </div>
      )}
    </div>
  )
}

/** The still picture of the wealth chart: the grid and the axis, the months, the drop's field, the lines, the highs, the caption. */
function WealthDrawing({
  geo,
  colors,
  points,
  face,
  hidden,
  compact,
  months,
  height
}: {
  geo: WealthGeometry
  colors: Readonly<ChartColors>
  points: readonly WealthPoint[]
  face: { font: number; top: number }
  hidden: boolean
  compact: boolean
  months: ReturnType<typeof monthTicks>
  height: number
}) {
  const n = points.length
  const second = geo.second.filter((p): p is [number, number] => p != null)
  const lastX = geo.x(n - 1)
  const trough = geo.trough
  const tx = trough ? geo.x(trough.index) : 0
  const caption = trough ? (hidden ? `${AMOUNT_MASK} od szczytu` : `${zl(trough.drawdown)} od szczytu`) : ''
  const side = trough ? captionSide(tx, caption.length * face.font * 0.6, geo.plotRight) : 'start'
  return (
    <>
      <ChartGrid ys={geo.ticks.map((t) => t.y)} x1={0} x2={geo.plotRight} color={colors.grid} />
      {geo.ticks.map((t) => (
        <text key={t.value} x={geo.plotRight + 10} y={t.y + 4} fontSize={face.font} fill={colors.text} className="num">
          {axisAmount(t.value, hidden)}
        </text>
      ))}
      {months.map((m) => (
        <text key={m.index} x={m.x} y={height - 6} fontSize={face.font} fill={colors.text} textAnchor="middle" className="num" data-testid="intel-wealth-month">
          {m.label}
        </text>
      ))}
      <path d={`${linePath(geo.peak)} L${linePath([...geo.line].reverse()).slice(1)} Z`} fill={colors.drawdownField} />
      <path d={linePath(geo.peak)} fill="none" stroke={colors.peakLine} strokeWidth={1} />
      <path d={`${linePath(geo.line)} L${lastX.toFixed(1)},${geo.plotBottom.toFixed(1)} L${geo.x(0).toFixed(1)},${geo.plotBottom.toFixed(1)} Z`} fill={colors.fill} />
      {second.length > 1 && <path d={linePath(second)} fill="none" stroke={colors.context} strokeWidth={1.5} strokeLinejoin="round" />}
      <path d={linePath(geo.line)} fill="none" stroke={colors.series} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {!compact && geo.highs.map((i) => <ChartDot key={i} x={geo.x(i)} y={geo.line[i]![1]} r={3.5} color={colors.series} ring={colors.background} />)}
      {!compact && trough && (
        <g data-testid="intel-wealth-drop">
          <line x1={tx} x2={tx} y1={geo.peak[trough.index]![1]} y2={geo.line[trough.index]![1]} stroke={colors.down} strokeWidth={1.5} />
          <text x={side === 'start' ? tx + 8 : tx - 8} y={geo.line[trough.index]![1] + 16} fontSize={face.font} fill={colors.fg} fontWeight={600} textAnchor={side} className="num">
            {caption}
          </text>
          <text x={side === 'start' ? tx + 8 : tx - 8} y={geo.line[trough.index]![1] + 31} fontSize={face.font} fill={colors.text} textAnchor={side} className="num">
            {plDate(points[trough.index]!.date)}
          </text>
        </g>
      )}
      <ChartDot x={lastX} y={geo.line[n - 1]![1]} r={4} color={colors.series} ring={colors.background} />
    </>
  )
}

function LegendItem({ swatch, label }: { swatch: ReactNode; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <svg width="16" height="8" aria-hidden="true">
        {swatch}
      </svg>
      {label}
    </span>
  )
}

/**
 * The bridge's small chart (D118, the mock's `mini_card`): only the line, its wash and the dot at its end – no axes, no drop
 * from the peak. The amount and the change are the page's, above it; the edge dates are under it.
 */
export function WealthMini({ points, height = 72, testId = 'bridge-wealth-chart' }: { points: readonly WealthPoint[]; height?: number; testId?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const size = useChartSize(ref)
  const colors = useChartColors()
  const fill = usePanelFill()
  const inset = 6
  const geo = useMemo(() => {
    if (size.width < 20 || size.height < 20 || points.length < 2) return null
    const values = points.map((p) => p.value)
    const lo = Math.min(...values)
    const hi = Math.max(...values)
    const pad = (hi - lo) * 0.12 || 1
    const y = linearScale(lo - pad, hi + pad, size.height - inset, inset)
    const x = linearScale(0, points.length - 1, 0, size.width - inset)
    return { line: points.map((p, i): [number, number] => [x(i), y(p.value)]) }
  }, [points, size.width, size.height])
  const first = points[0]
  const last = points.at(-1)
  return (
    <div className={cx(fill ? 'flex min-h-0 w-full flex-1 flex-col' : 'w-full')}>
      <div ref={ref} style={fill ? { minHeight: 72 } : { height }} className={cx('relative w-full', fill && 'flex-1')} data-testid={testId} data-points={points.length}>
        {geo && (
          <svg width={size.width} height={size.height} className="absolute left-0 top-0 block" role="img" aria-label={first && last ? `Majątek, od ${plDate(first.date)} do ${plDate(last.date)}` : 'Majątek'}>
            <path d={`${linePath(geo.line)} L${geo.line.at(-1)![0].toFixed(1)},${size.height} L0,${size.height} Z`} fill={colors.fill} />
            <path d={linePath(geo.line)} fill="none" stroke={colors.series} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            <ChartDot x={geo.line.at(-1)![0]} y={geo.line.at(-1)![1]} r={3.5} color={colors.series} ring={colors.background} />
          </svg>
        )}
      </div>
      {first && last && (
        <div className="flex justify-between pt-1.5 text-[12px] text-muted">
          <span className="num">{plDate(first.date)}</span>
          <span>dziś</span>
        </div>
      )}
    </div>
  )
}

/** The week under the finger on the phone's wealth chart, with the points of the line it was read on. */
export interface Pointed {
  of: readonly WealthPoint[]
  time: string
}

/** The finger's week – only on the line it was read on (review R2 of G5: other points – none, the readout says the latest week). */
export function pointedAt(pointed: Pointed | null, points: readonly WealthPoint[]): string | null {
  return pointed && pointed.of === points ? pointed.time : null
}

/**
 * The week the phone's readout says: the one under the finger; a date before the first week – the first (review R1 of G5 –
 * never the latest); none – the latest.
 */
export function wealthShown(points: readonly WealthPoint[], at: string | null): WealthPoint | undefined {
  const first = points[0]
  if (at != null && first && at < first.date) return first
  return points.find((p) => p.date === at) ?? points.at(-1)
}

/** The computer's map: the hour columns 12 px words, rows 22 px, a gap of 2 px, corners 4 px (the mock's `heat_card`). */
const MAP = { desktop: { label: 34, head: 20, row: 22, font: 12 }, phone: { label: 36, head: 22, row: 46, font: 11 } } as const

/**
 * When one spends the most – weekday × hour of the purchases with a time (W2 of the charts 6a, D118): the cells on a ramp of five
 * greens by the quartile of their cost (the dearest the darkest, an empty one the colour of a selected row), the dearest named
 * under the map. The computer: the hours across (06–22); the phone: the parts of the day down (06–09 … 21–24) × the 7 days
 * across, every cell 44 px high for a finger – a tap on a part chooses all its hours. Details on hover (a `title`).
 */
export function KillzoneMap({
  cells,
  selected,
  onCell
}: {
  cells: ReadonlyMap<string, KillzoneCell>
  /** The chosen cell's key (`weekday:hour`, a part of the day `weekday:first-last`), outlined. */
  selected?: string | null
  /** A cell with purchases opened (UX-74): its operations are listed beside the map – the hours `hour` … `lastHour`. */
  onCell?: (weekday: number, hour: number, lastHour: number) => void
}) {
  const compact = useContext(CompactContext)
  const colors = useChartColors()
  const hidden = amountsHidden()
  const ref = useRef<HTMLDivElement>(null)
  const width = useChartWidth(ref)
  const face = compact ? MAP.phone : MAP.desktop
  const list = useMemo(() => [...cells.values()], [cells])
  const model = useMemo(() => {
    // The columns / rows of the map: the hours (the night's too when there were purchases in it), or the parts of the day.
    const lo = list.length ? Math.min(6, ...list.map((c) => c.hour)) : 6
    const hi = list.length ? Math.max(22, ...list.map((c) => c.hour)) : 22
    const rows: ReadonlyArray<readonly [number, number]> = compact ? dayParts(list) : Array.from({ length: hi - lo + 1 }, (_, i) => [lo + i, lo + i + 1] as const)
    const heat = compact ? partCells(cells, rows) : new Map([...cells].map(([, c]) => [`${c.weekday}:${c.hour}`, { weekday: c.weekday, from: c.hour, to: c.hour + 1, cost: c.cost, count: c.count }]))
    const filled = [...heat.values()]
    const steps = rampSteps(filled.map((c) => c.cost))
    const step = new Map(filled.map((c, i) => [`${c.weekday}:${c.from}`, steps[i]!]))
    const top = filled.reduce<HeatCell | null>((a, c) => (!a || c.cost > a.cost ? c : a), null)
    return { rows, heat, step, top }
  }, [list, cells, compact])
  const { rows, heat, step, top } = model
  const hh = (h: number) => String(h).padStart(2, '0')
  // The grid: a cell's pitch (its width / height with the 2 px gap) and where it starts.
  const cols = compact ? 7 : rows.length
  const pitchX = width > face.label ? (width - face.label) / cols : 0
  const pitchY = face.row
  const H = face.head + (compact ? rows.length : 7) * pitchY
  const cellAt = (d: number, k: number) => (compact ? { x: face.label + d * pitchX, y: face.head + k * pitchY } : { x: face.label + k * pitchX, y: face.head + d * pitchY })
  const topText = top ? cellText(top.weekday, top.from, top.to) : ''
  const open = (weekday: number, from: number, to: number) => onCell?.(weekday, from, to - 1)
  return (
    <>
      <div ref={ref} className="w-full">
        {pitchX > 0 && (
          <svg width={width} height={H} role="img" aria-label={`Kiedy wydajesz najwięcej${top ? ` – najwięcej: ${topText}` : ''}`} data-testid="intel-killzones" data-layout={compact ? 'days-across' : 'hours-across'} style={{ fontSize: face.font }}>
            {compact
              ? DAY_SHORT.map((d, di) => (
                  <text key={d} x={cellAt(di, 0).x + (pitchX - 2) / 2} y={13} fontSize={face.font} fill={colors.text} textAnchor="middle">
                    {d}
                  </text>
                ))
              : rows.map(([h], i) =>
                  i % 2 === 0 ? (
                    <text key={h} x={cellAt(0, i).x + (pitchX - 2) / 2} y={11} fontSize={face.font} fill={colors.text} textAnchor="middle" className="num">
                      {hh(h)}
                    </text>
                  ) : null
                )}
            {compact
              ? rows.map(([a, b], k) => (
                  <text key={a} x={0} y={cellAt(0, k).y + (pitchY - 2) / 2 + 4} fontSize={face.font} fill={colors.text} className="num">
                    {hh(a)}–{hh(b)}
                  </text>
                ))
              : DAY_SHORT.map((d, di) => (
                  <text key={d} x={0} y={cellAt(di, 0).y + (pitchY - 2) / 2 + 4} fontSize={face.font} fill={colors.text}>
                    {d}
                  </text>
                ))}
            {DAY_SHORT.map((d, di) =>
              rows.map(([a, b], k) => {
                const c = heat.get(`${di + 1}:${a}`)
                const { x, y } = cellAt(di, k)
                const key = selectionKey(di + 1, a, b - 1)
                const fillColor = c ? colors.ramp[step.get(`${di + 1}:${a}`) ?? 0]! : colors.empty
                return (
                  <g key={`${di}:${a}`}>
                    <rect
                      x={x}
                      y={y}
                      width={pitchX - 2}
                      height={pitchY - 2}
                      rx={compact ? 6 : 4}
                      fill={fillColor}
                      data-testid={c ? 'killzone-cell' : undefined}
                      data-weekday={c ? di + 1 : undefined}
                      data-hour={c ? a : undefined}
                      data-hours={c && compact ? `${a}-${b - 1}` : undefined}
                      className={c && onCell ? 'cursor-pointer' : undefined}
                      role={c && onCell ? 'button' : undefined}
                      tabIndex={c && onCell ? 0 : undefined}
                      aria-label={c ? `${d} ${hh(a)}:00–${hh(b)}:00 · ${c.count} zak. · ${hidden ? AMOUNT_MASK : zl(c.cost)}` : undefined}
                      onClick={c && onCell ? () => open(di + 1, a, b) : undefined}
                      onKeyDown={
                        c && onCell
                          ? (e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                open(di + 1, a, b)
                              }
                            }
                          : undefined
                      }
                    >
                      <title>{c ? `${d} ${hh(a)}:00–${hh(b)}:00 · ${c.count} zak. · ${hidden ? AMOUNT_MASK : zl(c.cost)}` : `${d} ${hh(a)}:00–${hh(b)}:00 · bez zakupów`}</title>
                    </rect>
                    {selected === key && <rect x={x + 1} y={y + 1} width={pitchX - 4} height={pitchY - 4} rx={compact ? 5 : 3} fill="none" stroke={colors.fg} strokeWidth={2} pointerEvents="none" data-testid="killzone-selected" />}
                  </g>
                )
              })
            )}
          </svg>
        )}
      </div>
      {/* The scale (UX-42): the ramp from less to more, the dearest cell named. */}
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted" data-testid="intel-killzones-legend">
        <span>mniej</span>
        <svg width="88" height="10" aria-hidden="true">
          {colors.ramp.map((c, i) => (
            <rect key={c} x={i * 18} y={0} width={16} height={10} rx={3} fill={c} />
          ))}
        </svg>
        <span>więcej</span>
        {top && (
          <span className="ml-auto text-fg" data-testid="intel-killzones-top">
            najwięcej: {topText}
          </span>
        )}
      </div>
    </>
  )
}
