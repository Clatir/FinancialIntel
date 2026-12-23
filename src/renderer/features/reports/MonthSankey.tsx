/**
 * „Skąd i dokąd” of the debriefing (1.17.0, AP-46, T491): the month's flows (`calc/sankey.ts`) as a Sankey of own SVG
 * (`shared/sankeyLayout.ts`) – two views, „Przychód i koszty” and „Pensja i energia”. The look 6a (W2 of the charts, D119): the
 * money coming in in the series' colour, the costs' bars and bands (α 0,16) in the context's, what was left in the series'
 * colour with a stronger band (α 0,28); the names 12 px in the text's colour, the amounts muted (red on the minus); the
 * tooltip with the amount and its percent of the chart. The hidden amounts (Ctrl+$) hide the amounts – the bands and the
 * bars stay as they are (the layout reads the real ones).
 */
import { useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import type { Flows } from '@shared/calc/sankey'
import { fitLabel, headingRoomOf, layoutOf, linkRole, nodeRole, sankeyPaperSvg, screenLabel, type FlowRole, type LaidNode } from '@shared/sankeyLayout'
import { percentText } from '@shared/format'
import { monthLabel } from '../../lib/format'
import { AMOUNT_MASK, amountsHidden, plnText } from '../../components/fields'
import { Segmented } from '../../components/ui'
import { PAPER_SANKEY } from '../../lib/theme'
import { useChartColors } from '../../store/theme'

export type SankeyView = 'money' | 'energy'

const VIEWS: Array<{ value: SankeyView; label: string }> = [
  { value: 'money', label: 'Przychód i koszty' },
  { value: 'energy', label: 'Pensja i budżet miesiąca' }
]

/** The narrowest the chart is drawn (a narrower window scrolls it sideways – the phone). */
const MIN_WIDTH = 640

/** The labels' size (px) – the layout's rooms are counted by it. */
const LABEL_PX = 12

/** The amount of a node: in or out of it (a node is balanced). */
const nodeAmount = (n: LaidNode) => n.value

/** „13,8%” of the chart's whole. */
const share = (value: number, total: number) => (total > 0 ? percentText((value / total) * 100) : '—')

/** The debriefing's PDF (light paper): the names whole (T906), real amounts (D73). */
export function sankeyPdfSvg(flows: Flows, money: (g: number) => string): string {
  return sankeyPaperSvg(flows, {
    label: (n) => ({ name: n.label, amount: money(nodeAmount(n)) }),
    heading: (h) => ({ name: h.group, amount: money(h.value) }),
    colors: PAPER_SANKEY
  })
}

type Hover = { kind: 'node'; id: string; x: number; y: number } | { kind: 'link'; index: number; x: number; y: number } | null

export function MonthSankey({
  money,
  energy,
  empty,
  view,
  onView,
  month
}: {
  money: Flows
  energy: Flows | null
  empty: string
  view: SankeyView
  onView: (v: SankeyView) => void
  month?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  // The mode's colours (W2): by the role of a node / band – coming in (series), a cost (context), left over (series, stronger band).
  const c = useChartColors()
  const COLORS = { text: c.fg, muted: c.muted, up: c.up, down: c.down, accent: c.accent, halo: c.halo }
  const BAR: Record<FlowRole, string> = { source: c.series, cost: c.context, surplus: c.series }
  const BAND: Record<FlowRole, number> = { source: 0.16, cost: 0.16, surplus: 0.28 }
  const [width, setWidth] = useState(MIN_WIDTH)
  const [hover, setHover] = useState<Hover>(null)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setWidth(Math.max(MIN_WIDTH, Math.floor(el.clientWidth)))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const flows = view === 'energy' ? energy : money
  const shown = flows && flows.links.length ? flows : null
  // Laid out once per flows and width (R2 review, item 12): a move of the pointer renders, never lays out again.
  const layout = useMemo(() => (shown ? layoutOf(shown, width, 260, LABEL_PX) : null), [shown, width])
  const labelOf = useMemo(() => new Map(layout?.nodes.map((n) => [n.id, n.label]) ?? []), [layout])
  const roleOf = useMemo(() => new Map(layout?.nodes.map((n) => [n.id, nodeRole(n)]) ?? []), [layout])
  const nodeOf = useMemo(() => new Map(layout?.nodes.map((n) => [n.id, n]) ?? []), [layout])
  const zl = (g: number) => `${plnText(g)} zł`
  const at = (e: MouseEvent) => {
    const r = box.current!.getBoundingClientRect()
    return { x: e.clientX - r.left + box.current!.scrollLeft, y: e.clientY - r.top }
  }
  const tip = (() => {
    if (!hover || !layout || !shown) return null
    if (hover.kind === 'node') {
      const n = layout.nodes.find((x) => x.id === hover.id)
      if (!n) return null
      return { title: n.label, value: n.value, detail: n.detail }
    }
    const k = layout.links[hover.index]
    if (!k) return null
    return { title: `${labelOf.get(k.from) ?? ''} → ${labelOf.get(k.to) ?? ''}`, value: k.value, detail: undefined }
  })()
  const lit = (from: string, to: string, i: number) =>
    hover?.kind === 'link' ? hover.index === i : hover?.kind === 'node' ? hover.id === from || hover.id === to : false
  const monthText = month ? (/^\d{4}-\d{2}$/.test(month) ? monthLabel(month) : month) : null
  return (
    <div className="flex flex-col gap-1.5 border-t border-line pt-1.5" data-testid="reports-sankey" data-view={view}>
      <div className="flex items-center gap-2">
        <span className="label" data-testid="reports-sankey-title">
          {monthText ? `Skąd i dokąd – ${monthText}` : 'Skąd i dokąd'}
        </span>
        <span className="flex-1" />
        <Segmented size="sm" value={view} onChange={onView} options={VIEWS} aria-label="Widok przepływów" />
      </div>
      <div ref={box} className="relative overflow-x-auto" onMouseLeave={() => setHover(null)}>
        {!layout || !shown ? (
          <p className="py-2 text-muted" data-testid="reports-sankey-empty">
            {view === 'energy' ? 'Pensja nie została wypłacona w tym miesiącu – budżet miesiąca bez przepływów.' : empty}
          </p>
        ) : (
          <svg width={layout.width} height={layout.height} viewBox={`0 0 ${layout.width} ${layout.height}`} role="img" aria-label={view === 'energy' ? 'Pensja i budżet miesiąca' : 'Przychód i koszty miesiąca'} className="block">
            {layout.links.map((k, i) => (
              <path
                key={`${k.from}>${k.to}`}
                d={k.d}
                fill={lit(k.from, k.to, i) ? COLORS.accent : BAR[linkRole(nodeOf.get(k.to))]}
                fillOpacity={lit(k.from, k.to, i) ? 0.45 : BAND[linkRole(nodeOf.get(k.to))]}
                onMouseMove={(e) => setHover({ kind: 'link', index: i, ...at(e) })}
                data-testid="reports-sankey-link"
                data-from={k.from}
                data-to={k.to}
              />
            ))}
            {layout.nodes.map((n) => (
              <rect
                key={n.id}
                x={n.x0}
                y={n.y0}
                width={n.x1 - n.x0}
                height={Math.max(1, n.y1 - n.y0)}
                fill={hover?.kind === 'node' && hover.id === n.id ? COLORS.accent : BAR[roleOf.get(n.id) ?? 'cost']}
                onMouseMove={(e) => setHover({ kind: 'node', id: n.id, ...at(e) })}
                data-testid="reports-sankey-node"
                data-id={n.id}
              />
            ))}
            {layout.headings.map((h) => {
              const x = h.column === 0 ? layout.columns[0]! - 6 : layout.columns[h.column]! + layout.bar + 6
              return (
                <text key={`${h.column}:${h.group}`} x={x} y={h.y} textAnchor={h.column === 0 ? 'end' : 'start'} fontSize={11} fill={COLORS.muted} className="pointer-events-none" data-testid="reports-sankey-heading">
                  {fitLabel({ name: h.group, amount: zl(h.value) }, headingRoomOf(layout, h))} · <tspan className="num">{zl(h.value)}</tspan>
                </text>
              )
            })}
            {layout.nodes.map((n) => {
              const amount = zl(nodeAmount(n))
              // The PDF's cut (R2 review 2, item 5): the same room, the name cut, the amount whole. A middle node without the
              // room: its short name, the amount under it (the tooltip says the whole name).
              const { name, below } = screenLabel(layout, n, amount, LABEL_PX)
              const x = n.column === 0 ? n.x0 - 6 : n.x1 + 6
              // The name in the text's colour, the amount muted – red on the minus, the accent on the plus (an amount's colour).
              const tone = n.tone === 'up' ? COLORS.up : n.tone === 'down' ? COLORS.down : COLORS.muted
              return (
                <text
                  key={n.id}
                  x={x}
                  y={(n.y0 + n.y1) / 2 + (below ? -3 : 4)}
                  textAnchor={n.column === 0 ? 'end' : 'start'}
                  fontSize={LABEL_PX}
                  fill={COLORS.text}
                  stroke={COLORS.halo}
                  strokeWidth={3}
                  paintOrder="stroke"
                  strokeLinejoin="round"
                  className="pointer-events-none"
                  data-testid="reports-sankey-label"
                  data-id={n.id}
                >
                  <tspan fontWeight={600}>{name}</tspan>
                  {below ? null : ' · '}
                  <tspan className="num" fill={tone} {...(below ? { x, dy: 15 } : {})}>
                    {amount}
                  </tspan>
                </text>
              )
            })}
          </svg>
        )}
        {tip && hover && layout && shown && (
          <div
            className="pointer-events-none absolute z-10 flex max-w-[280px] flex-col rounded-lg border border-line-strong bg-raised px-2 py-1 text-[12px]"
            style={{ left: Math.min(hover.x + 12, layout.width - 290), top: hover.y + 12 }}
            data-testid="reports-sankey-tip"
          >
            <span className="text-fg-strong">{tip.title}</span>
            <span>
              <span className="num">{zl(tip.value)}</span> · <span className="num">{share(tip.value, shown.total)}</span> wszystkich przepływów na wykresie
            </span>
            {tip.detail?.length ? (
              <span className="text-muted">
                {(amountsHidden() ? tip.detail.map((s) => s.replace(/\d[\d\u00a0]*,\d{2}(?=\szł)/g, AMOUNT_MASK)) : tip.detail).join(', ')}
              </span>
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}
