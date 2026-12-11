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
import { useChartSize } from '../../components/chart/useChartSize'
import { AMOUNT_MASK, amountsHidden, plnText } from '../../components/fields'
import { CompactContext, cx, usePanelFill } from '../../components/ui'
import { plDate } from '../../lib/format'
import { alpha, type ChartColors } from '../../lib/theme'
import { useChartColors, useTheme } from '../../store/theme'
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

const DAYS = ['pon', 'wt', 'śr', 'czw', 'pt', 'sob', 'nd']
const LEFT = 34
const TOP = 18
/**
 * The phone's map (X-9, T698): the days across, the hours down – every cell 44 pt for a finger, its words 11 px; 338 px
 * wide (no gap after the last day) – inside its card (6a, T766: 16 px from the screen's edges, 8 px inside) on 390 pt.
 */
const PHONE = { left: 18, top: 18, cell: 46, font: 11 }

/** Weekday × hour of the purchases with a time (when one spends the most): the costs in the accent's intensity, details on hover. */
export function KillzoneMap({
  cells,
  selected,
  onCell
}: {
  cells: ReadonlyMap<string, KillzoneCell>
  /** The chosen cell's key (`weekday:hour`), outlined. */
  selected?: string | null
  /** A cell with purchases opened (UX-74): its operations are listed beside the map. */
  onCell?: (weekday: number, hour: number) => void
}) {
  // The phone: the whole map in the screen's width – turned (the days across, the hours down) so that every cell is a
  // finger's 44 pt (X-9, T698); a computer: the hours across.
  const compact = useContext(CompactContext)
  const colors = useChartColors()
  const theme = useTheme()
  const list = [...cells.values()]
  const lo = list.length ? Math.min(6, ...list.map((c) => c.hour)) : 6
  const hi = list.length ? Math.max(22, ...list.map((c) => c.hour)) : 22
  const hours = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)
  const max = Math.max(1, ...list.map((c) => c.cost))
  const top = list.sort((a, b) => b.cost - a.cost)[0]
  const hidden = amountsHidden()
  // The grid: the hours' axis and the days' axis, where each one's cell starts.
  const g = compact
    ? { left: PHONE.left, top: PHONE.top, w: PHONE.cell, h: PHONE.cell, font: PHONE.font, at: (di: number, i: number) => ({ x: PHONE.left + di * PHONE.cell, y: PHONE.top + i * PHONE.cell }) }
    : { left: LEFT, top: TOP, w: 26, h: 20, font: 9, at: (di: number, i: number) => ({ x: LEFT + i * 26, y: TOP + di * 20 }) }
  const W = compact ? g.left + 7 * g.w - 2 : g.left + hours.length * g.w
  const H = compact ? g.top + hours.length * g.h : g.top + 7 * g.h
  const hh = (h: number) => String(h).padStart(2, '0')
  return (
    <>
      <div className="overflow-x-auto">
        <svg width={W} height={H} role="img" aria-label="Kiedy wydajesz najwięcej" data-testid="intel-killzones" data-layout={compact ? 'days-across' : 'hours-across'}>
          {hours.map((h, i) =>
            compact ? (
              <text key={h} x={0} y={g.top + i * g.h + g.h / 2 + 4} fontSize={g.font} fill={colors.text} className="num">
                {hh(h)}
              </text>
            ) : (
              <text key={h} x={g.left + i * g.w + g.w / 2} y={11} fontSize="12" fill={colors.text} textAnchor="middle" className="num">
                {hh(h)}
              </text>
            )
          )}
          {DAYS.map((d, di) => (
            <g key={d}>
              {compact ? (
                <text x={g.left + di * g.w + (g.w - 2) / 2} y={12} fontSize={g.font} fill={colors.text} textAnchor="middle">
                  {d}
                </text>
              ) : (
                <text x={0} y={TOP + di * g.h + g.h / 2 + 4} fontSize="12" fill={colors.text}>
                  {d}
                </text>
              )}
              {hours.map((h, i) => {
                const c = cells.get(`${di + 1}:${h}`)
                const k = c ? 0.2 + 0.8 * (c.cost / max) : 0
                const { x, y } = g.at(di, i)
                return (
                  <rect
                    key={h}
                    x={x}
                    y={y}
                    width={g.w - 2}
                    height={g.h - 2}
                    fill={c ? alpha(colors.heat, Number(k.toFixed(2))) : colors.empty}
                    stroke={selected === `${di + 1}:${h}` ? colors.accent : c && top && c === top ? colors.top : c ? 'none' : colors.emptyEdge}
                    strokeWidth={selected === `${di + 1}:${h}` ? 2 : 1}
                    data-testid={c ? 'killzone-cell' : undefined}
                    data-weekday={c ? di + 1 : undefined}
                    data-hour={c ? h : undefined}
                    className={c && onCell ? 'cursor-pointer' : undefined}
                    role={c && onCell ? 'button' : undefined}
                    tabIndex={c && onCell ? 0 : undefined}
                    onClick={c && onCell ? () => onCell(di + 1, h) : undefined}
                    onKeyDown={
                      c && onCell
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              onCell(di + 1, h)
                            }
                          }
                        : undefined
                    }
                  >
                    <title>{c ? `${d} ${hh(h)}:00–${hh(h + 1)}:00 · ${c.count} zak. · ${hidden ? '•••' : zl(c.cost)}` : `${d} ${hh(h)}:00 · bez zakupów`}</title>
                  </rect>
                )
              })}
            </g>
          ))}
        </svg>
      </div>
      {/* The scale (UX-42): the intensity is the cost of the cell, the outline marks the dearest. */}
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted" data-testid="intel-killzones-legend">
        <span>mniej</span>
        <svg width="60" height="8" aria-hidden="true">
          {[0.2, 0.4, 0.6, 0.8, 1].map((k, i) => (
            <rect key={k} x={i * 12} y={0} width={11} height={8} fill={alpha(colors.heat, k)} />
          ))}
        </svg>
        {/* The dearest's outline is the text's colour: white in the dark mode, dark in the light one. */}
        <span>
          więcej – do {hidden ? '•••' : zl(list.length ? max : 0)} w komórce; {theme === 'dark' ? 'biały' : 'ciemny'} obrys – najdroższa
        </span>
      </div>
    </>
  )
}
