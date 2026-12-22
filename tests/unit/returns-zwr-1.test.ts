/**
 * ZWR-1 = E2-6 (review after 1.24.0, confirmed again 22.12.2026): a purchase whose return was closed by hand („Zamknij” –
 * the money came another way, or it will not) still took the refund of a later purchase of the same brand – that one
 * stayed „waiting”, then „late” (the briefing: „zwrot nie dotarł”, though it did). A closed purchase awaits nothing: the
 * open ones take the money first, a closed one only what is left (still „arrived” when its money comes after all).
 */
import { describe, expect, it } from 'vitest'
import { awaitedReturns, onTheWay } from '@shared/calc/returns'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Transaction } from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K9ZWR1000000000000000${String(++seq).padStart(3, '0')}`
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT, date, accountId: MBANK_ACCOUNT_ID, amount, counterparty: 'ALLEGRO', ...over })
const purchase = (date: string, until: string, closedAt: string | null = null) => tx(date, -zl(249), { awaitReturn: { amount: zl(249), until, closedAt } })
const view = (list: ReturnType<typeof awaitedReturns>) => list.map((r) => [r.tx.id, r.state, r.refund?.id ?? null])

describe('ZWR-1 (E2-6): zakup zamknięty ręcznie nie zabiera zwrotu późniejszemu zakupowi tej samej marki', () => {
  // A – ALLEGRO 249 zł of 01.10, closed by hand on 05.10; B – ALLEGRO 249 zł of 10.10, awaited until 24.10; the money
  // back of 249 zł comes on 15.10 – it is B's.
  const a = purchase('2026-10-01', '2026-10-15', '2026-10-05T10:00:00.000Z')
  const b = purchase('2026-10-10', '2026-10-24')
  const refund = tx('2026-10-15', zl(249), { kind: 'expense' })

  it('zwrot z 15.10 jest zwrotem B (przyszedł), A zostaje zamknięty; nic nie jest po terminie', () => {
    const list = awaitedReturns([a, b, refund], '2026-10-30')
    // The list in the purchases' order (day), as before.
    expect(view(list)).toEqual([
      [a.id, 'closed', null],
      [b.id, 'arrived', refund.id]
    ])
    expect(onTheWay(list)).toEqual([])
    // Whatever the list's order.
    expect(view(awaitedReturns([refund, b, a], '2026-10-30'))).toEqual(view(list))
  })

  it('zamknięty dostaje tylko pieniądze, których nie bierze żaden otwarty – sam albo z drugim zwrotem: przyszedł', () => {
    // Alone (sensors: closed, its money came after all) – arrived.
    expect(view(awaitedReturns([a, refund], '2026-10-30'))).toEqual([[a.id, 'arrived', refund.id]])
    // Two money backs: B takes one, A the other.
    const second = tx('2026-10-20', zl(249), { kind: 'income' })
    const list = awaitedReturns([a, b, refund, second], '2026-10-30')
    expect(list.map((r) => r.state)).toEqual(['arrived', 'arrived'])
    expect(new Set(list.map((r) => r.refund?.id))).toEqual(new Set([refund.id, second.id]))
    // Money before B's day fits only A: A takes it, B waits (still before its day).
    const early = tx('2026-10-08', zl(249), { kind: 'income' })
    expect(view(awaitedReturns([a, b, early], '2026-10-20'))).toEqual([
      [a.id, 'arrived', early.id],
      [b.id, 'waiting', null]
    ])
  })

  it('otwarte parują się tak, jakby zamkniętego nie było: remis W-H2 nie liczy wpływu, który pasuje tylko zamkniętemu (przegląd R1)', () => {
    // C closed (01.10, awaits 220 zł); O1 open (02.10, 249 zł until 16.10); O2 open (05.10, 270 zł until 19.10). Money back
    // 220 zł 03.10, 259 zł 06.10, 239 zł 07.10. O1: 259 and 239 are as close; only 259 fits O2 – O1 takes 239 (T892), as
    // without C. Counting C as a later purchase made both „wanted” – O1 took 259 by its earlier day, O2 turned „late”.
    const c = tx('2026-10-01', -zl(220), { awaitReturn: { amount: zl(220), until: '2026-10-15', closedAt: '2026-10-04T10:00:00.000Z' } })
    const o1 = tx('2026-10-02', -zl(249), { awaitReturn: { amount: zl(249), until: '2026-10-16', closedAt: null } })
    const o2 = tx('2026-10-05', -zl(270), { awaitReturn: { amount: zl(270), until: '2026-10-19', closedAt: null } })
    const m220 = tx('2026-10-03', zl(220), { kind: 'income' })
    const m259 = tx('2026-10-06', zl(259), { kind: 'income' })
    const m239 = tx('2026-10-07', zl(239), { kind: 'income' })
    const list = awaitedReturns([c, o1, o2, m220, m259, m239], '2026-10-25')
    expect(view(list)).toEqual([
      [c.id, 'arrived', m220.id],
      [o1.id, 'arrived', m239.id],
      [o2.id, 'arrived', m259.id]
    ])
    // The open ones exactly as without the closed purchase.
    expect(view(awaitedReturns([o1, o2, m220, m259, m239], '2026-10-25'))).toEqual(view(list).slice(1))
  })

  it('otwarty zakup wcześniejszy niż zamknięty bierze zwrot jak dotąd (najwcześniejszy otwarty pierwszy)', () => {
    const open = purchase('2026-10-01', '2026-10-15')
    const closed = purchase('2026-10-10', '2026-10-24', '2026-10-12T10:00:00.000Z')
    expect(view(awaitedReturns([closed, open, refund], '2026-10-30'))).toEqual([
      [open.id, 'arrived', refund.id],
      [closed.id, 'closed', null]
    ])
  })
})
