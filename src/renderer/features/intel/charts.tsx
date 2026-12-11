// adapted from ICTTJ src/renderer/components/charts/EquityChart.tsx and WeekdayHourHeatmap.tsx @ 84a8339
/**
 * The analyses' charts (E8, D117): the wealth week by week with the marks of a new high / a change of direction and the
 * drop-from-the-peak pane (lightweight-charts), when one spends the most (weekday × hour, SVG).
 */
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ColorType,
  createChart,
  createSeriesMarkers,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type ChartOptions,
  type DeepPartial,
  type IChartApi,
  type Logical,
  type SeriesMarker,
  type Time
} from 'lightweight-charts'
import type { KillzoneCell, StructureMark, WealthPoint } from '@shared/calc/intel'
import { AMOUNT_MASK, amountsHidden, plnText } from '../../components/fields'
import { CompactContext, cx, usePanelFill } from '../../components/ui'
import { plDate } from '../../lib/format'
import { alpha, type ChartColors } from '../../lib/theme'
import { useChartColors, useTheme } from '../../store/theme'
import { addDays } from '@shared/calc/dates'

const zl = (g: number) => `${plnText(g)} zł`

/** The wealth chart's colours (W1, T744): set when it is made and again by `applyOptions` when the mode changes. */
export function wealthChartOptions(c: ChartColors): DeepPartial<ChartOptions> {
  return {
    layout: { background: { type: ColorType.Solid, color: c.background }, textColor: c.text, panes: { separatorColor: c.border, separatorHoverColor: c.borderHover } },
    grid: { vertLines: { color: c.grid }, horzLines: { color: c.grid } },
    rightPriceScale: { borderColor: c.border },
    timeScale: { borderColor: c.border },
    crosshair: { vertLine: { color: c.crosshair, labelBackgroundColor: c.crosshairLabel }, horzLine: { color: c.crosshair, labelBackgroundColor: c.crosshairLabel } }
  }
}

/** The name of a mark of the wealth's structure (D117): a change of direction, or a new high / low along the trend. */
export const markName = (m: Pick<StructureMark, 'kind' | 'direction'>): string => (m.kind === 'choch' ? 'Zmiana kierunku' : m.direction === 'up' ? 'Nowy szczyt' : 'Nowy dołek')

/** The marks of the structure in the mode's colours. */
function wealthMarkers(marks: readonly StructureMark[], c: ChartColors): SeriesMarker<Time>[] {
  return marks.map((m) => ({
    time: m.date as Time,
    position: m.direction === 'up' ? ('aboveBar' as const) : ('belowBar' as const),
    shape: m.direction === 'up' ? ('arrowUp' as const) : ('arrowDown' as const),
    color: m.kind === 'choch' ? c.choch : c.bos,
    // The arrow alone (its name is in the list under the chart; a label at the chart's edge is cut).
    text: ''
  }))
}

/** What of a drawn wealth chart takes colours: the chart, its series, the levels and the marks. */
export interface WealthHandles {
  chart: { applyOptions(o: DeepPartial<ChartOptions>): void }
  line: { applyOptions(o: { color: string }): void }
  second: { applyOptions(o: { color: string }): void } | null
  drawdown: { applyOptions(o: { color: string }): void }
  priceLines: ReadonlyArray<{ applyOptions(o: { color: string }): void }>
  markers: { setMarkers(m: SeriesMarker<Time>[]): void }
  marks: readonly StructureMark[]
}

/** A change of the mode (D114): the drawn chart takes the new colours – nothing drawn anew, the view (zoom, scroll) kept. */
export function restyleWealthChart(h: WealthHandles, c: ChartColors): void {
  h.chart.applyOptions(wealthChartOptions(c))
  h.line.applyOptions({ color: c.line })
  h.second?.applyOptions({ color: c.second })
  h.drawdown.applyOptions({ color: c.drawdown })
  for (const p of h.priceLines) p.applyOptions({ color: c.priceLine })
  h.markers.setMarkers(wealthMarkers(h.marks, c))
}

/** The wealth (the budget's money) at each week's end; the drop from the peak below; the marks where the structure broke. */
export function WealthChart({
  points,
  marks,
  net,
  height = 280,
  testId = 'intel-wealth-chart',
  legend
}: {
  /** The line the structure and the drawdown are of (the accounts' money, or the net worth – F24). */
  points: readonly WealthPoint[]
  marks: readonly StructureMark[]
  /** The other line, thin and dashed (F24: the net worth beside the accounts, or the accounts beside it). */
  net?: readonly WealthPoint[]
  height?: number
  testId?: string
  /** Names of the two lines for the legend under the chart (UX-42); none – no legend (the bridge's small chart). */
  legend?: { main: string; second: string }
}) {
  const ref = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  // The drawn chart's parts that take colours, and the mode's colours: a change of the mode restyles them (never draws anew).
  const handles = useRef<WealthHandles | null>(null)
  const colors = useChartColors()
  const colorsRef = useRef(colors)
  colorsRef.current = colors
  const fill = usePanelFill()
  const hidden = amountsHidden()
  // The phone: no hover – a finger on the chart (a long press, a drag along it) moves the crosshair and the readout under
  // the chart says its week; a vertical drag scrolls the screen, never the chart.
  const compact = useContext(CompactContext)
  // The finger's week with the line it was read on (review R2 of G5): new points – the chart drawn anew, no finger on it – say the latest.
  const [pointed, setPointed] = useState<Pointed | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    // The phone (X-9, T698): lightweight-charts centres a label on its week and clips it at the chart's edge („aj” for
    // „maj”) and lets no empty room before the first week – empty weeks before it (whitespace, no labels) and as many after
    // the last one (`rightOffset`) give both LEFT_ROOM px; counted from the chart's width now and again from the weeks' own.
    let lead = compact ? leadWeeks(points.length, el.clientWidth - PRICE_SCALE) : 0
    const first = points[0]?.date ?? ''
    const empty = (from: string, step: number) => Array.from({ length: lead }, (_, i) => ({ time: addDays(from, step * (i + 1)) as Time }))
    const lineData = () => [...(first ? empty(first, -7).reverse() : []), ...points.map((p) => ({ time: p.date as Time, value: p.value / 100 }))]
    const c = colorsRef.current
    const look = wealthChartOptions(c)
    const chart = createChart(el, {
      autoSize: true,
      ...(compact ? { handleScroll: { vertTouchDrag: false, mouseWheel: false }, handleScale: { mouseWheel: false, axisPressedMouseMove: false } } : {}),
      layout: { ...look.layout, fontFamily: "'Inter', system-ui, sans-serif", fontSize: 12, attributionLogo: false },
      grid: look.grid,
      rightPriceScale: { ...look.rightPriceScale, visible: !hidden },
      timeScale: { ...look.timeScale, ...(compact ? { rightOffset: lead, tickMarkFormatter: (t: Time) => (typeof t === 'string' && first && t < first ? '' : null) } : {}) },
      crosshair: { ...look.crosshair, mode: CrosshairMode.Magnet },
      localization: { locale: 'pl-PL', priceFormatter: (p: number) => (hidden ? '•••' : zl(Math.round(p * 100))) }
    })
    chartRef.current = chart
    const line = chart.addSeries(LineSeries, { color: c.line, lineWidth: 2, priceLineVisible: false, lastValueVisible: !hidden })
    line.setData(lineData())
    let second: WealthHandles['second'] = null
    if (net?.length) {
      const s = chart.addSeries(LineSeries, { color: c.second, lineWidth: 1, lineStyle: LineStyle.Dashed, priceLineVisible: false, lastValueVisible: false })
      s.setData(net.map((p) => ({ time: p.date as Time, value: p.value / 100 })))
      second = s
    }
    const markers = createSeriesMarkers(line, wealthMarkers(marks, c))
    const priceLines = marks.slice(-3).map((m) => line.createPriceLine({ price: m.level / 100, color: c.priceLine, lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false }))
    const dd = chart.addSeries(HistogramSeries, { color: c.drawdown, priceLineVisible: false, lastValueVisible: false }, 1)
    dd.setData(points.map((p) => ({ time: p.date as Time, value: p.drawdown / 100 })))
    handles.current = { chart, line, second, drawdown: dd, priceLines, markers, marks }
    chart.panes()[1]?.setHeight(Math.round((fill ? Math.max(el.clientHeight, height) : height) * 0.24))
    const time = chart.timeScale()
    time.fitContent()
    // The weeks' width known (and changed): the empty weeks again if another number is needed; what the first week has to
    // its left once drawn (read by the phone's test).
    let frame = 0
    const measure = (width?: number) => {
      const need = width ? leadWeeks(points.length, width) : lead
      if (need !== lead) {
        lead = need
        line.setData(lineData())
        time.applyOptions({ rightOffset: lead })
        time.fitContent()
      }
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => (el.dataset.leftRoom = String(Math.round(time.logicalToCoordinate(lead as Logical) ?? 0))))
    }
    if (compact) {
      measure()
      time.subscribeSizeChange(measure)
      const onMove = (p: { time?: Time }) => setPointed(typeof p.time === 'string' ? { of: points, time: p.time } : null)
      chart.subscribeCrosshairMove(onMove)
    }
    return () => {
      if (compact) {
        cancelAnimationFrame(frame)
        time.unsubscribeSizeChange(measure)
      }
      chart.remove()
      chartRef.current = null
      handles.current = null
    }
  }, [points, marks, net, height, fill, hidden, compact])
  // The mode changed (D114): the drawn chart restyled – its scroll and zoom stay.
  useEffect(() => {
    if (handles.current) restyleWealthChart(handles.current, colors)
  }, [colors])
  const shown = compact ? wealthShown(points, pointedAt(pointed, points)) : undefined
  const shownNet = compact && shown ? net?.find((p) => p.date === shown.date) : undefined
  return (
    <div className={cx(fill ? 'flex min-h-0 w-full flex-1 flex-col' : 'w-full')}>
      <div ref={ref} style={fill ? { minHeight: 200 } : { height }} className={cx(fill ? 'w-full flex-1' : 'w-full')} data-testid={testId} data-points={points.length} data-marks={marks.length} data-second={net?.length ?? 0} />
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
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pt-1 text-[12px] text-muted" data-testid="intel-wealth-legend">
          <LegendItem swatch={<line x1="0" y1="3" x2="22" y2="3" stroke={colors.line} strokeWidth="2" />} label={`${legend.main} (ciągła)`} />
          {!!net?.length && <LegendItem swatch={<line x1="0" y1="3" x2="22" y2="3" stroke={colors.second} strokeWidth="1" strokeDasharray="4 3" />} label={`${legend.second} (przerywana)`} />}
          <LegendItem swatch={<rect x="0" y="0" width="22" height="6" fill={colors.drawdown} />} label="spadek od szczytu (słupki pod wykresem)" />
          <span>
            <span style={{ color: colors.bos }}>▲▼</span> nowy szczyt (dołek)
          </span>
          <span>
            <span style={{ color: colors.choch }}>▲▼</span> zmiana kierunku
          </span>
        </div>
      )}
    </div>
  )
}

function LegendItem({ swatch, label }: { swatch: ReactNode; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <svg width="22" height="6" aria-hidden="true">
        {swatch}
      </svg>
      {label}
    </span>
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
 * The week the phone's readout says: the one under the finger; on the empty weeks before the first (its label's room – T698) the first
 * (review R1 of G5 – never the latest); none – the latest.
 */
export function wealthShown(points: readonly WealthPoint[], at: string | null): WealthPoint | undefined {
  const first = points[0]
  if (at != null && first && at < first.date) return first
  return points.find((p) => p.date === at) ?? points.at(-1)
}

/** The room of the wealth curve's first (and last) week on the phone: half of its widest axis label (a year at 11 px) and a margin. */
const LEFT_ROOM = 16
/** The price scale's width on the phone's chart („80 000,00 zł” at 11 px) – the weeks get the rest (a first guess). */
const PRICE_SCALE = 100

/** The empty weeks on each side that give the first week LEFT_ROOM px when the weeks are drawn `pane` px wide. */
export function leadWeeks(weeks: number, pane: number): number {
  if (!weeks || pane <= 2 * LEFT_ROOM) return 0
  return Math.ceil((LEFT_ROOM * weeks) / (pane - 2 * LEFT_ROOM))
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
