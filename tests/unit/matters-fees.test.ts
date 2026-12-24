import { describe, expect, it } from 'vitest'
import { lateFees } from '@shared/calc/briefing'
import { cargoStatuses, feesToPay, type CargoInput } from '@shared/calc/cargoStatus'
import { containerSchema, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Container, type Transaction } from '@shared/schema'

/**
 * k10: how the list of matters closes a fee's overdue dues – „Zapłacone dziś” pays them all at once (a payment for each,
 * the oldest due first), and an expense of the fee's amount linked to nothing is linked instead of a second payment. What
 * the row promises is what the fees' state (`cargoStatuses`) shows after the write.
 */
const zl = (v: number) => Math.round(v * 100)
const AT = '2026-05-01T08:00:00.000Z'
let seq = 0
const nextId = () => `01KAK10FEE0000000000${String(++seq).padStart(6, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const START = '2026-05-01'
const TODAY = '2026-12-23'
const container = (over: Partial<Container>): Container => containerSchema.parse({ ...base(), name: 'Telefon', amount: zl(45), dueMonth: '2026-05', dueDay: 15, accountId: MBANK_ACCOUNT_ID, ...over })
const op = (over: Partial<Transaction>): Transaction => transactionSchema.parse({ ...base(), date: TODAY, accountId: MBANK_ACCOUNT_ID, amount: -zl(45), kind: 'expense', ...over })
const pay = (c: Container, date: string, amount = c.amount) => op({ date, amount: -amount, containerId: c.id })
const paidTo = (c: Container, last: string) => ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'].filter((m) => m <= last).map((m) => pay(c, `${m}-${String(c.dueDay).padStart(2, '0')}`))
const input = (containers: Container[], transactions: Transaction[], over: Partial<CargoInput> = {}): CargoInput => ({ containers, transactions, today: TODAY, coveredTo: {}, start: START, ...over })
const late = (o: CargoInput) => lateFees(cargoStatuses(o))
const plan = (o: CargoInput) => feesToPay(late(o), o)

describe('k10: „Zapłacone dziś” zamyka wszystkie terminy po terminie', () => {
  it('Telefon bez listopada i grudnia: dwie płatności po 45 zł, najstarszy termin pierwszy; po zapisie nic nie zostaje', () => {
    const c = container({})
    const before = input([c], paidTo(c, '2026-10'))
    expect(late(before).map((f) => f.dues.map((d) => d.due))).toEqual([['2026-11-15', '2026-12-15']])
    const p = plan(before).get(c.id)!
    expect(p.today).toEqual([
      { due: '2026-11-15', amount: zl(45) },
      { due: '2026-12-15', amount: zl(45) }
    ])
    const after = input([c], [...before.transactions, ...p.today!.map((x) => op({ date: TODAY, amount: -x.amount, containerId: c.id }))])
    expect(late(after)).toEqual([])
    // One payment alone would leave the older due – as in Ładownia before.
    expect(late(input([c], [...before.transactions, pay(c, TODAY)])).map((f) => f.dues.map((d) => d.due))).toEqual([['2026-11-15']])
  })

  it('cztery terminy opłaty z inną kwotą po podwyżce: każdy dostaje swoją kwotę', () => {
    const c = container({ amount: zl(50), past: [{ until: '2026-10', amount: zl(45) }] as never })
    const before = input([c], paidTo(c, '2026-08'))
    const dues = late(before)[0]!.dues
    const p = plan(before).get(c.id)!
    expect(p.today!.map((x) => [x.due, x.amount])).toEqual(dues.map((d) => [d.due, d.amount]))
    const after = input([c], [...before.transactions, ...p.today!.map((x) => op({ date: TODAY, amount: -x.amount, containerId: c.id }))])
    expect(late(after)).toEqual([])
  })

  it('zaległy listopad, a termin grudnia minął i czeka na plik z banku: płatność dziś zapłaciłaby grudzień – nie jest proponowana', () => {
    const c = container({ dueDay: 22 })
    // The bank's file reaches the 21st: December's due of the 22nd waits for the next one.
    const o = input([c], paidTo(c, '2026-10'), { coveredTo: { [MBANK_ACCOUNT_ID]: '2026-12-21' } })
    expect(late(o).map((f) => f.dues.map((d) => d.due))).toEqual([['2026-11-22']])
    expect(plan(o).get(c.id)!.today).toBeNull()
  })

  it('opłata zakończona w grudniu, bez płatności: do jej dnia w styczniu płatność dziś jest spóźnionym grudniem, potem już nie', () => {
    const c = container({ dueDay: 10, until: '2026-12' })
    const o = (today: string) => input([c], paidTo(c, '2026-10'), { today })
    for (const today of ['2027-01-01', '2027-01-03', '2027-01-09']) {
      expect(late(o(today)).map((f) => f.dues.map((d) => d.due))).toEqual([['2026-11-10', '2026-12-10']])
      const p = plan(o(today)).get(c.id)!
      expect(p.today!.map((x) => x.due)).toEqual(['2026-11-10', '2026-12-10'])
      expect(late(input([c], [...o(today).transactions, ...p.today!.map((x) => op({ date: today, amount: -x.amount, containerId: c.id }))], { today }))).toEqual([])
    }
    for (const today of ['2027-01-10', '2027-01-24']) {
      expect(late(o(today)).map((f) => f.dues.map((d) => d.due))).toEqual([['2026-11-10', '2026-12-10']])
      expect(plan(o(today)).get(c.id)!.today).toBeNull()
    }
  })

  it('bez zaległych opłat nie czyta operacji wcale', () => {
    const c = container({})
    const guarded = new Proxy([] as Transaction[], { get: () => { throw new Error('czytane') } })
    expect(feesToPay([], { ...input([c], []), transactions: guarded }).size).toBe(0)
  })
})

describe('k10: niepołączony wydatek o tej samej kwocie w oknie terminu – połączyć zamiast płacić drugi raz', () => {
  it('ta sama kwota pod inną nazwą: znaleziony, a połączony zamyka termin', () => {
    const c = container({})
    const bank = op({ date: '2026-12-16', counterparty: 'P4 SP Z O O', amount: -zl(45) })
    const o = input([c], [...paidTo(c, '2026-11'), bank])
    expect(plan(o).get(c.id)!.found).toEqual([{ due: '2026-12-15', id: bank.id, date: '2026-12-16', accountId: MBANK_ACCOUNT_ID, name: 'P4 SP Z O O' }])
    const after = input([c], [...paidTo(c, '2026-11'), { ...bank, containerId: c.id }])
    expect(late(after)).toEqual([])
  })

  it('inna kwota, połączony z inną opłatą, paragon z liniami, zakup za domownika, po dziś i sprzed okna – nie', () => {
    const c = container({})
    const other = container({ name: 'Internet', amount: zl(45), dueDay: 28 })
    const none = [
      op({ date: '2026-12-16', amount: -zl(44.99) }),
      op({ date: '2026-12-16', containerId: other.id }),
      op({ date: '2026-12-16', refundable: true }),
      op({ date: '2026-12-16', splits: [{ id: nextId(), amount: -zl(20), categoryId: null }, { id: nextId(), amount: -zl(25), categoryId: null }] as never }),
      op({ date: '2026-12-24' }),
      op({ date: '2026-11-30' }),
      op({ date: '2026-12-16', kind: 'transfer' })
    ]
    const o = input([c, other], [...paidTo(c, '2026-11'), ...paidTo(other, '2026-11'), ...none])
    expect(late(o).map((f) => f.name)).toEqual(['Telefon'])
    expect(plan(o).get(c.id)!.found).toEqual([])
  })

  it('płatność opłaty usuniętej ze stałych kosztów jest wolna', () => {
    const c = container({})
    const bank = op({ date: '2026-12-16', containerId: nextId() })
    expect(plan(input([c], [...paidTo(c, '2026-11'), bank])).get(c.id)!.found.map((x) => x.id)).toEqual([bank.id])
  })

  it('kilka takich wydatków: najpierw bez kategorii albo z kategorią opłaty, potem najbliższy terminu; każdy tylko raz', () => {
    const cat = nextId()
    const shop = nextId()
    const c = container({ categoryId: cat })
    const near = op({ date: '2026-12-15', categoryId: shop, counterparty: 'Lidl' })
    const own = op({ date: '2026-12-20', categoryId: cat, counterparty: 'Play' })
    expect(plan(input([c], [...paidTo(c, '2026-11'), near, own])).get(c.id)!.found.map((x) => x.name)).toEqual(['Play'])
    // Two dues, two payments of another name: each due its own.
    const nov = op({ date: '2026-11-17', counterparty: 'P4' })
    const dec = op({ date: '2026-12-17', counterparty: 'P4' })
    expect(plan(input([c], [...paidTo(c, '2026-10'), dec, nov])).get(c.id)!.found.map((x) => [x.due, x.id])).toEqual([
      ['2026-11-15', nov.id],
      ['2026-12-15', dec.id]
    ])
  })

  it('odbiorca, o którym przy imporcie padło „Nie” (to nie ta opłata), nie wraca z pytaniem – inny nadal', () => {
    const c = container({})
    const said = op({ date: '2026-12-15', counterparty: 'Karnet', bank: { key: 'k1', description: 'CALYPSO  WARSZAWA', counterparty: 'CALYPSO', operation: 'ZAKUP PRZY UŻYCIU KARTY', importedAt: AT } as never })
    const other = op({ date: '2026-12-20', counterparty: 'P4' })
    const o = input([c], [...paidTo(c, '2026-11'), said, other], { coveredTo: { [MBANK_ACCOUNT_ID]: TODAY } })
    // By the bank's name, whatever the operation is called now.
    const refused = (id: string, payee: string) => id === c.id && payee === 'CALYPSO'
    expect(plan(o).get(c.id)!.found.map((x) => x.id)).toEqual([said.id])
    expect(feesToPay(late(o), { ...o, refused }).get(c.id)!.found.map((x) => x.id)).toEqual([other.id])
  })

  it('dwie opłaty tej samej kwoty nie dostają jednego wydatku', () => {
    const a = container({ name: 'A' })
    const b = container({ name: 'B' })
    const bank = op({ date: '2026-12-16' })
    const p = plan(input([a, b], [...paidTo(a, '2026-11'), ...paidTo(b, '2026-11'), bank]))
    expect([...p.values()].map((x) => x.found.length)).toEqual([1, 0])
  })
})
