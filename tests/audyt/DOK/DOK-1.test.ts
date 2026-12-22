// bug DOK-1: zachłanne parowanie dokładne – wcześniejszy wpis zabiera jedyną operację późniejszego, ten dostaje fałszywe „Portfel XTB?”
import { expect, it } from 'vitest'
import { deliveries, type DeliveriesInput } from '../../../src/shared/calc/dock'
import type { IctjEntry } from '../../../src/shared/ictj'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Transaction } from '../../../src/shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-10-22T08:00:00.000Z'
let seq = 0
const nextId = () => `01K5D00000000000000000${String(++seq).padStart(4, '0')}`
const tx = (date: string, amount: number): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date, accountId: MBANK_ACCOUNT_ID, kind: 'trading', amount, counterparty: 'XTB S.A.' })
const entry = (date: string, amount: number, over: Partial<IctjEntry> = {}): IctjEntry => ({ id: nextId(), kind: 'withdrawal', date, amount, pool: 'current', note: '', updatedAt: null, ...over })

it.fails('DOK-1: oba wpisy ICTTJ dostają parę z banku, gdy każdy ma swoją operację w oknie (A ← 09.10, B ← 14.10)', () => {
  // A – Monday 12.10 (window 09.10 … 15.10), B – Friday 16.10 (window 13.10 … 21.10), both 500 zł.
  const a = entry('2026-10-12', zl(500), { pool: 'current' })
  const b = entry('2026-10-16', zl(500), { pool: 'goals' })
  const t09 = tx('2026-10-09', zl(500))
  const t14 = tx('2026-10-14', zl(500))
  const input: DeliveriesInput = { entries: [a, b], transactions: [t09, t14], dockings: [], start: '2026-10-01', today: '2026-10-23', skipped: [], ictjOn: true, entriesComplete: true, coveredTo: '2026-10-22' }
  const list = deliveries(input)
  const of = (key: string) => list.find((d) => d.key === key)
  // The only assignment pairing both: A with 09.10, B with 14.10 – never Portfel XTB for B nor 09.10 „without an entry”.
  expect(of(`ictj:${b.id}`)).toMatchObject({ state: 'pending', wallet: false })
  expect(of(`ictj:${b.id}`)?.transaction?.id).toBe(t14.id)
  expect(of(`ictj:${a.id}`)?.transaction?.id).toBe(t09.id)
  expect(list.some((d) => d.key === `tx:${t09.id}` && d.missingEntry)).toBe(false)
})
