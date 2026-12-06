/**
 * G3 (T650–T651 – E2-2 of the review after 1.24.0): a taken loan's installment paid as a line of a split expense (N-PC-13:
 * the line has the loan's container). The loan's state reads the lines as the cargo does (`paymentsIndex`, T393): the
 * line's money – not 0, nor the whole operation when a line has another container. The course's share of the average
 * costs the loans' containers are (`loanCosts` – `containerCostsByMonth`) reads the same lines – else the course pays the
 * installment twice. The layers do not change: the engine read the lines before (the review's probes, W4).
 */
import { describe, expect, it } from 'vitest'
import { briefing } from '@shared/calc/briefing'
import { paymentsIndex } from '@shared/calc/cargoStatus'
import { course, courseIncome, courseInputOf, loanFlowsOf } from '@shared/calc/course'
import { computeFleet, layersSum, type FleetState } from '@shared/calc/fleet'
import { debtOf, loanState, loanStates } from '@shared/calc/loans'
import { netAdjustments } from '@shared/calc/netWorth'
import { sum } from '@shared/calc/operations'
import { containerCostsByMonth, costsByMonth } from '@shared/calc/plan'
import { createDefaultSettings } from '@shared/defaults'
import {
  balanceSchema,
  containerSchema,
  defaultCategoryId,
  loanSchema,
  MBANK_ACCOUNT_ID,
  monthPlanSchema,
  SCHEMA_VERSION,
  transactionSchema,
  type Container,
  type Loan,
  type Settings,
  type Transaction
} from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K9G3E200000000000000${String(++seq).padStart(4, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const tx = (date: string, amount: number, over: Partial<Transaction> = {}): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount, ...over })
const line = (amount: number, over: Record<string, unknown> = {}) => ({ id: nextId(), amount, categoryId: null, refundable: false, memberId: null, advance: false, note: '', ...over })
const FOOD = defaultCategoryId(1)
const FEES = defaultCategoryId(2)
const GOAL = nextId()

// The review's example (E2-2): 1 200 zł borrowed, 2 installments of 620 zł (10.10, 10.11), the container „Rata”.
const taken = (over: Partial<Loan> = {}): Loan =>
  loanSchema.parse({ ...base(), name: 'Pożyczka', direction: 'taken', amount: zl(1200), date: '2026-09-01', schedule: [{ id: nextId(), date: '2026-10-10', amount: zl(620) }, { id: nextId(), date: '2026-11-10', amount: zl(620) }], ...over })
const rataOf = (l: Loan): Container =>
  containerSchema.parse({ ...base(), name: 'Rata', type: 'installment', amount: zl(620), dueMonth: '2026-10', dueDay: 10, from: '2026-10', until: '2026-11', loanId: l.id })
const internet = (): Container => containerSchema.parse({ ...base(), name: 'Internet', type: 'fixed', amount: zl(80), dueMonth: '2026-10', dueDay: 10 })

describe('E2-2 (T650): rata pożyczki wziętej linią podzielonego wydatku – stan pożyczki czyta linie jak Ładownia', () => {
  const l = taken()
  const c = rataOf(l)
  const other = internet()
  const TODAY = '2026-10-20'

  it('kontrola: cała operacja z kontenerem pożyczki – rata spłacona', () => {
    const whole = tx('2026-10-10', -zl(620), { containerId: c.id })
    expect(loanState(l, [whole], [c], TODAY)).toMatchObject({ paid: zl(620), open: zl(620), overdue: null, next: { date: '2026-11-10', amount: zl(620) } })
  })

  it('A: przelew 700 zł = linia 620 zł z kontenerem pożyczki + linia 80 zł prowizji – pożyczka dostaje 620 zł, bez zaległej raty', () => {
    const t = tx('2026-10-10', -zl(700), { categoryId: FEES, splits: [line(-zl(620), { containerId: c.id }), line(-zl(80), { categoryId: FEES })] })
    // The cargo's one rule (T393) sees the installment on its line – the loan the same.
    expect(paymentsIndex([t]).byContainer.get(c.id)?.map((p) => p.amount)).toEqual([zl(620)])
    expect(loanState(l, [t], [c], TODAY)).toMatchObject({ paid: zl(620), open: zl(620), overdue: null, next: { date: '2026-11-10', amount: zl(620) } })
    expect(debtOf(loanStates([l], [t], [c], TODAY))).toBe(zl(620))
  })

  it('B: operacja z kontenerem pożyczki, linia 80 zł z innym kontenerem – pożyczka dostaje 620 zł, nie 700 zł', () => {
    const t = tx('2026-10-10', -zl(700), { containerId: c.id, splits: [line(-zl(620)), line(-zl(80), { containerId: other.id })] })
    const idx = paymentsIndex([t]).byContainer
    expect([idx.get(c.id)?.map((p) => p.amount), idx.get(other.id)?.map((p) => p.amount)]).toEqual([[zl(620)], [zl(80)]])
    expect(loanState(l, [t], [c, other], TODAY)).toMatchObject({ paid: zl(620), open: zl(620), next: { date: '2026-11-10', amount: zl(620) } })
  })

  it('jedna reguła z Ładownią (T393): spłacone = płatności kontenera w `paymentsIndex` do dziś – linie, zwrot w linii, cel, do zwrotu; zwrot, inny rodzaj i przyszłe nie', () => {
    const txs = [
      // The whole operation: 100.
      tx('2026-10-01', -zl(100), { containerId: c.id }),
      // A line with the loan's container: 120 (not 0).
      tx('2026-10-02', -zl(150), { splits: [line(-zl(120), { containerId: c.id }), line(-zl(30))] }),
      // The operation's container inherited by a line, another line with another container: 170 (not 200).
      tx('2026-10-03', -zl(200), { containerId: c.id, splits: [line(-zl(170)), line(-zl(30), { containerId: other.id })] }),
      // A refund line of the same container: one payment of the operation – their sum, 90.
      tx('2026-10-04', -zl(90), { splits: [line(-zl(100), { containerId: c.id }), line(zl(10), { containerId: c.id })] }),
      // A line from a goal's money and one a household member finances pay the installment too (the bill is paid): 50 + 40.
      tx('2026-10-05', -zl(50), { splits: [line(-zl(50), { containerId: c.id, goalId: GOAL })] }),
      tx('2026-10-06', -zl(40), { splits: [line(-zl(40), { containerId: c.id, refundable: true })] }),
      // A file edited by hand – the lines' sum short of the amount: the rest is the operation's line, with its container: 30.
      tx('2026-10-09', -zl(80), { containerId: c.id, splits: [line(-zl(50), { containerId: other.id })] }),
      // A refund of the container's own (money in) never pays – nor lowers what was paid (as before).
      tx('2026-10-07', zl(25), { containerId: c.id }),
      // Another kind with a hidden container link (before T362) – never.
      tx('2026-10-08', -zl(60), { kind: 'transfer', containerId: c.id }),
      // Dated after today – from its day only.
      tx('2026-10-25', -zl(70), { splits: [line(-zl(70), { containerId: c.id })] })
    ]
    const cargo = (paymentsIndex(txs).byContainer.get(c.id) ?? []).filter((p) => p.date <= TODAY)
    const s = loanState(l, txs, [c, other], TODAY)
    expect(s.paid).toBe(sum(cargo.map((p) => p.amount)))
    expect(s.paid).toBe(zl(100 + 120 + 170 + 90 + 50 + 40 + 30))
    expect(s.open).toBe(zl(1240 - 600))
    // The one pass of all the loans reads the same (W27).
    expect(loanStates([l], txs, [c, other], TODAY)).toEqual([s])
    // The payment written ahead counts on its day.
    expect(loanState(l, txs, [c, other], '2026-10-25').paid).toBe(zl(670))
  })

  it('wartość netto (F24) czyta ten sam odczyt: dług po racie z linii jak po racie z osobnej operacji', () => {
    const household = { owed: 0, deposit: 0, byTx: new Map() }
    const a = [tx('2026-10-10', -zl(700), { categoryId: FEES, splits: [line(-zl(620), { containerId: c.id }), line(-zl(80), { categoryId: FEES })] })]
    const control = [tx('2026-10-10', -zl(620), { containerId: c.id }), tx('2026-10-10', -zl(80), { categoryId: FEES })]
    const at = ['2026-10-09', '2026-10-10', '2026-10-20']
    const adj = (transactions: Transaction[]) => netAdjustments(at, { loans: [l], transactions, containers: [c], household, today: TODAY })
    expect(adj(a)).toEqual([-zl(1240), -zl(620), -zl(620)])
    expect(adj(a)).toEqual(adj(control))
  })
})

describe('E2-2 w silniku: dług, zasięg, odprawa i raty kursu jak przy dwóch operacjach – warstwy bez zmian', () => {
  const l = taken({ date: '2026-09-25' })
  const c = rataOf(l)
  const other = internet()
  const s0 = createDefaultSettings(AT).settings
  const settings: Settings = { ...s0, budget: { ...s0.budget, start: '2026-10-01' }, layers: { ...s0.layers, assumedCosts: zl(3000) } }
  const run = (transactions: Transaction[], containers: Container[]): FleetState => {
    const f = computeFleet({
      settings,
      balances: [balanceSchema.parse({ ...base(), date: '2026-10-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(20000) })],
      months: [monthPlanSchema.parse({ ...base(), month: '2026-10', salary: zl(4000), envelopes: {} })],
      transactions,
      containers,
      loans: [l],
      now: '2026-10-20T12:00:00+02:00'
    })
    // The invariant: the layers' sum is the accounts' money.
    expect(layersSum(f)).toBe(f.total)
    return f
  }
  const view = (f: FleetState, containers: Container[]) => {
    const s = f.loans.find((x) => x.loan.id === l.id)!
    return {
      debt: f.debt,
      range: f.range,
      paid: s.paid,
      open: s.open,
      overdue: s.overdue,
      next: s.next,
      briefing: briefing({ fleet: f, containers, imports: [], label: () => '' })
        .filter((i) => i.kind === 'loan')
        .map((i) => i.text),
      flows: [...loanFlowsOf(f, containers)],
      layers: { shields: f.shields.amount, hull: f.hull.amount, energy: f.energy, total: f.total }
    }
  }

  it('A: rata linią przelewu 700 zł = rata 620 zł z kontenerem i prowizja 80 zł osobno – bez „Zaległej raty”, dług 620 zł', () => {
    const control = view(run([tx('2026-10-10', -zl(620), { containerId: c.id }), tx('2026-10-10', -zl(80), { categoryId: FEES })], [c]), [c])
    const a = view(run([tx('2026-10-10', -zl(700), { categoryId: FEES, splits: [line(-zl(620), { containerId: c.id }), line(-zl(80), { categoryId: FEES })] })], [c]), [c])
    expect(a).toEqual(control)
    expect(a).toMatchObject({ debt: zl(620), paid: zl(620), overdue: null, briefing: [], flows: [['2026-11', { out: 0, cargo: zl(620), back: 0 }]] })
    // The layers as before the fix (the review's W4 probe and this test on 1.24.2: shields 8 000, hull 8 000, energy 3 300,
    // the accounts 19 300 zł) – only the loan's state changed.
    expect(a.layers).toEqual({ shields: zl(8000), hull: zl(8000), energy: zl(3300), total: zl(19300) })
  })

  it('B: operacja 700 zł z kontenerem pożyczki, linia 80 zł z kontenerem „Internet” – pożyczka 620 zł, następna rata cała', () => {
    const control = view(run([tx('2026-10-10', -zl(620), { containerId: c.id }), tx('2026-10-10', -zl(80), { containerId: other.id })], [c, other]), [c, other])
    const b = view(run([tx('2026-10-10', -zl(700), { containerId: c.id, splits: [line(-zl(620)), line(-zl(80), { containerId: other.id })] })], [c, other]), [c, other])
    expect(b).toEqual(control)
    expect(b).toMatchObject({ debt: zl(620), paid: zl(620), open: zl(620), next: { date: '2026-11-10', amount: zl(620) } })
  })
})

describe('E2-2 (T651): koszty kontenerów po liniach – kurs nie płaci raty z linii dwa razy', () => {
  it('containerCostsByMonth: linia płaci swój kontener (własny, inaczej operacji) – jej koszt netto jak `costOf`, do zwrotu i z celu poza nim', () => {
    const l = taken()
    const c = rataOf(l)
    const other = internet()
    const txs = [
      // A: the line with the loan's container – 620 of Rata, the fee line none.
      tx('2026-10-10', -zl(700), { categoryId: FEES, splits: [line(-zl(620), { containerId: c.id }), line(-zl(80), { categoryId: FEES })] }),
      // B: the operation's container on the inheriting line – 620 of Rata; the other line – 80 of Internet.
      tx('2026-10-11', -zl(700), { containerId: c.id, splits: [line(-zl(620)), line(-zl(80), { containerId: other.id })] }),
      // A refund line nets (620 − 20); a line a household member finances and a line from a goal are no cost of mine.
      tx('2026-11-10', -zl(680), { splits: [line(-zl(620), { containerId: c.id }), line(zl(20), { containerId: c.id }), line(-zl(50), { containerId: c.id, refundable: true }), line(-zl(30), { containerId: c.id, goalId: GOAL })] }),
      // An operation paid from a goal (whole) – no cost; another kind – none.
      tx('2026-11-12', -zl(620), { containerId: c.id, goalId: GOAL }),
      tx('2026-11-13', -zl(60), { kind: 'transfer', containerId: c.id })
    ]
    const by = containerCostsByMonth(txs)
    expect(containerCostsByMonth(txs)).toBe(by)
    expect([...by.get(c.id)!]).toEqual([
      ['2026-10', zl(1240)],
      ['2026-11', zl(600)]
    ])
    expect([...by.get(other.id)!]).toEqual([['2026-10', zl(80)]])
    expect(by.size).toBe(2)
    // Every line of November is Rata's: its cost is the month's whole net cost.
    expect(by.get(c.id)!.get('2026-11')).toBe(costsByMonth(txs).get('2026-11'))
  })

  describe('kurs z historii, w której raty płacą linie podzielonych wydatków', () => {
    const s0 = createDefaultSettings(AT).settings
    const settings: Settings = { ...s0, budget: { ...s0.budget, start: '2026-08-01', initial: { shields: 0, hull: zl(10000), goals: {} } } }
    // 9 000 zł borrowed, 18 installments of 500 zł on the 10th from August; the container „Rata” in the hold.
    const loan = loanSchema.parse({
      ...base(),
      name: 'Kredyt',
      direction: 'taken',
      amount: zl(9000),
      date: '2026-08-02',
      schedule: Array.from({ length: 18 }, (_, i) => ({ id: nextId(), date: `${2026 + Math.floor((7 + i) / 12)}-${String(((7 + i) % 12) + 1).padStart(2, '0')}-10`, amount: zl(500) }))
    })
    const rata = containerSchema.parse({ ...base(), name: 'Rata', type: 'installment', amount: zl(500), dueMonth: '2026-08', dueDay: 10, from: '2026-08', until: '2028-01', loanId: loan.id })
    const net = containerSchema.parse({ ...base(), name: 'Internet', type: 'fixed', amount: zl(70), dueMonth: '2026-08', dueDay: 10 })
    const MONTHS = ['2026-08', '2026-09', '2026-10']
    const history = [
      ...MONTHS.map((m) => tx(`${m}-15`, -zl(3500), { categoryId: FOOD })),
      ...MONTHS.map((m) => tx(`${m}-25`, zl(5000), { kind: 'income', counterparty: 'Pracodawca', categoryId: null })),
      tx('2026-08-02', zl(9000), { kind: 'loan', loanId: loan.id, categoryId: null })
    ]
    const plans = [monthPlanSchema.parse({ ...base(), month: '2026-08', salary: zl(4000), envelopes: {} })]
    const courseOf = (installments: Transaction[], containers: Container[]) => {
      const transactions = [...history, ...installments]
      const f = computeFleet({
        settings,
        transactions,
        loans: [loan],
        containers,
        months: plans,
        balances: [balanceSchema.parse({ ...base(), date: '2026-08-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(30000) })],
        now: '2026-11-04T12:00:00+01:00'
      })
      expect(layersSum(f)).toBe(f.total)
      const ci = courseInputOf(f, { settings, plans, goals: [], scheduled: [], transactions, containers })!
      const months = course({ ...ci, income: courseIncome(f.incomeStats, 'noXtb') }, 'noXtb').months
      return {
        costs: f.costs.average,
        loanCosts: ci.loanCosts,
        loanFlows: [...(ci.loanFlows ?? [])],
        debt: ci.debt,
        installments: ci.installments,
        layers: [f.shields.amount, f.hull.amount, f.energy, f.total],
        months
      }
    }

    it('A: rata linią przelewu (500 zł z kontenerem + 70 zł prowizji) – ta sama część średniej z rat, te same raty naprzód i miesiące kursu', () => {
      const control = courseOf(MONTHS.flatMap((m) => [tx(`${m}-10`, -zl(500), { categoryId: null, containerId: rata.id }), tx(`${m}-10`, -zl(70), { categoryId: FEES })]), [rata])
      const a = courseOf(
        MONTHS.map((m) => tx(`${m}-10`, -zl(570), { categoryId: FEES, splits: [line(-zl(500), { containerId: rata.id }), line(-zl(70), { categoryId: FEES })] })),
        [rata]
      )
      expect(a).toEqual(control)
      // The average costs (3 500 + 570) hold the installment: 500 a month – the course spends without it (T486), the
      // installments leave in their months, from November – none late (August–October paid by the lines).
      expect(a.costs).toBe(zl(4070))
      expect(a.loanCosts).toBe(zl(500))
      expect(a.debt).toBe(zl(7500))
      expect(a.loanFlows[0]).toEqual(['2026-11', { out: 0, cargo: zl(500), back: 0 }])
    })

    it('B: operacja z kontenerem raty, linia 70 zł z kontenerem „Internet” – część średniej z rat 500 zł, nie 570 zł', () => {
      const control = courseOf(MONTHS.flatMap((m) => [tx(`${m}-10`, -zl(500), { categoryId: null, containerId: rata.id }), tx(`${m}-10`, -zl(70), { categoryId: null, containerId: net.id })]), [rata, net])
      const b = courseOf(
        MONTHS.map((m) => tx(`${m}-10`, -zl(570), { categoryId: null, containerId: rata.id, splits: [line(-zl(500)), line(-zl(70), { containerId: net.id })] })),
        [rata, net]
      )
      expect(b).toEqual(control)
      expect([b.costs, b.loanCosts, b.debt]).toEqual([zl(4070), zl(500), zl(7500)])
    })
  })
})
