/**
 * E1-2 (review after 1.24.0): a periodic fee paid before the budget's start in the start's month is its tank's, never the
 * salary's (T45, N9) – but the rule read only the operation's link (`t.containerId`): the same payment as a receipt with
 * its line linked to the fee (N-PC-13) was taken off the first salary. The rule reads the parts, as the run does – and,
 * as the run, only a fee in its life (`activeIn`; a payment linked to a fee added later is an ordinary expense – B56);
 * the engine and the start wizard by one function (`startMonthSpentOf`).
 */
import { describe, expect, it } from 'vitest'
import { computeFleet, layersSum, startMonthSpentOf } from '@shared/calc/fleet'
import { createDefaultSettings } from '@shared/defaults'
import { balanceSchema, containerSchema, defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type Container, type Settings, type Transaction } from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K9E12000000000000000${String(++seq).padStart(4, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const FOOD = defaultCategoryId(1)
const s0 = createDefaultSettings(AT).settings
const settings: Settings = { ...s0, budget: { ...s0.budget, start: '2026-09-20' } }
const tx = (date: string, amount: number, over: Record<string, unknown> = {}): Transaction =>
  transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount, kind: 'expense', categoryId: FOOD, ...over })
const line = (amount: number, over: Record<string, unknown> = {}) => ({ id: nextId(), amount, categoryId: FOOD, ...over })

// Start 20.09.2026, opening balance 20 000 zł, salary 4 000 zł; OC 1 240 zł a year due in September, paid on 05.09.
const oc = containerSchema.parse({ ...base(), name: 'OC', amount: zl(1240), cycleMonths: 12, dueMonth: '2026-09', dueDay: 5 })
function fleetOf(bill: Transaction, containers: Container[], now = '2026-09-25T10:00:00.000Z') {
  const f = computeFleet({
    now: new Date(now),
    settings,
    transactions: [bill],
    balances: [balanceSchema.parse({ ...base(), date: '2026-09-20', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(20000) })],
    months: [monthPlanSchema.parse({ ...base(), month: '2026-09', salary: zl(4000), envelopes: {} })],
    containers
  })
  expect(layersSum(f)).toBe(f.total)
  return f
}

describe('E1-2: opłata okresowa sprzed startu podpięta na linii paragonu nie pomniejsza pierwszej pensji (T45, N9)', () => {
  const run = (bill: Transaction) => {
    const f = fleetOf(bill, [oc])
    return { salary: f.salary?.paid, energy: f.energy, shields: f.shields.amount, tank: f.tanks[0]?.amount, paidDue: f.tanks[0]?.paidDue }
  }

  it('płatność podpięta na jedynej linii liczy się jak podpięta na operacji: pensja 4 000 zł, osłony 16 000 zł', () => {
    const onOperation = run(tx('2026-09-05', -zl(1240), { containerId: oc.id }))
    expect(onOperation).toEqual({ salary: zl(4000), energy: zl(4000), shields: zl(16000), tank: 0, paidDue: '2026-09' })
    // Before the fix: salary 2 760 zł, shields 17 240 zł – the fee taken off the first salary.
    expect(run(tx('2026-09-05', -zl(1240), { splits: [line(-zl(1240), { containerId: oc.id })] }))).toEqual(onOperation)
  })

  it('paragon 1 340 zł (linia OC 1 240 zł + 100 zł zakupów): pierwsza pensja mniejsza tylko o 100 zł', () => {
    const receipt = tx('2026-09-05', -zl(1340), { splits: [line(-zl(1240), { containerId: oc.id }), line(-zl(100))] })
    expect(run(receipt)).toMatchObject({ salary: zl(3900), energy: zl(3900), paidDue: '2026-09' })
  })

  it('opłata dodana później (od listopada), płatność z 05.09 podpięta do niej: przed życiem opłaty to zwykły wydatek – pensja wrześniowa 2 760 zł (B56)', () => {
    // Added in November with its life from then (B56) – „Połącz płatności” linked the payment of 05.09 to it.
    const added = containerSchema.parse({ ...base(), name: 'OC', amount: zl(1240), cycleMonths: 12, dueMonth: '2027-09', dueDay: 5, from: '2026-11' })
    const september = (bill: Transaction) => fleetOf(bill, [added], '2026-11-15T10:00:00.000Z').log.find((e) => e.kind === 'salary' && e.date.startsWith('2026-09'))?.amount
    expect(september(tx('2026-09-05', -zl(1240), { containerId: added.id }))).toBe(zl(2760))
    expect(september(tx('2026-09-05', -zl(1240), { splits: [line(-zl(1240), { containerId: added.id })] }))).toBe(zl(2760))
    // The same fee in its life in September: its tank's – the salary whole.
    const living = { ...added, from: null }
    expect(fleetOf(tx('2026-09-05', -zl(1240), { containerId: living.id }), [living], '2026-11-15T10:00:00.000Z').log.find((e) => e.kind === 'salary' && e.date.startsWith('2026-09'))?.amount).toBe(zl(4000))
  })

  it('startMonthSpentOf: części według podpięcia i życia opłaty – linia opłaty okresowej poza, linia innego kontenera i reszta paragonu w kosztach', () => {
    const monthly = nextId()
    // The operation linked to the fee, one line with a monthly container of its own: that line is a cost (the run spends
    // it from the month's energy), the rest – the fee's.
    const mixed = tx('2026-09-06', -zl(1300), { containerId: oc.id, splits: [line(-zl(1240)), line(-zl(60), { containerId: monthly })] })
    const receipt = tx('2026-09-07', -zl(1340), { splits: [line(-zl(1240), { containerId: oc.id }), line(-zl(100))] })
    expect(startMonthSpentOf([mixed], '2026-09-20', [oc])).toBe(zl(60))
    expect(startMonthSpentOf([receipt], '2026-09-20', [oc])).toBe(zl(100))
    expect(startMonthSpentOf([mixed, receipt], '2026-09-20', [])).toBe(zl(2640))
    // Out of its life in the start's month – added later (`from`), over before it (`until`): an ordinary expense; archived
    // later (`archivedAt` in October) – still its tank's then (B56).
    expect(startMonthSpentOf([receipt], '2026-09-20', [{ ...oc, from: '2026-11' }])).toBe(zl(1340))
    expect(startMonthSpentOf([receipt], '2026-09-20', [{ ...oc, until: '2026-08' }])).toBe(zl(1340))
    expect(startMonthSpentOf([receipt], '2026-09-20', [{ ...oc, archived: true, archivedAt: '2026-10-10T10:00:00.000Z' }])).toBe(zl(100))
  })
})
