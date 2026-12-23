/**
 * The geometry of a Sankey (1.17.0, AP-46, T491): own SVG, no library – the columns of a flows' chart
 * (`calc/sankey.ts`) side by side, each node a bar as tall as its money, each link a band as wide as its money. A link
 * past a column (the money outside the month's income and costs, from its source straight to its end) goes through an
 * invisible node of that column, under the column's own nodes – it never crosses them. Pure: the screen and the PDF draw
 * the same layout.
 */
import { formatPln } from './format'
import { ENERGY_NODE, MONTH_NODE, nodeValues, type FlowNode, type Flows } from './calc/sankey'

export interface SankeyOptions {
  width: number
  /** The label areas: left of the sources, right of the ends (px). */
  left: number
  right: number
  /** The bands' height of the fullest column (px) – the money's scale. */
  bands?: number
  bar?: number
  /** Between two nodes of a column. */
  pad?: number
  /** A group's heading above its first node („Koperty codzienne”). */
  heading?: number
  /** Room between a heading and the group's first node (px) – labels of several lines rise above their nodes. */
  headingGap?: number
  top?: number
}

export interface LaidNode extends FlowNode {
  /** Grosze: what flows through it. */
  value: number
  x0: number
  x1: number
  y0: number
  y1: number
}

export interface LaidLink {
  from: string
  to: string
  value: number
  /** The band's width (px). */
  width: number
  /** The band as an SVG path (filled). */
  d: string
}

export interface LaidHeading {
  group: string
  /** Grosze: the group's nodes together. */
  value: number
  column: number
  /** Its baseline. */
  y: number
}

export interface SankeyLayout {
  width: number
  height: number
  /** The drawn nodes (not the invisible ones a link passes a column by). */
  nodes: LaidNode[]
  links: LaidLink[]
  headings: LaidHeading[]
  /** Where each column's bars start (px). */
  columns: number[]
  bar: number
}

const r1 = (v: number) => Math.round(v * 10) / 10

interface Seg {
  from: string
  to: string
  value: number
  /** Which of the flows' links it belongs to. */
  link: number
  sy: number
  ty: number
}

export function sankeyLayout(flows: Flows, o: SankeyOptions): SankeyLayout {
  const bar = o.bar ?? 10
  const pad = o.pad ?? 10
  const headingH = o.heading ?? 16
  const headingGap = o.headingGap ?? 0
  const top = o.top ?? 4
  const bands = o.bands ?? 260
  const cols = Math.max(1, ...flows.nodes.map((n) => n.column))
  const columnX = Array.from({ length: cols + 1 }, (_, c) => o.left + (c * (o.width - o.left - o.right - bar)) / cols)
  // The links past a column: through an invisible node of each column between (under the column's own nodes).
  const column = new Map(flows.nodes.map((n) => [n.id, n.column]))
  const vias: Array<{ id: string; column: number }> = []
  const segs: Seg[] = []
  flows.links.forEach((l, i) => {
    const a = column.get(l.from) ?? 0
    const b = column.get(l.to) ?? cols
    let prev = l.from
    for (let c = a + 1; c < b; c++) {
      const id = `via:${i}:${c}`
      vias.push({ id, column: c })
      segs.push({ from: prev, to: id, value: l.value, link: i, sy: 0, ty: 0 })
      prev = id
    }
    segs.push({ from: prev, to: l.to, value: l.value, link: i, sy: 0, ty: 0 })
  })
  const values = nodeValues({ links: segs })
  const valueOf = (id: string) => {
    const v = values.get(id)
    return v ? Math.max(v.in, v.out) : 0
  }
  const byColumn: Array<Array<{ id: string; node?: FlowNode }>> = Array.from({ length: cols + 1 }, () => [])
  for (const n of flows.nodes) byColumn[n.column]!.push({ id: n.id, node: n })
  // The column's invisible nodes after its own ones, in the order of where their bands come from (R2 review, item 3 –
  // no two cross): the previous column is laid out by then.
  const fromOf = new Map(segs.map((x) => [x.to, x.from]))
  const viaIndex = new Map(vias.map((v, i) => [v.id, i]))
  const columnOf = (id: string) => column.get(id) ?? vias.find((v) => v.id === id)!.column
  const totals = Array.from({ length: cols + 1 }, () => 0)
  for (const id of new Set(segs.flatMap((x) => [x.from, x.to]))) totals[columnOf(id)]! += valueOf(id)
  const fullest = Math.max(0, ...totals)
  const k = fullest > 0 ? bands / fullest : 0
  const pos = new Map<string, { y0: number; y1: number; x0: number; x1: number }>()
  const nodes: LaidNode[] = []
  const headings: LaidHeading[] = []
  let height = 0
  byColumn.forEach((list, c) => {
    const own = vias.filter((v) => v.column === c)
    own.sort((a, b) => (pos.get(fromOf.get(a.id)!)?.y0 ?? 0) - (pos.get(fromOf.get(b.id)!)?.y0 ?? 0) || viaIndex.get(a.id)! - viaIndex.get(b.id)!)
    for (const v of own) list.push({ id: v.id })
    let y = top
    let group: string | undefined
    let heading: LaidHeading | null = null
    for (const x of list) {
      const v = valueOf(x.id)
      if (x.node && x.node.group !== group) {
        // A group's heading above its first node; the nodes after a group (of none) – apart by the same gap.
        if (x.node.group) {
          heading = { group: x.node.group, value: 0, column: c, y: y + headingH - headingGap - 5 }
          headings.push(heading)
        } else heading = null
        y += headingH
        group = x.node.group
      }
      if (heading && x.node?.group === heading.group) heading.value += v
      const x0 = x.node ? columnX[c]! : columnX[c]! + bar / 2
      const p = { x0, x1: x.node ? x0 + bar : x0, y0: y, y1: y + v * k }
      pos.set(x.id, p)
      if (x.node) nodes.push({ ...x.node, value: v, ...p })
      y = p.y1 + pad
    }
    height = Math.max(height, y - pad + top)
  })
  // Each node's bands: out of it in the order of their ends, into it in the order of their sources.
  const yOf = (id: string) => pos.get(id)?.y0 ?? 0
  const outOf = new Map<string, Seg[]>()
  const inOf = new Map<string, Seg[]>()
  for (const s of segs) {
    ;(outOf.get(s.from) ?? outOf.set(s.from, []).get(s.from)!).push(s)
    ;(inOf.get(s.to) ?? inOf.set(s.to, []).get(s.to)!).push(s)
  }
  for (const [id, list] of outOf) {
    let y = yOf(id)
    for (const s of list.sort((a, b) => yOf(a.to) - yOf(b.to) || a.link - b.link)) {
      s.sy = y
      y += s.value * k
    }
  }
  for (const [id, list] of inOf) {
    let y = yOf(id)
    for (const s of list.sort((a, b) => yOf(a.from) - yOf(b.from) || a.link - b.link)) {
      s.ty = y
      y += s.value * k
    }
  }
  const links: LaidLink[] = flows.links.map((l, i) => {
    const parts = segs.filter((s) => s.link === i)
    const w = l.value * k
    const curve = (x0: number, y0: number, x1: number, y1: number) => {
      const xm = r1((x0 + x1) / 2)
      return `C${xm},${r1(y0)} ${xm},${r1(y1)} ${r1(x1)},${r1(y1)}`
    }
    const xs = (s: Seg) => pos.get(s.from)!.x1
    const xt = (s: Seg) => pos.get(s.to)!.x0
    const first = parts[0]!
    const last = parts[parts.length - 1]!
    const topEdge = parts.map((s) => curve(xs(s), s.sy, xt(s), s.ty)).join(' ')
    const bottomEdge = [...parts]
      .reverse()
      .map((s) => curve(xt(s), s.ty + w, xs(s), s.sy + w))
      .join(' ')
    const d = `M${r1(xs(first))},${r1(first.sy)} ${topEdge} L${r1(xt(last))},${r1(last.ty + w)} ${bottomEdge} Z`
    return { from: l.from, to: l.to, value: l.value, width: w, d }
  })
  return { width: o.width, height: Math.ceil(height), nodes, links, headings, columns: columnX, bar }
}

/** A text's width at the chart's `size` px, 11 by default (an estimate – the label areas and the cut of a long label). */
export const textWidth = (text: string, size = 11): number => text.length * 6.1 * (size / 11)

/** A label cut to `px` with „…” (a long one never runs out of the chart). */
export function fitText(text: string, px: number, size = 11): string {
  if (textWidth(text, size) <= px) return text
  const n = Math.max(1, Math.floor(px / (6.1 * (size / 11))) - 1)
  return `${text.slice(0, n).trimEnd()}…`
}

/** A label: its name (cut when long) and its amount (never – R2 review, item 4; D73). */
export interface SankeyLabel {
  name: string
  amount: string
}

/** A label's name as shown in `px` – the screen's and the PDF's alike (R2 review 2, item 5): cut, its amount whole. */
export const fitLabel = (l: SankeyLabel, px: number, size = 11): string => fitText(l.name, px - textWidth(` · ${l.amount}`, size), size)

/** „Jedzenie… · 1 520,00 zł” in `px`: the name cut, the amount whole. */
export const labelText = (l: SankeyLabel, px: number): string => `${fitLabel(l, px)} · ${l.amount}`

/** The room of a node's label (px): left of a source's bar; right of the others' up to the next column or the edge. */
export function roomOf(l: SankeyLayout, n: LaidNode): number {
  const last = l.columns.length - 1
  return n.column === 0 ? l.columns[0]! - 10 : n.column === last ? l.width - n.x1 - 10 : l.columns[n.column + 1]! - n.x1 - 10
}

/** The short, constant names of the middle column's nodes – when its room does not take „name · amount” (the tooltip says the whole name). */
const SHORT_NAMES: Readonly<Record<string, string>> = { [MONTH_NODE]: 'Miesiąc', [ENERGY_NODE]: 'Budżet' }

/**
 * A node's label on the screen: the name and the amount on one line, the name cut to the room – but a middle node's
 * without the room takes its short name with the amount on a line under it (the middle room is the narrowest: cut to „M…”
 * the name said nothing). The amount is never cut.
 */
export function screenLabel(l: SankeyLayout, n: LaidNode, amount: string, size = 11): { name: string; below: boolean } {
  const room = roomOf(l, n)
  const middle = n.column > 0 && n.column < l.columns.length - 1
  if (middle && textWidth(`${n.label} · ${amount}`, size) > room) return { name: fitText(SHORT_NAMES[n.id] ?? n.label, room, size), below: true }
  return { name: fitLabel({ name: n.label, amount }, room, size), below: false }
}

/** The room of a group's heading (px): left of the sources' bars, else right of its column's up to the edge. */
export const headingRoomOf = (l: SankeyLayout, h: LaidHeading): number => (h.column === 0 ? l.columns[0]! - 10 : l.width - l.columns[h.column]! - l.bar - 10)

/**
 * What a node or a band is in the picture (W2 of the charts 6a, D119): money coming in – the sources and the month's node
 * (the series' colour), a cost (the context's), and what was left over (the series' colour, a stronger band).
 */
export type FlowRole = 'source' | 'cost' | 'surplus'

/** A node's role: the sources and the month's node come in, an end on the plus is what was left, the other ends are costs. */
export const nodeRole = (n: Pick<FlowNode, 'column' | 'tone'>): FlowRole => (n.column < 2 ? 'source' : n.tone === 'up' ? 'surplus' : 'cost')

/** A band's role is its end's: into the month's node it is the money coming in, into what is left – the surplus, else a cost. */
export const linkRole = (to: Pick<FlowNode, 'column' | 'tone'> | undefined): FlowRole => (to ? nodeRole(to) : 'cost')

export interface SankeySvgOptions {
  /** A node's name and amount („Jedzenie”, „1 520,00 zł”). */
  label: (n: LaidNode) => SankeyLabel
  heading: (h: LaidHeading) => SankeyLabel
  /** Each label's name whole on lines of its own, its amount under it (the PDF – `sankeyPaperSvg`); else one line, cut. */
  wrap?: boolean
  colors: {
    band: string
    bandOpacity: number
    bar: string
    text: string
    muted: string
    up: string
    down: string
    halo: string
    /** The money coming in (its nodes and bands) and what was left (its bands' stronger opacity); absent – as a cost. */
    source?: string
    surplus?: string
    surplusOpacity?: number
  }
}

const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

/**
 * The layout as a self-contained SVG (the PDF of the debriefing – script-free, no fonts loaded): the bands, the bars,
 * the labels (the sources' left of them, the rest right), the groups' headings.
 */
export function sankeySvg(l: SankeyLayout, o: SankeySvgOptions): string {
  const c = o.colors
  const parts: string[] = []
  const roles = new Map(l.nodes.map((n) => [n.id, nodeRole(n)]))
  const bandOf = (to: string) => {
    const role = roles.get(to) === 'source' ? 'source' : roles.get(to) === 'surplus' ? 'surplus' : 'cost'
    return role === 'source' ? { fill: c.source ?? c.band, opacity: c.bandOpacity } : role === 'surplus' ? { fill: c.surplus ?? c.band, opacity: c.surplusOpacity ?? c.bandOpacity } : { fill: c.band, opacity: c.bandOpacity }
  }
  for (const k of l.links) {
    const b = bandOf(k.to)
    parts.push(`<path d="${k.d}" fill="${b.fill}" fill-opacity="${b.opacity}"/>`)
  }
  for (const n of l.nodes) {
    const role = roles.get(n.id)
    const fill = role === 'source' ? (c.source ?? c.bar) : role === 'surplus' ? (c.surplus ?? c.bar) : c.bar
    parts.push(`<rect x="${r1(n.x0)}" y="${r1(n.y0)}" width="${r1(n.x1 - n.x0)}" height="${r1(Math.max(1, n.y1 - n.y0))}" fill="${fill}"/>`)
  }
  const text = (x: number, y: number, s: string, anchor: string, fill: string, size = 11) =>
    `<text x="${r1(x)}" y="${r1(y)}" text-anchor="${anchor}" fill="${fill}" font-size="${size}" stroke="${c.halo}" stroke-width="3" paint-order="stroke" stroke-linejoin="round">${esc(s)}</text>`
  // A label's lines: the name broken to its room, then the amount.
  const lines = (label: SankeyLabel, px: number, size: number) => [...wrapText(label.name, px, size), label.amount]
  for (const h of l.headings) {
    const start = h.column !== 0
    const x = start ? l.columns[h.column]! + l.bar + 6 : l.columns[0]! - 6
    const room = headingRoomOf(l, h)
    const rows = o.wrap ? lines(o.heading(h), room, 10) : [labelText(o.heading(h), room)]
    // The last line on the heading's baseline, the ones before it above.
    rows.forEach((row, i) => parts.push(text(x, h.y - (rows.length - 1 - i) * (PAPER_LINE - 1), row, start ? 'start' : 'end', c.muted, 10)))
  }
  for (const n of l.nodes) {
    const y = (n.y0 + n.y1) / 2 + 4
    const fill = n.tone === 'up' ? c.up : n.tone === 'down' ? c.down : c.text
    const rows = o.wrap ? lines(o.label(n), roomOf(l, n), 11) : [labelText(o.label(n), roomOf(l, n))]
    rows.forEach((row, i) => {
      const at = y + (i - (rows.length - 1) / 2) * PAPER_LINE
      parts.push(n.column === 0 ? text(n.x0 - 6, at, row, 'end', fill) : text(n.x1 + 6, at, row, 'start', fill))
    })
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${l.width}" height="${l.height}" viewBox="0 0 ${l.width} ${l.height}" font-family="Segoe UI, Arial, sans-serif">${parts.join('')}</svg>`
}

/** The last layout of each flows (R2 review 2, item 6): one per chart, never a growing map of widths. */
const layouts = new WeakMap<Flows, { key: string; layout: SankeyLayout }>()

/**
 * The layout of a chart (R2 review, item 12): once per flows and width – the pointer's moves render the chart again, never
 * lay it out again. The label areas from the real amounts (T491): hiding the amounts never moves a bar.
 */
export function layoutOf(flows: Flows, width: number, bands = 260, size = 11): SankeyLayout {
  const key = `${width}:${bands}:${size}`
  const known = layouts.get(flows)
  if (known?.key === key) return known.layout
  // The nodes' labels and their groups' headings (the heading with the whole's amount – never less than its group's).
  const label = (column: number) =>
    Math.max(
      0,
      ...flows.nodes
        .filter((n) => n.column === column)
        .map((n) => Math.max(textWidth(`${n.label} · ${formatPln(amountOf(flows, n.id))} zł`, size), n.group ? textWidth(`${n.group} · ${formatPln(flows.total)} zł`, size) : 0))
    )
  const left = Math.min(Math.max(120, label(0) + 14), width * 0.3)
  const right = Math.min(Math.max(140, label(2) + 14), width * 0.34)
  const laid = sankeyLayout(flows, { width, left, right, bands })
  layouts.set(flows, { key, layout: laid })
  return laid
}

/** The printed chart's line of text (px). */
const PAPER_LINE = 13

/**
 * A text broken into lines of at most `px`: at its spaces, a word longer than the room by its letters – never cut.
 */
export function wrapText(text: string, px: number, size = 11): string[] {
  const max = Math.max(1, Math.floor(px / (6.1 * (size / 11))))
  const lines: string[] = []
  let line = ''
  for (let word of text.split(/\s+/).filter(Boolean)) {
    if (line && line.length + 1 + word.length <= max) {
      line += ` ${word}`
      continue
    }
    if (line) lines.push(line)
    while (word.length > max) {
      lines.push(word.slice(0, max))
      word = word.slice(max)
    }
    line = word
  }
  if (line) lines.push(line)
  return lines
}

/**
 * The chart on paper (the debriefing's PDF, T906): every name whole – over its amount, on as many lines as its room needs,
 * the nodes apart by the tallest label, so the chart grows downwards. The width stays the page's (a wider chart would be
 * printed smaller).
 */
export function sankeyPaperSvg(flows: Flows, o: Omit<SankeySvgOptions, 'wrap'>, width = 700, bands = 240): string {
  const nameOf = (column: number) =>
    Math.max(0, ...flows.nodes.filter((n) => n.column === column).map((n) => Math.max(textWidth(n.label), textWidth(`${formatPln(amountOf(flows, n.id))} zł`))))
  const left = Math.min(Math.max(120, nameOf(0) + 14), width * 0.3)
  const right = Math.min(Math.max(150, nameOf(2) + 14), width * 0.3)
  // The rooms do not depend on the gaps: a first layout tells them, the second one has the labels' height.
  const first = sankeyLayout(flows, { width, left, right, bands })
  const node = Math.max(2, ...first.nodes.map((n) => wrapText(n.label, roomOf(first, n)).length + 1))
  const heading = Math.max(1, ...first.headings.map((h) => wrapText(h.group, headingRoomOf(first, h)).length + 1))
  const half = Math.ceil((node * PAPER_LINE) / 2)
  const l = sankeyLayout(flows, { width, left, right, bands, pad: node * PAPER_LINE, heading: heading * PAPER_LINE + half, headingGap: half, top: half })
  return sankeySvg(l, { ...o, wrap: true })
}

/** A node's money: in or out of it (a node is balanced). */
function amountOf(flows: Flows, id: string): number {
  let into = 0
  let out = 0
  for (const l of flows.links) {
    if (l.to === id) into += l.value
    if (l.from === id) out += l.value
  }
  return Math.max(into, out)
}
