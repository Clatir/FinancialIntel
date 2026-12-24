import { describe, expect, it } from 'vitest'
import { lateFees } from '@shared/calc/briefing'
import { cargoStatuses, feeDayOf, feesToPay, paidDuesOf, paymentsIndex, type CargoInput } from '@shared/calc/cargoStatus'
import { addDays } from '@shared/calc/dates'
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

/** The dues of the fee paid (their months) as its state counts them: its payment day from its payments too. */
const paidMonths = (c: Container, o: CargoInput) => {
  const linked = (paymentsIndex(o.transactions).byContainer.get(c.id) ?? []).filter((p) => p.date <= o.today)
  const month = o.today.slice(0, 7)
  return paidDuesOf(c, linked, feeDayOf(c, linked, month), { start: o.start ?? null, month })
}
/** The state once „Połącz” wrote what the row shows. */
const linkedIn = (c: Container, o: CargoInput, ids: readonly string[]): CargoInput => ({ ...o, transactions: o.transactions.map((t) => (ids.includes(t.id) ? { ...t, containerId: c.id } : t)) })
const shown = (o: CargoInput) => cargoStatuses(o).map((s) => `${s.due} ${s.state}`)

describe('połączony wydatek zmienia dzień płatności opłaty – proponowany jest tylko ten, którego termin zostaje zapłacony', () => {
  const rent = (over: Partial<Container> = {}) => container({ name: 'Czynsz', amount: zl(850), dueMonth: '2026-10', dueDay: 25, ...over })
  const cost = (date: string) => op({ date, amount: -zl(850), counterparty: 'WSPÓLNOTA' })

  it('opłata 25. dnia, wydatki z 3.11 i 27.11: ten z 3.11 zostawiłby październik zaległy, a zapłacił grudzień', () => {
    const c = rent()
    const [a, b] = [cost('2026-11-03'), cost('2026-11-27')]
    const o = input([c], [a, b], { start: '2026-10-01', today: '2026-12-10' })
    expect(shown(o)).toEqual(['2026-10-25 overdue', '2026-11-25 overdue', '2026-12-25 waiting'])
    // Both linked, the fee is paid on the 3rd: what the row must never promise.
    expect(shown(linkedIn(c, o, [a.id, b.id]))).toEqual(['2026-10-03 overdue', '2026-12-03 paid'])
    const p = plan(o).get(c.id)!
    expect(p.found.map((x) => [x.due, x.date])).toEqual([['2026-11-25', '2026-11-27']])
    expect(shown(linkedIn(c, o, p.found.map((x) => x.id)))).toEqual(['2026-10-27 overdue', '2026-12-27 waiting'])
  })

  it('termin zapłacony wcześniej nie otwiera się przez połączenie – takiego wydatku wiersz nie podaje', () => {
    const c = rent({ dueMonth: '2026-08', dueDay: 14 })
    const linked = ['2026-08-16', '2026-11-12', '2026-12-12'].map((d) => pay(c, d))
    const sep = cost('2026-09-15')
    const o = input([c], [...linked, sep], { start: '2026-08-01', today: '2026-12-20' })
    expect(late(o)[0]!.dues.map((d) => d.due)).toEqual(['2026-09-12', '2026-10-12'])
    // With it the fee is paid on the 15th: the payment of 12.11 becomes October's, the one of 12.12 November's.
    expect(late(linkedIn(c, o, [sep.id]))[0]!.dues.map((d) => d.due)).toEqual(['2026-12-15'])
    expect(plan(o).get(c.id)!.found).toEqual([])
  })

  it('wydatki, które razem płacą swoje terminy, są podane razem, choć pierwszy sam przesunąłby dzień', () => {
    const c = rent({ dueMonth: '2026-09' })
    const [oct, nov] = [cost('2026-11-03'), cost('2026-11-27')]
    const o = input([c], [pay(c, '2026-09-25'), oct, nov], { start: '2026-09-01', today: '2026-12-10' })
    expect(paidMonths(c, linkedIn(c, o, [oct.id]))).not.toContain('2026-10')
    const p = plan(o).get(c.id)!
    expect(p.found.map((x) => [x.due, x.date])).toEqual([
      ['2026-10-25', '2026-11-03'],
      ['2026-11-25', '2026-11-27']
    ])
    expect(shown(linkedIn(c, o, p.found.map((x) => x.id)))).toEqual(['2026-12-25 waiting'])
  })

  it('„Zapłacone dziś” nie zmienia dnia płatności: oba terminy zapłacone, grudzień dalej czeka', () => {
    const c = rent()
    const o = input([c], [cost('2026-11-03'), cost('2026-11-27')], { start: '2026-10-01', today: '2026-12-10' })
    const p = plan(o).get(c.id)!
    expect(p.today).toEqual([
      { due: '2026-10-25', amount: zl(850) },
      { due: '2026-11-25', amount: zl(850) }
    ])
    expect(shown({ ...o, transactions: [...o.transactions, ...p.today!.map((x) => op({ date: o.today, amount: -x.amount, containerId: c.id }))] })).toEqual(['2026-12-25 waiting'])
  })

  it('losowe opłaty: „Połącz” płaci dokładnie podane terminy, „Zapłacone dziś” wszystkie zaległe – żaden inny się nie zmienia', () => {
    let x = 20261224
    const rnd = (n: number) => Math.floor(((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648) * n)
    const start = '2026-08-01'
    let [found, moved, today] = [0, 0, 0]
    for (let n = 0; n < 500; n++) {
      const now = addDays('2026-10-01', rnd(100))
      const days = (count: number) => Array.from({ length: count }, () => addDays(start, rnd(150))).filter((d) => d <= now)
      const c = rent({ dueMonth: '2026-08', dueDay: 1 + rnd(28) })
      const o = input([c], [...days(rnd(4)).map((d) => pay(c, d)), ...days(1 + rnd(4)).map(cost)], { start, today: now })
      const p = plan(o).get(c.id)
      if (!p) continue
      const before = paidMonths(c, o)
      // A second payment of one due may pay another one in windows moved: it is money of its own.
      const spare = o.transactions.filter((t) => t.containerId).length - before.size
      if (p.found.length) {
        const then = linkedIn(c, o, p.found.map((f) => f.id))
        const after = paidMonths(c, then)
        found++
        if (feeDayOf(c, paymentsIndex(then.transactions).byContainer.get(c.id)!, now.slice(0, 7)) !== feeDayOf(c, paymentsIndex(o.transactions).byContainer.get(c.id) ?? [], now.slice(0, 7))) moved++
        expect([...after]).toEqual(expect.arrayContaining([...before, ...p.found.map((f) => f.due.slice(0, 7))]))
        expect(after.size - before.size - p.found.length).toBeLessThanOrEqual(spare)
      }
      if (p.today) {
        today++
        const then = { ...o, transactions: [...o.transactions, ...p.today.map((d) => op({ date: now, amount: -d.amount, containerId: c.id }))] }
        expect(late(then)).toEqual([])
        expect([...paidMonths(c, then)].sort()).toEqual([...before, ...p.today.map((d) => d.due.slice(0, 7))].sort())
      }
    }
    // The cases it is about are really there.
    expect(Math.min(found, moved, today)).toBeGreaterThan(100)
  })
})
