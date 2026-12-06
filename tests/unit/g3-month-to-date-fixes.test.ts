/**
 * G3 (1.24.3) – E3-3 and E3-4 of the review after 1.24.0 (T654; T421 – AP-36): the month in progress counted up to the
 * budget's day by every statement of the month, as the debriefing, the balances and the engine count it – an operation
 * dated later (typed ahead) is planned, apart:
 * - E3-3: the year's plan („Plan kampanii”) – the envelopes' fact and the salary's row (the costs) of the current month
 *   counted every operation of the month: a false „ponad limit” before the expense happened;
 * - E3-4: the category anomaly – a signal on the briefing and in the reports before the expense happened (its day: today).
 * One rule of a month's operations up to the day – `monthToDate` (`calc/plan.ts`): the debriefing, the year's plan, the
 * anomaly. The reviewer's probes `_proba-E3-month-in-progress` and `_proba-E3-anomaly-future`.
 */
import { describe, expect, it } from 'vitest'
import { anomalies } from '@shared/calc/anomalies'
import { categoryIndex } from '@shared/calc/operations'
import { debriefing, monthToDate } from '@shared/calc/plan'
import { yearPlan } from '@shared/calc/yearPlan'
import { createDefaultSettings } from '@shared/defaults'
import { defaultCategoryId, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type Transaction } from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K9G3E3400000000000000${String(++seq).padStart(3, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const HOME = defaultCategoryId(2) // Dom – a planned envelope
const tx = (date: string, amount: number): Transaction => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount, categoryId: HOME })
const settings = createDefaultSettings(AT).settings
const TODAY = '2026-11-10'

describe('monthToDate: operacje miesiąca do dnia budżetu (T421, T654) – jedna reguła zestawień miesiąca', () => {
  const list = [tx('2026-10-28', -zl(50)), tx('2026-11-05', -zl(300)), tx('2026-11-10', -zl(20)), tx('2026-11-25', -zl(400)), tx('2026-12-02', -zl(70))]
  it('miesiąc w toku – do dziś (dziś też); miniony – cały; przyszły – nic', () => {
    expect(monthToDate(list, '2026-11', TODAY).map((t) => t.amount)).toEqual([-zl(300), -zl(20)])
    expect(monthToDate(list, '2026-10', TODAY).map((t) => t.amount)).toEqual([-zl(50)])
    expect(monthToDate(list, '2026-12', TODAY)).toEqual([])
  })
  it('bez operacji po dziś – ta sama lista miesiąca (bez kopii)', () => {
    const past = list.slice(0, 3)
    expect(monthToDate(past, '2026-11', TODAY)).toBe(monthToDate(past, '2026-11', '2026-11-30'))
  })
})

describe('E3-3: Plan kampanii – fakt miesiąca w toku bez operacji z datą po dziś (jak debriefing)', () => {
  const plans = [monthPlanSchema.parse({ ...base(), month: '2026-11', salary: zl(4000), envelopes: { [HOME]: zl(500) } })]
  // Dom 500 zł: 300 zł paid 5.11, 400 zł typed ahead for 25.11.
  const transactions = [tx('2026-11-05', -zl(300)), tx('2026-11-25', -zl(400))]
  const cell = (yp: ReturnType<typeof yearPlan>, row: string, month: string) => yp.rows.find((r) => r.id === row)!.cells.find((c) => c.month === month)!

  it('listopad (dziś 10.11): Dom 300 zł z 500 zł – nie „ponad” (dotąd 700 zł, ponad limit); wiersz pensji – koszty do dziś', () => {
    const yp = yearPlan('2026', { plans, categories: settings.categories, transactions, containers: [], today: TODAY })
    expect(cell(yp, HOME, '2026-11')).toMatchObject({ spent: zl(300), over: false })
    expect(cell(yp, 'salary', '2026-11').spent).toBe(zl(300))
    expect(yp.rows.find((r) => r.id === HOME)!.spent).toBe(zl(300))
    // The debriefing of the month says the same (the year's plan's promise, `yearPlan.ts`).
    const d = debriefing('2026-11', { transactions, categories: settings.categories, plans, containers: [], today: TODAY })
    expect(d.envelopes.find((e) => e.categoryId === HOME)).toMatchObject({ spent: zl(300) })
    expect([d.costs, d.planned]).toEqual([zl(300), zl(400)])
  })

  it('25.11 – wydatek się wydarzył: 700 zł, ponad limit', () => {
    const yp = yearPlan('2026', { plans, categories: settings.categories, transactions, containers: [], today: '2026-11-25' })
    expect(cell(yp, HOME, '2026-11')).toMatchObject({ spent: zl(700), over: true })
  })

  it('rok temu dla miesiąca w toku (plan 2027, listopad) – też do dziś', () => {
    const yp = yearPlan('2027', { plans, categories: settings.categories, transactions, containers: [], today: TODAY })
    expect(cell(yp, HOME, '2027-11').yearAgo).toBe(zl(300))
  })
})

describe('E3-4: anomalia kategorii nie liczy operacji z datą po dziś – sygnał w dniu wydatku', () => {
  // Dom: 100 zł a month July–October (the average of the 3 months before: 100 zł), 100 zł on 5.11.
  const history = [tx('2026-07-15', -zl(100)), tx('2026-08-10', -zl(100)), tx('2026-09-10', -zl(100)), tx('2026-10-10', -zl(100)), tx('2026-11-05', -zl(100))]
  const run = (extra: Transaction[], today = TODAY) =>
    anomalies({ transactions: [...history, ...extra], today, categories: categoryIndex(settings.categories), orders: { impulseThreshold: 0 } }).filter((a) => a.kind === 'category')

  it('kontrola: 500 zł dziś – anomalia kategorii (próg działa)', () => {
    expect(run([tx(TODAY, -zl(500))])).toMatchObject([{ categoryId: HOME, amount: zl(600), usual: zl(100), date: TODAY }])
  })

  it('500 zł wpisane z góry na 25.11 (dziś 10.11) – brak anomalii (dotąd 600 zł z dniem 10.11); 25.11 – jest, z tym dniem', () => {
    expect(run([tx('2026-11-25', -zl(500))])).toEqual([])
    expect(run([tx('2026-11-25', -zl(500))], '2026-11-25')).toMatchObject([{ categoryId: HOME, amount: zl(600), usual: zl(100), date: '2026-11-25' }])
  })
})
