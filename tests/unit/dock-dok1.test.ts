// DOK-1 (przegląd poprawności 22.12.2026): the exact pairs of ICTTJ payouts with the bank's operations (D72, T63 – each
// entry and each operation at most once, from 3 days before the entry to 3 working days after it). Each entry still takes
// the nearest free operation (T897), but an entry whose window has none free takes one an earlier entry holds, when that
// entry has another in its own window – never a false „Portfel XTB?” for an entry the bank paid, nor its operation
// „without an entry in ICTTJ” (and docked on Portfel XTB, the same money counted twice).
import { describe, expect, it } from 'vitest'
import { deliveries, type DeliveriesInput } from '@shared/calc/dock'
import type { IctjEntry } from '@shared/ictj'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, XTB_WALLET_ACCOUNT_ID, type Transaction } from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-10-22T08:00:00.000Z'
let seq = 0
const nextId = () => `01K5D00000000000000000${String(++seq).padStart(4, '0')}`
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date, accountId: MBANK_ACCOUNT_ID, kind: 'trading', amount, counterparty: 'XTB S.A.', ...over })
const entry = (date: string, amount: number, over: Partial<IctjEntry> = {}): IctjEntry => ({ id: nextId(), kind: 'withdrawal', date, amount, pool: 'current', note: '', updatedAt: null, ...over })
const input = (entries: IctjEntry[], transactions: Transaction[]): DeliveriesInput => ({
  entries,
  transactions,
  dockings: [],
  start: '2026-10-01',
  today: '2026-10-23',
  skipped: [],
  ictjOn: true,
  entriesComplete: true,
  coveredTo: '2026-10-22'
})
const pairOf = (list: ReturnType<typeof deliveries>, e: IctjEntry) => list.find((d) => d.key === `ictj:${e.id}`)

describe('DOK-1: parowanie dokładne – każdy wpis swoją operację, gdy da się tak przypisać', () => {
  it('DOK-1: oba wpisy ICTTJ dostają parę z banku, gdy każdy ma swoją operację w oknie (A ← 09.10, B ← 14.10)', () => {
    // A – Monday 12.10 (window 09.10 … 15.10), B – Friday 16.10 (window 13.10 … 21.10), both 500 zł.
    const a = entry('2026-10-12', zl(500), { pool: 'current' })
    const b = entry('2026-10-16', zl(500), { pool: 'goals' })
    const t09 = tx('2026-10-09', zl(500))
    const t14 = tx('2026-10-14', zl(500))
    const list = deliveries(input([a, b], [t09, t14]))
    // The only assignment pairing both: A with 09.10, B with 14.10 – never Portfel XTB for B nor 09.10 „without an entry”.
    expect(pairOf(list, b)).toMatchObject({ state: 'pending', wallet: false })
    expect(pairOf(list, b)?.transaction?.id).toBe(t14.id)
    expect(pairOf(list, a)?.transaction?.id).toBe(t09.id)
    expect(list.some((d) => d.key === `tx:${t09.id}` && d.missingEntry)).toBe(false)
  })

  it('DOK-1: każdy wpis z wolną operacją w oknie bierze najbliższą – przypisanie zmienia się tylko dla wpisu bez pary (T897)', () => {
    // A 12.10: 14.10 (2 days) before 09.10 (3 days); B 16.10 has its own 19.10 – A keeps the nearest.
    const a = entry('2026-10-12', zl(500))
    const b = entry('2026-10-16', zl(500))
    const t09 = tx('2026-10-09', zl(500))
    const t14 = tx('2026-10-14', zl(500))
    const t19 = tx('2026-10-19', zl(500))
    const list = deliveries(input([a, b], [t09, t14, t19]))
    expect([pairOf(list, a)?.transaction?.id, pairOf(list, b)?.transaction?.id]).toEqual([t14.id, t19.id])
    // 09.10 nobody's: an inflow without an entry, as before.
    expect(list.find((d) => d.key === `tx:${t09.id}`)).toMatchObject({ state: 'pending', missingEntry: true })
  })

  it('DOK-1: łańcuch trzech wpisów – ostatni bez wolnej operacji przesuwa dwa wcześniejsze na ich drugie operacje', () => {
    // A Thu 08.10 (05.10 … 13.10), B Mon 12.10 (09.10 … 15.10), C Thu 15.10 (12.10 … 20.10), each 700 zł. The nearest:
    // A ← 09.10, B ← 13.10 – then C, whose only operation is 13.10, has none: B goes to 09.10, A to 06.10.
    const a = entry('2026-10-08', zl(700))
    const b = entry('2026-10-12', zl(700))
    const c = entry('2026-10-15', zl(700))
    const t06 = tx('2026-10-06', zl(700))
    const t09 = tx('2026-10-09', zl(700))
    const t13 = tx('2026-10-13', zl(700))
    const list = deliveries(input([c, a, b], [t13, t06, t09]))
    expect([a, b, c].map((e) => pairOf(list, e)?.transaction?.id)).toEqual([t06.id, t09.id, t13.id])
    expect(list.filter((d) => d.wallet || d.missingEntry)).toEqual([])
  })

  it('DOK-1: zwrot do XTB paruje tak samo – wypływ banku nie zostaje bez wpisu, a drugi zwrot nie czeka na Portfel XTB', () => {
    const a = entry('2026-10-12', zl(300), { kind: 'return', pool: 'tax' })
    const b = entry('2026-10-16', zl(300), { kind: 'return', pool: 'current' })
    const t09 = tx('2026-10-09', -zl(300))
    const t14 = tx('2026-10-14', -zl(300))
    const list = deliveries(input([a, b], [t09, t14]))
    expect([pairOf(list, a)?.transaction?.id, pairOf(list, b)?.transaction?.id]).toEqual([t09.id, t14.id])
    expect(list.every((d) => !d.wallet)).toBe(true)
  })

  it('DOK-1: wpływ wpisany na Portfelu XTB (B69) też jest parą – wcześniejszy wpis bierze go, gdy operacji banku potrzebuje późniejszy', () => {
    const a = entry('2026-10-12', zl(500))
    const b = entry('2026-10-16', zl(500))
    // Typed on 11.10: in A's window only (B's begins on 13.10).
    const typed = tx('2026-10-11', zl(500), { kind: 'income', accountId: XTB_WALLET_ACCOUNT_ID, counterparty: 'XTB' })
    const t14 = tx('2026-10-14', zl(500))
    const list = deliveries(input([a, b], [typed, t14]))
    // Before: A took the bank's 14.10 (the bank's first), B went to Portfel XTB and the typed inflow stayed an income –
    // docking B on Portfel XTB made the same 500 zł twice.
    expect(pairOf(list, a)).toMatchObject({ transaction: { id: typed.id }, walletTyped: true })
    expect(pairOf(list, b)).toMatchObject({ transaction: { id: t14.id }, walletTyped: false, wallet: false })
  })

  it('DOK-1: gdy operacji jest mniej niż wpisów, wpis bez pary to ten, którego nikt nie może zastąpić', () => {
    // Both want 14.10 only: one pair – the earlier entry keeps it (date, then id), the other one waits / Portfel XTB.
    const a = entry('2026-10-13', zl(500))
    const b = entry('2026-10-15', zl(500))
    const t14 = tx('2026-10-14', zl(500))
    const list = deliveries(input([b, a], [t14]))
    expect(pairOf(list, a)?.transaction?.id).toBe(t14.id)
    expect(pairOf(list, b)).toMatchObject({ transaction: null })
  })
})
