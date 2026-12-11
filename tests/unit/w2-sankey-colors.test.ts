// W2 of the charts 6a (1.26.0, D118, T794): the Sankey's colours by role – the money coming in, a cost, what was left – on the
// screen's picture (roles) and in the PDF (light paper, the same layout).
import { describe, expect, it } from 'vitest'
import type { Flows } from '@shared/calc/sankey'
import { layoutOf, linkRole, nodeRole, sankeySvg, textWidth, fitLabel } from '@shared/sankeyLayout'

const flows: Flows = {
  nodes: [
    { id: 'work', label: 'Przychody z pracy', column: 0 },
    { id: 'month', label: 'Miesiąc', column: 1 },
    { id: 'cat:food', label: 'Jedzenie', column: 2, group: 'Koperty codzienne' },
    { id: 'ship', label: 'Nadwyżka miesiąca', column: 2, tone: 'up' },
    { id: 'reserve', label: 'Z bufora', column: 0, tone: 'down' }
  ],
  links: [
    { from: 'work', to: 'month', value: 500000 },
    { from: 'month', to: 'cat:food', value: 150000 },
    { from: 'month', to: 'ship', value: 350000 }
  ],
  total: 500000
}

describe('role węzłów i pasm', () => {
  it('źródła i węzeł miesiąca – wpływ; koniec na plusie – to, co zostało; reszta końców – koszt', () => {
    expect(flows.nodes.map((n) => [n.id, nodeRole(n)])).toEqual([
      ['work', 'source'],
      ['month', 'source'],
      ['cat:food', 'cost'],
      ['ship', 'surplus'],
      ['reserve', 'source']
    ])
  })

  it('pasmo ma rolę swojego końca; nieznany koniec – koszt', () => {
    const at = (id: string) => flows.nodes.find((n) => n.id === id)
    expect(linkRole(at('month'))).toBe('source')
    expect(linkRole(at('cat:food'))).toBe('cost')
    expect(linkRole(at('ship'))).toBe('surplus')
    expect(linkRole(undefined)).toBe('cost')
  })
})

describe('PDF: kolory jak w jasnym trybie', () => {
  const colors = { band: '#5C655E', bandOpacity: 0.16, bar: '#5C655E', source: '#1F6B4A', surplus: '#1F6B4A', surplusOpacity: 0.28, text: '#1E2A22', muted: '#5C655E', up: '#1F6B4A', down: '#B4441E', halo: '#FFFFFF' }
  const svg = sankeySvg(layoutOf(flows, 700, 240), { label: (n) => ({ name: n.label, amount: '1 zł' }), heading: (h) => ({ name: h.group, amount: '1 zł' }), colors })
  const paths = [...svg.matchAll(/<path [^>]*fill="([^"]+)" fill-opacity="([^"]+)"/g)].map((m) => [m[1], m[2]])
  const rects = [...svg.matchAll(/<rect [^>]*fill="([^"]+)"/g)].map((m) => m[1])

  it('pasma: wpływ i koszt α 0,16 (źródło zielone, koszt szary), to, co zostało – zielone α 0,28', () => {
    expect(paths).toEqual([
      ['#1F6B4A', '0.16'],
      ['#5C655E', '0.16'],
      ['#1F6B4A', '0.28']
    ])
  })

  it('słupki: wpływy zielone, koszty szare, to, co zostało – zielone', () => {
    // The nodes in the order of the columns: work, reserve (sources) – month – the ends.
    expect(new Set(rects)).toEqual(new Set(['#1F6B4A', '#5C655E']))
    expect(rects.filter((c) => c === '#5C655E')).toHaveLength(1)
  })

  it('bez kolorów ról – jak dotąd (jedna barwa pasm i słupków)', () => {
    const plain = sankeySvg(layoutOf(flows, 700, 240), { label: (n) => ({ name: n.label, amount: '1 zł' }), heading: (h) => ({ name: h.group, amount: '1 zł' }), colors: { band: '#999', bandOpacity: 0.4, bar: '#555', text: '#111', muted: '#666', up: '#2ebd85', down: '#f6465d', halo: '#fff' } })
    expect([...plain.matchAll(/<path [^>]*fill="([^"]+)" fill-opacity="([^"]+)"/g)].map((m) => `${m[1]} ${m[2]}`)).toEqual(['#999 0.4', '#999 0.4', '#999 0.4'])
    expect(new Set([...plain.matchAll(/<rect [^>]*fill="([^"]+)"/g)].map((m) => m[1]))).toEqual(new Set(['#555']))
  })
})

describe('napisy 12 px: pokoje liczone od rozmiaru', () => {
  it('szerokość tekstu rośnie z rozmiarem (11 px – jak dotąd), a nazwa przycina się wcześniej', () => {
    expect(textWidth('Jedzenie')).toBeCloseTo(8 * 6.1)
    expect(textWidth('Jedzenie', 12)).toBeCloseTo(8 * 6.1 * (12 / 11))
    const label = { name: 'Bardzo długa nazwa koperty', amount: '1 520,00 zł' }
    expect(fitLabel(label, 190, 12).length).toBeLessThan(fitLabel(label, 190).length)
    expect(layoutOf(flows, 700, 240, 12)).not.toBe(layoutOf(flows, 700, 240))
  })
})
