// bug DOK-2: dopłata do XTB zadokowana z wpisem usuniętym w ICTTJ znika z listy dostaw, a silnik dalej liczy pulę „Podatek” tego wpisu
import { expect, it } from 'vitest'
import { deliveries, type DeliveriesInput } from '../../../src/shared/calc/dock'
import type { IctjEntry } from '../../../src/shared/ictj'
import { dockingSchema, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Docking, type Transaction } from '../../../src/shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K5E00000000000000000${String(++seq).padStart(4, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const tx = (date: string, amount: number): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, kind: 'trading', amount, counterparty: 'XTB S.A.' })
const docking = (t: Transaction, over: Partial<Docking> = {}): Docking => dockingSchema.parse({ ...base(), date: t.date, transactionId: t.id, ...over })

// A return of the pool „Podatek” (2 000 zł to the trading account), docked; then the entry is deleted in ICTTJ. The
// engine (`computeFleet`) keeps counting the docking's pool – `tax: true`, out of the tax hold / shields, no firewall
// alarm (the same top-up undocked is the red „firewall”) – and the editor sends the user to the docking's list to undo it.
// With the entry in ICTTJ, or the snapshot not whole, the same docking is on the list (`docked` / `fromDocking`).
const gone: IctjEntry = { id: nextId(), kind: 'return', date: '2026-10-10', amount: zl(2000), pool: 'tax', note: '', updatedAt: null }
const t = tx('2026-10-10', -zl(2000))
const d = docking(t, { ictjEntryId: gone.id, pool: 'tax', entryDate: gone.date })

it.fails('DOK-2: dopłata zadokowana z wpisem usuniętym w ICTTJ zostaje na liście dostaw (do ponownego dokowania albo wycofania), jak wypłata (B21)', () => {
  // ICTTJ read whole, the entry not among its payouts any more.
  const input: DeliveriesInput = { entries: [], transactions: [t], dockings: [d], start: '2026-10-01', today: '2026-10-20', skipped: [], ictjOn: true, entriesComplete: true, coveredTo: '2026-10-19' }
  const list = deliveries(input)
  expect(list.some((x) => x.transaction?.id === t.id)).toBe(true)
})
