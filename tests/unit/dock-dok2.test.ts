// DOK-2 (przegląd poprawności 22.12.2026): a top-up of XTB docked with an ICTTJ entry deleted since. The engine keeps
// counting its docking's pool (here „Podatek”: from the tax hold, no firewall) – so the list keeps it too, as it keeps an
// inflow of a deleted entry (B21, T162): „wpis usunięty”, to split again (the usual rule of a top-up) or to pair with an
// entry written anew. Nothing of the budget's money leaves the list unseen (R13).
import { describe, expect, it } from 'vitest'
import { deliveryItem } from '@shared/calc/briefing'
import { deliveries, type DeliveriesInput } from '@shared/calc/dock'
import type { IctjEntry } from '@shared/ictj'
import { dockingSchema, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Docking, type Transaction } from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K5E00000000000000000${String(++seq).padStart(4, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const tx = (date: string, amount: number): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, kind: 'trading', amount, counterparty: 'XTB S.A.' })
const docking = (t: Transaction, over: Partial<Docking> = {}): Docking => dockingSchema.parse({ ...base(), date: t.date, transactionId: t.id, ...over })

// A return of the pool „Podatek” (2 000 zł to the trading account), docked; then the entry is deleted in ICTTJ.
const gone: IctjEntry = { id: nextId(), kind: 'return', date: '2026-10-10', amount: zl(2000), pool: 'tax', note: '', updatedAt: null }
const t = tx('2026-10-10', -zl(2000))
const d = docking(t, { ictjEntryId: gone.id, pool: 'tax', entryDate: gone.date })
const input = (over: Partial<DeliveriesInput> = {}): DeliveriesInput => ({ entries: [], transactions: [t], dockings: [d], start: '2026-10-01', today: '2026-10-20', skipped: [], ictjOn: true, entriesComplete: true, coveredTo: '2026-10-19', ...over })

describe('DOK-2: dopłata zadokowana z wpisem usuniętym w ICTTJ', () => {
  it('DOK-2: dopłata zadokowana z wpisem usuniętym w ICTTJ zostaje na liście dostaw (do ponownego dokowania albo wycofania), jak wypłata (B21)', () => {
    // ICTTJ read whole, the entry not among its payouts any more.
    const list = deliveries(input())
    expect(list.some((x) => x.transaction?.id === t.id)).toBe(true)
    // The same as an inflow of a deleted entry: to split again, its docking with it (the window writes it anew – `dockingOf`).
    expect(list).toEqual([
      expect.objectContaining({ key: `tx:${t.id}`, state: 'pending', direction: 'out', amount: zl(2000), entry: null, docking: d, entryGone: true, missingEntry: true })
    ])
  })

  it('DOK-2: wpis wpisany od nowa w ICTTJ – operacja paruje z nim; ICTTJ nie przeczytany w całości – dokowanie stoi (z rekordu dokowania)', () => {
    const fresh: IctjEntry = { ...gone, id: nextId(), pool: 'current' }
    const again = deliveries(input({ entries: [fresh] }))
    expect(again.map((x) => [x.key, x.state, x.transaction?.id, x.docking?.id])).toEqual([[`ictj:${fresh.id}`, 'pending', t.id, d.id]])
    // A file still syncing: nothing deleted – the docking is on the list as docked (DO sp. 13), its pool holds.
    const partial = deliveries(input({ entriesComplete: false }))
    expect(partial.map((x) => [x.key, x.state, x.fromDocking, x.entry?.pool, x.direction])).toEqual([[`ictj:${gone.id}`, 'docked', true, 'tax', 'out']])
  })

  it('DOK-2: dopłata bez wpisu i bez dokowania (albo potwierdzona) to sprawa firewalla – nie ma jej na liście', () => {
    const top = tx('2026-10-12', -zl(500))
    const confirmed = tx('2026-10-13', -zl(400))
    const list = deliveries(input({ transactions: [top, confirmed], dockings: [docking(confirmed)] }))
    expect(list).toEqual([])
  })

  it('DOK-2: odprawa i meldunki mówią o wypływie do XTB, nie o wpływie', () => {
    const [x] = deliveries(input())
    expect(deliveryItem(x!, '2026-10-20', (g) => `${(g / 100).toFixed(2).replace('.', ',')} zł`)).toMatchObject({
      level: 'yellow',
      kind: 'dock',
      key: `dock:tx:${t.id}`,
      text: 'Wypływ do XTB 2000,00 zł (10.10) do podziału – wpis dopłaty usunięto w ICTTJ.'
    })
  })
})
