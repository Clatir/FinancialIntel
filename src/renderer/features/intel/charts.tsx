// adapted from ICTTJ src/renderer/components/charts/EquityChart.tsx and WeekdayHourHeatmap.tsx @ 84a8339
/**
 * The intelligence's charts (E8): the wealth week by week with BOS / CHoCH marks and the drawdown pane
 * (lightweight-charts), the killzones of spending (weekday × hour, SVG).
 */
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { ColorType, createChart, createSeriesMarkers, CrosshairMode, HistogramSeries, LineSeries, LineStyle, type IChartApi, type Logical, type Time } from 'lightweight-charts'
import type { KillzoneCell, StructureMark, WealthPoint } from '@shared/calc/intel'
import { AMOUNT_MASK, amountsHidden, plnText } from '../../components/fields'
import { CompactContext, cx, usePanelFill } from '../../components/ui'
import { plDate } from '../../lib/format'
import { addDays } from '@shared/calc/dates'

const zl = (g: number) => `${plnText(g)} zł`

/** The wealth (the budget's money) at each week's end; the drawdown below; BOS / CHoCH where the structure broke. */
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
    const chart = createChart(el, {
      autoSize: true,
      ...(compact ? { handleScroll: { vertTouchDrag: false, mouseWheel: false }, handleScale: { mouseWheel: false, axisPressedMouseMove: false } } : {}),
      layout: {
        background: { type: ColorType.Solid, color: '#111418' },
        textColor: '#7a838e',
        fontFamily: "'JetBrains Mono', ui-monospace, monospace",
        fontSize: 11,
        attributionLogo: false,
        panes: { separatorColor: '#1e232a', separatorHoverColor: '#2b323b' }
      },
      grid: { vertLines: { color: '#171b20' }, horzLines: { color: '#171b20' } },
      rightPriceScale: { borderColor: '#1e232a', visible: !hidden },
      timeScale: { borderColor: '#1e232a', ...(compact ? { rightOffset: lead, tickMarkFormatter: (t: Time) => (typeof t === 'string' && first && t < first ? '' : null) } : {}) },
      crosshair: { mode: CrosshairMode.Magnet, vertLine: { color: '#4f5862', labelBackgroundColor: '#2b323b' }, horzLine: { color: '#4f5862', labelBackgroundColor: '#2b323b' } },
      localization: { locale: 'pl-PL', priceFormatter: (p: number) => (hidden ? '•••' : zl(Math.round(p * 100))) }
    })
    chartRef.current = chart
    const line = chart.addSeries(LineSeries, { color: '#e8edf2', lineWidth: 2, priceLineVisible: false, lastValueVisible: !hidden })
    line.setData(lineData())
    if (net?.length) {
      const second = chart.addSeries(LineSeries, { color: '#7a838e', lineWidth: 1, lineStyle: LineStyle.Dashed, priceLineVisible: false, lastValueVisible: false })
      second.setData(net.map((p) => ({ time: p.date as Time, value: p.value / 100 })))
    }
    createSeriesMarkers(
      line,
      marks.map((m) => ({
        time: m.date as Time,
        position: m.direction === 'up' ? ('aboveBar' as const) : ('belowBar' as const),
        shape: m.direction === 'up' ? ('arrowUp' as const) : ('arrowDown' as const),
        color: m.kind === 'choch' ? '#e8a33d' : '#7a838e',
        text: m.kind === 'choch' ? 'CHoCH' : 'BOS'
      }))
    )
    for (const m of marks.slice(-3)) line.createPriceLine({ price: m.level / 100, color: '#2b323b', lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false })
    const dd = chart.addSeries(HistogramSeries, { color: 'rgba(246,70,93,0.55)', priceLineVisible: false, lastValueVisible: false }, 1)
    dd.setData(points.map((p) => ({ time: p.date as Time, value: p.drawdown / 100 })))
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
    }
  }, [points, marks, net, height, fill, hidden, compact])
  const shown = compact ? wealthShown(points, pointedAt(pointed, points)) : undefined
  const shownNet = compact && shown ? net?.find((p) => p.date === shown.date) : undefined
  return (
    <div className={cx(fill ? 'flex min-h-0 w-full flex-1 flex-col' : 'w-full')}>
      <div ref={ref} style={fill ? { minHeight: 200 } : { height }} className={cx(fill ? 'w-full flex-1' : 'w-full')} data-testid={testId} data-points={points.length} data-marks={marks.length} data-second={net?.length ?? 0} />
      {shown && (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 pt-1 text-[11.5px]" data-testid="intel-wealth-readout" data-date={shown.date}>
          <span className="num text-dim">tydzień do {plDate(shown.date)}</span>
          <span className="num text-fg-strong">{hidden ? AMOUNT_MASK : zl(shown.value)}</span>
          {shownNet && <span className="num text-muted">druga linia {hidden ? AMOUNT_MASK : zl(shownNet.value)}</span>}
          <span className="num text-down">drawdown {hidden ? AMOUNT_MASK : zl(shown.drawdown)}</span>
          <span className="text-dim">Dotknij wykresu i przesuń palcem, by wybrać tydzień.</span>
        </div>
      )}
      {legend && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pt-1 text-[11px] text-muted" data-testid="intel-wealth-legend">
          <LegendItem swatch={<line x1="0" y1="3" x2="22" y2="3" stroke="#e8edf2" strokeWidth="2" />} label={`${legend.main} (ciągła)`} />
          {!!net?.length && <LegendItem swatch={<line x1="0" y1="3" x2="22" y2="3" stroke="#7a838e" strokeWidth="1" strokeDasharray="4 3" />} label={`${legend.second} (przerywana)`} />}
          <LegendItem swatch={<rect x="0" y="0" width="22" height="6" fill="rgba(246,70,93,0.55)" />} label="drawdown od szczytu (słupki pod wykresem)" />
          <span>
            <span className="text-accent">▲▼</span> BOS / CHoCH – przebicie struktury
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
const LEFT = 30
const TOP = 16
/** The phone's map (X-9, T698): the days across, the hours down – every cell 44 pt for a finger, its words 11 px. */
const PHONE = { left: 26, top: 18, cell: 46, font: 11 }

/** Weekday × hour of the purchases with a time: the costs in the accent's intensity, details on hover. */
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
  const W = compact ? g.left + 7 * g.w : g.left + hours.length * g.w
  const H = compact ? g.top + hours.length * g.h : g.top + 7 * g.h
  const hh = (h: number) => String(h).padStart(2, '0')
  return (
    <>
      <div className="overflow-x-auto">
        <svg width={W} height={H} role="img" aria-label="Killzones wydatków" data-testid="intel-killzones" data-layout={compact ? 'days-across' : 'hours-across'}>
          {hours.map((h, i) =>
            compact ? (
              <text key={h} x={0} y={g.top + i * g.h + g.h / 2 + 4} fontSize={g.font} fill="#7a838e" fontFamily="JetBrains Mono, monospace">
                {hh(h)}
              </text>
            ) : (
              <text key={h} x={g.left + i * g.w + g.w / 2} y={10} fontSize="9" fill="#7a838e" textAnchor="middle" fontFamily="JetBrains Mono, monospace">
                {hh(h)}
              </text>
            )
          )}
          {DAYS.map((d, di) => (
            <g key={d}>
              {compact ? (
                <text x={g.left + di * g.w + (g.w - 2) / 2} y={12} fontSize={g.font} fill="#7a838e" textAnchor="middle" fontFamily="Inter, sans-serif">
                  {d}
                </text>
              ) : (
                <text x={0} y={TOP + di * g.h + g.h / 2 + 3} fontSize="9.5" fill="#7a838e" fontFamily="Inter, sans-serif">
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
                    fill={c ? `rgba(232,163,61,${k.toFixed(2)})` : '#12161b'}
                    stroke={selected === `${di + 1}:${h}` ? '#e8a33d' : c && top && c === top ? '#e8edf2' : c ? 'none' : '#1e232a'}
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
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted" data-testid="intel-killzones-legend">
        <span>mniej</span>
        <svg width="60" height="8" aria-hidden="true">
          {[0.2, 0.4, 0.6, 0.8, 1].map((k, i) => (
            <rect key={k} x={i * 12} y={0} width={11} height={8} fill={`rgba(232,163,61,${k})`} />
          ))}
        </svg>
        <span>więcej – do {hidden ? '•••' : zl(list.length ? max : 0)} w komórce; biały obrys – najdroższa</span>
      </div>
    </>
  )
}
