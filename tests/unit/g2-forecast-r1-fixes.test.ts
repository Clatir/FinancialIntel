/**
 * Przegląd R1 grupy 2 (przegląd poprawności 22.12.2026 – PLN-1, WAR-1/KRE-2):
 * 1. a loan given's repayment written ahead is no item of the Radar (PLN-1), yet it comes back to the shields on its day
 *    (the engine's, T70) – „osłony po” see it as they saw the installment before; a taken loan's installment never moved
 *    the shields' line (the payments come from the salary) – written ahead or not, the line is the same;
 * 2. a loan of a later day is no debt nor receivable yet (D72 – as the range of a month's end, `cushionTrend`, and the net
 *    worth count it): the engine on a day before it – one closed later too (WAR-1 counts a loan closed from its day).
 */
import { describe, expect, it } from 'vitest'
import { course, courseInputOf } from '@shared/calc/course'
import { warsawEndOf } from '@shared/calc/dates'
import { computeFleet, rangeMonths, type FleetInput } from '@shared/calc/fleet'
import { loanStates } from '@shared/calc/loans'
import { radar, type RadarItem } from '@shared/calc/radar'
import { createDefaultSettings } from '@shared/defaults'
import { balanceSchema, defaultCategoryId, loanSchema, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type Loan, type Settings, type Transaction } from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01KG2R1000000000000000${String(++seq).padStart(4, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const money = (g: number) => `${(g / 100).toFixed(2)} zł`
const TODAY = '2026-12-22'

describe('1: spłata pożyczki udzielonej wpisana z wyprzedzeniem w linii osłon Radaru', () => {
  const loanOf = (direction: 'given' | 'taken'): Loan =>
    loanSchema.parse({
      ...base(),
      name: direction === 'given' ? 'Dla Jana' : 'Kredyt',
      direction,
      counterparty: 'Jan',
      amount: zl(1000),
      date: '2026-11-10',
      accountId: MBANK_ACCOUNT_ID,
      schedule: [
        { id: nextId(), date: '2027-01-10', amount: zl(500) },
        { id: nextId(), date: '2027-02-10', amount: zl(500) }
      ]
    })
  const op = (l: Loan, date: string, amount: number): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, kind: 'loan', amount, loanId: l.id })
  // The salary of 1 000 zł from the shields on each 1st – the line's other events.
  const plans = [monthPlanSchema.parse({ ...base(), month: '2027-01', salary: zl(1000), envelopes: {} })]
  const layers = { shields: zl(10000), hull: 0, goals: [], targets: { shields: null, hull: null } }
  const lineOf = (l: Loan, txs: Transaction[]): RadarItem[] => radar({ today: TODAY, plans, containers: [], tanks: [], loans: loanStates([l], txs, [], TODAY), money, layers })
  const after = (items: RadarItem[], kind: RadarItem['kind'], date: string) => items.find((i) => i.kind === kind && i.date === date)?.shieldsAfter

  it('„Dla Jana”: spłata 10.01 wpisana z góry (+500 zł) – osłony po od 10.01 jak przy racie z harmonogramu, raz', () => {
    const jan = loanOf('given')
    const items = lineOf(jan, [op(jan, '2026-11-10', -zl(1000)), op(jan, '2027-01-10', zl(500))])
    // No item of the repayment written ahead (PLN-1); February's still one.
    expect(items.filter((i) => i.ref === jan.id).map((i) => i.date)).toEqual(['2027-02-10'])
    // 01.01: 10 000 − 1 000; 10.01: + 500 (written ahead); 01.02: − 1 000; 10.02: + 500; 01.03: − 1 000.
    expect(after(items, 'salary', '2027-01-01')).toBe(zl(9000))
    expect(after(items, 'salary', '2027-02-01')).toBe(zl(8500))
    expect(after(items, 'repayment', '2027-02-10')).toBe(zl(9000))
    expect(after(items, 'salary', '2027-03-01')).toBe(zl(8000))
    // The same line as with the repayment only scheduled (an item on 10.01): the money comes back on its day either way.
    const scheduled = lineOf(jan, [op(jan, '2026-11-10', -zl(1000))])
    for (const date of ['2027-01-01', '2027-02-01', '2027-03-01']) expect(after(items, 'salary', date), date).toBe(after(scheduled, 'salary', date))
  })

  it('wpisana z góry na inny dzień niż rata (05.01 za ratę 10.01) – osłony rosną w dniu operacji', () => {
    const jan = loanOf('given')
    const items = lineOf(jan, [op(jan, '2026-11-10', -zl(1000)), op(jan, '2027-01-05', zl(500))])
    expect(items.filter((i) => i.ref === jan.id).map((i) => i.date)).toEqual(['2027-02-10'])
    expect(after(items, 'salary', '2027-02-01')).toBe(zl(8500))
  })

  it('pożyczka wzięta: rata nigdy nie ruszała linii osłon – wpisana z góry albo nie, linia ta sama', () => {
    const loan = loanOf('taken')
    const written = lineOf(loan, [op(loan, '2026-11-10', zl(1000)), op(loan, '2027-01-10', -zl(500))])
    const plain = lineOf(loan, [op(loan, '2026-11-10', zl(1000))])
    const salaries = (items: RadarItem[]) => items.filter((i) => i.kind === 'salary').map((i) => [i.date, i.shieldsAfter])
    expect(salaries(written)).toEqual(salaries(plain))
    expect(salaries(written)).toEqual([
      ['2027-01-01', zl(9000)],
      ['2027-02-01', zl(8000)],
      ['2027-03-01', zl(7000)]
    ])
  })
})

describe('2: pożyczka z późniejszym dniem nie jest jeszcze długiem ani należnością – silnik na dzień sprzed niej (D72)', () => {
  const FOOD = defaultCategoryId(1)
  const s0 = createDefaultSettings(AT).settings
  const settings: Settings = { ...s0, budget: { ...s0.budget, start: '2026-01-01' }, layers: { ...s0.layers, assumedCosts: zl(3000) } }
  const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount, ...over })
  // Taken on 01.09.2026 (6 000 zł), repaid on 10.11, closed on 15.11; lent 2 000 zł on 01.09 to Jan, still open. Today 22.12.
  const taken = loanSchema.parse({ ...base(), name: 'Kredyt', direction: 'taken', amount: zl(6000), date: '2026-09-01', schedule: [], closedAt: '2026-11-15T10:00:00.000Z' })
  const lent = loanSchema.parse({ ...base(), name: 'Dla Jana', direction: 'given', counterparty: 'Jan', amount: zl(2000), date: '2026-09-01', schedule: [], closedAt: null })
  const months = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']
  const input: FleetInput = {
    settings,
    balances: [balanceSchema.parse({ ...base(), date: '2026-01-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(20000) })],
    months: [monthPlanSchema.parse({ ...base(), month: '2026-01', salary: zl(3000), envelopes: {} })],
    loans: [taken, lent],
    transactions: [
      ...months.flatMap((m) => [tx(`${m}-10`, zl(4000), { kind: 'income', categoryId: null }), tx(`${m}-12`, -zl(3000), { categoryId: FOOD })]),
      tx('2026-09-01', zl(6000), { kind: 'loan', loanId: taken.id, categoryId: null }),
      tx('2026-09-01', -zl(2000), { kind: 'loan', loanId: lent.id, categoryId: null }),
      tx('2026-11-10', -zl(6000), { kind: 'loan', loanId: taken.id, categoryId: null })
    ],
    now: `${TODAY}T12:00:00+01:00`
  }
  const at = (date: string) => computeFleet({ ...input, now: warsawEndOf(date).toISOString() })

  it('30.06 (przed wzięciem obu): dług 0, bez należności z pożyczki – zasięg jak ścieżka logu', () => {
    const f = at('2026-06-30')
    expect(f.debt).toBe(0)
    expect(f.receivables.loans).toEqual({})
    expect(f.range).toBeCloseTo(rangeMonths(f.shields.amount, f.hull.amount, f.costs.average, 0)!, 10)
  })

  it('30.09 (obie otwarte): dług 6 000 zł, należność 2 000 zł; dziś (wzięta zamknięta): dług 0, należność zostaje', () => {
    const sep = at('2026-09-30')
    expect(sep.debt).toBe(zl(6000))
    expect(sep.receivables.loans).toEqual({ [lent.id]: zl(2000) })
    const now = computeFleet(input)
    expect(now.debt).toBe(0)
    expect(now.receivables.loans).toEqual({ [lent.id]: zl(2000) })
  })

  it('kurs: rata pożyczki z późniejszym dniem nie zmniejsza długu innej pożyczki (raty tych samych pożyczek co dług)', () => {
    // Today: a loan taken on 01.12 (2 400 zł, 1 200 zł on 15.01 and 15.02) and one written for 01.02.2027 (3 000 zł,
    // 1 000 zł on 01.03, 01.04, 01.05) – the course's debt is the first one's, its installments the first one's only.
    const now = loanSchema.parse({ ...base(), name: 'Teraz', direction: 'taken', amount: zl(2400), date: '2026-12-01', schedule: [{ id: nextId(), date: '2027-01-15', amount: zl(1200) }, { id: nextId(), date: '2027-02-15', amount: zl(1200) }] })
    const later = loanSchema.parse({ ...base(), name: 'Później', direction: 'taken', amount: zl(3000), date: '2027-02-01', schedule: ['2027-03-01', '2027-04-01', '2027-05-01'].map((date) => ({ id: nextId(), date, amount: zl(1000) })) })
    const transactions = [...input.transactions, tx('2026-12-01', zl(2400), { kind: 'loan', loanId: now.id, categoryId: null })]
    const f = computeFleet({ ...input, loans: [now, later], transactions })
    expect(f.debt).toBe(zl(2400))
    const c = courseInputOf(f, { settings, plans: input.months ?? [], goals: [], scheduled: [], transactions })!
    expect(c.debt).toBe(zl(2400))
    expect(c.installments).toEqual([
      { month: '2027-01', amount: zl(1200) },
      { month: '2027-02', amount: zl(1200) }
    ])
    // March: the first loan is paid off – no debt; „Później”'s installments never take a debt they are not in.
    const march = course(c, 'noXtb').months.find((m) => m.month === '2027-03')!
    expect(march.range).toBeCloseTo(rangeMonths(march.shields, march.hull, c.costs, 0)!, 10)
  })
})
