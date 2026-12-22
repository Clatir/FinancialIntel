/**
 * T906: the debriefing's PDF names every node of „Skąd i dokąd” whole – on A4 the names were cut to „M…”, „B…”,
 * „Domownicy (ich częś…”. The chart stays the page's width; a name takes as many lines as it needs, its amount under it.
 */
import { describe, expect, it, vi } from 'vitest'
import type { Flows } from '@shared/calc/sankey'
import { wrapText } from '@shared/sankeyLayout'
import { sankeyPdfSvg } from '../../src/renderer/features/reports/MonthSankey'

// The chart's module reads the window's bridge when it loads – nothing of it is called here.
vi.hoisted(() => vi.stubGlobal('window', { fi: {} }))

const zl = (v: number) => Math.round(v * 100)
const money = (g: number) => `${(g / 100).toFixed(2).replace('.', ',')} zł`

const LONG = 'Ubezpieczenia i opłaty urzędowe za mieszkanie w Krakowie'
const flows: Flows = {
  total: zl(12345.67),
  nodes: [
    { id: 'work', column: 0, label: 'Przychody z pracy' },
    { id: 'ictj', column: 0, label: 'Wpływy z XTB' },
    { id: 'month', column: 1, label: 'Budżet miesiąca' },
    { id: 'members', column: 2, label: 'Domownicy (ich część)', group: 'Poza przychodem i kosztami' },
    { id: 'home', column: 2, label: 'Mieszkanie', group: 'Koperty codzienne' },
    { id: 'long', column: 2, label: LONG },
    { id: 'small', column: 2, label: 'Drobne' }
  ],
  links: [
    { from: 'work', to: 'month', value: zl(12000) },
    { from: 'ictj', to: 'month', value: zl(345.67) },
    { from: 'month', to: 'members', value: zl(2000) },
    { from: 'month', to: 'home', value: zl(10000) },
    { from: 'month', to: 'long', value: zl(345) },
    { from: 'month', to: 'small', value: zl(0.67) }
  ]
}

const textsOf = (svg: string) => [...svg.matchAll(/<text x="([\d.]+)" y="([-\d.]+)" text-anchor="(\w+)"[^>]*font-size="(\d+)"[^>]*>([^<]*)<\/text>/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]), anchor: m[3]!, size: Number(m[4]), text: m[5]! }))

describe('PDF: nazwy węzłów „Skąd i dokąd” całe', () => {
  const svg = sankeyPdfSvg(flows, money)
  const texts = textsOf(svg)
  // The lines of one label share their x: read together they are the name.
  const read = texts.map((t) => t.text).join(' ')

  it('żadna nazwa nie jest ucięta', () => {
    expect(svg).not.toContain('…')
    for (const name of [...flows.nodes.map((n) => n.label), 'Poza przychodem i kosztami', 'Koperty codzienne']) expect(read, name).toContain(name)
  })

  it('szerokość strony bez zmian, napisy w obrazku i żaden na drugim', () => {
    const [, width, height] = svg.match(/width="(\d+)" height="(\d+)"/)!.map(Number)
    expect(width).toBe(700)
    for (const t of texts) {
      const wide = t.text.length * 6.1 * (t.size / 11)
      const from = t.anchor === 'end' ? t.x - wide : t.x
      expect(from, t.text).toBeGreaterThanOrEqual(0)
      expect(from + wide, t.text).toBeLessThanOrEqual(width!)
      expect(t.y - t.size, t.text).toBeGreaterThanOrEqual(-1)
      expect(t.y, t.text).toBeLessThanOrEqual(height!)
    }
    for (const a of texts)
      for (const b of texts) if (a !== b && a.x === b.x && a.anchor === b.anchor) expect(Math.abs(a.y - b.y), `${a.text} / ${b.text}`).toBeGreaterThanOrEqual(10)
  })

  it('słowo dłuższe niż miejsce łamie się, nic nie ginie', () => {
    expect(wrapText('Elektroenergetyka domowa', 61).join('')).toBe('Elektroenergetykadomowa')
    expect(wrapText('a bb ccc', 37)).toEqual(['a bb', 'ccc'])
  })
})
