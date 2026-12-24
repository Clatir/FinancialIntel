/**
 * A4 (D167): a fixed fee added under a name nobody of the history has („Siłownia”) – the first payment of the file that
 * looks like it asks „to stała opłata …?”. „Tak” joins the payment with the fee and gives the fee its payee, „Nie” is kept;
 * „Cofnij import” takes both back. Never a guess: one question per fee and per payee, the nearest due.
 */
import { describe, expect, it } from 'vitest'
import { cargoStatuses } from '@shared/calc/cargoStatus'
import { categoryIndex } from '@shared/calc/operations'
import { createDefaultSettings } from '@shared/defaults'
import { planFor, type PlanSource } from '@shared/import/analyze'
import { importBatch, payeesBack, settingsRedone, settingsUndone, undoPlan } from '@shared/import/batch'
import { feeLinks, feePayeeKey, payeeAsks, payeesLearned } from '@shared/import/feePayee'
import type { MbankFile, MbankRow } from '@shared/import/mbank'
import { buildImport, type ImportChoices, type ImportPlan } from '@shared/import/reconcile'
import { containerSchema, defaultCategoryId, importBatchSchema, importRuleSchema, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Container, type Transaction } from '@shared/schema'

const NOW = '2026-12-24T09:00:00.000Z'
const TODAY = '2026-12-24'
const START = '2026-09-01'
const fi = createDefaultSettings(NOW).settings
const cats = categoryIndex(fi.categories)
const SPORT = defaultCategoryId(6, 3)
const FOOD = defaultCategoryId(1, 1)
const CARD = 'ZAKUP PRZY UŻYCIU KARTY W KRAJU'

let seq = 0
const makeId = () => `01KFP${String(++seq).padStart(21, '0')}`
const choices = (over: Partial<ImportChoices> = {}): ImportChoices => ({ themes: {}, rememberThemes: {}, groups: {}, rows: {}, remember: {}, noMerge: {}, removeVanished: {}, restoreDeleted: {}, skip: {}, moveHere: {}, fees: {}, ...over })
const fee = (over: Partial<Container> = {}): Container =>
  containerSchema.parse({ schemaVersion: SCHEMA_VERSION, id: makeId(), createdAt: '2026-12-01T09:00:00.000Z', updatedAt: '2026-12-01T09:00:00.000Z', name: 'Siłownia', amount: 13900, dueMonth: '2026-12', dueDay: 20, categoryId: SPORT, counterparty: '', ...over })
const tx = (over: Partial<Transaction>): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: makeId(), createdAt: NOW, updatedAt: NOW, date: '2026-12-19', accountId: MBANK_ACCOUNT_ID, amount: -13900, ...over })
const row = (date: string, over: Partial<MbankRow> = {}): MbankRow =>
  ({ line: 1, date, description: `CALYPSO ${CARD} ${date}`, operation: CARD, counterparty: 'CALYPSO', title: '', accountNo: '', category: '', amount: -13900, pending: false, balanceAfter: null, ...over }) as MbankRow
const planned = (rows: MbankRow[], containers: Container[], transactions: Transaction[] = [], over: Partial<PlanSource> = {}): ImportPlan =>
  planFor({
    file: { format: 'lista', client: 'JAN KAPITAN', account: null, period: { from: '2026-11-01', to: '2026-12-31' }, rows, skipped: [] } as unknown as MbankFile,
    accountId: MBANK_ACCOUNT_ID,
    source: { transactions, containers, loans: [], accounts: fi.accounts, categories: fi.categories, rules: [], aliases: {}, members: [], ownNames: ['JAN KAPITAN'], accountNumbers: {}, locked: new Set(), docked: new Set(), budgetStart: START, ...over },
    deletedKeys: new Set(),
    deletedRows: []
  })
const asks = (plan: ImportPlan, containers: Container[], transactions: Transaction[] = [], refused?: (id: string) => boolean) => payeeAsks({ plan, fees: { containers, start: START }, transactions, today: TODAY, refused })
const pairs = (list: ReturnType<typeof asks>) => list.map((a) => [a.name, a.payee, a.due, a.keys.length])

describe('payeeAsks: o kogo zapytać (A4)', () => {
  it('ta sama kwota w oknie terminu, opłata bez odbiorcy – jedno pytanie z nazwą z banku', () => {
    const gym = fee()
    const plan = planned([row('2026-12-19'), row('2026-12-10', { counterparty: 'ZZ SKLEP TESTOWY', description: 'ZZ SKLEP TESTOWY', amount: -5800 })], [gym])
    const [ask, ...rest] = asks(plan, [gym])
    expect(rest).toEqual([])
    expect(ask).toEqual({ id: feePayeeKey(gym.id, 'CALYPSO'), containerId: gym.id, name: 'Siłownia', payee: 'CALYPSO', amount: -13900, due: '2026-12-20', keys: [plan.rows[0]!.key] })
  })

  it('bez pytania: inna kwota, poza terminem, opłata z odbiorcą, zakończona, rata pożyczki, zapłacony termin, wpływ', () => {
    const at = (over: Partial<Container>, r: MbankRow = row('2026-12-19'), transactions: Transaction[] = []) => {
      const c = fee(over)
      return asks(planned([r], [c], transactions), [c], transactions).length
    }
    expect(at({})).toBe(1)
    expect(at({}, row('2026-12-19', { amount: -13901 }))).toBe(0)
    expect(at({ from: '2027-01' })).toBe(0)
    expect(at({ counterparty: 'Fitness Klub' })).toBe(0)
    expect(at({ archived: true })).toBe(0)
    expect(at({ loanId: '01KFP00000000000000000RATA' } as Partial<Container>)).toBe(0)
    expect(at({}, row('2026-12-19', { amount: 13900 }))).toBe(0)
    const paid = fee()
    const linked = [tx({ containerId: paid.id, date: '2026-12-18' })]
    // Joined with the payment written by hand (`feePairs`) – and a second one has no due left to pay.
    expect(asks(planned([row('2026-12-19')], [paid], linked), [paid], linked)).toEqual([])
    const bankPaid = [tx({ containerId: paid.id, date: '2026-12-16', bank: { format: 'mbank', key: 'mbank:x', description: 'X', counterparty: 'X', operation: CARD, category: '', pending: false, importedAt: NOW, source: 'lista' } })]
    expect(asks(planned([row('2026-12-19')], [paid], bankPaid), [paid], bankPaid)).toEqual([])
  })

  it('nazwa, która nic nie mówi (BLIK), nie zostanie odbiorcą', () => {
    const gym = fee()
    expect(asks(planned([row('2026-12-19', { counterparty: 'BLIK', description: 'BLIK ZAKUP', operation: 'BLIK ZAKUP E-COMMERCE' })], [gym]), [gym])).toEqual([])
  })

  it('kilka opłat i kilka wierszy: każda opłata i każdy odbiorca w jednym pytaniu, najbliższy termin pierwszy', () => {
    const gym = fee()
    const pool = fee({ name: 'Basen', dueDay: 10 })
    // One payee, two fees: the nearer due only – the other fee waits for its own payment.
    expect(pairs(asks(planned([row('2026-12-12')], [gym, pool]), [gym, pool]))).toEqual([['Basen', 'CALYPSO', '2026-12-10', 1]])
    // Two payees, one fee: the nearer day only.
    expect(pairs(asks(planned([row('2026-12-12'), row('2026-12-20', { counterparty: 'AQUA PARK', description: 'AQUA PARK' })], [gym]), [gym]))).toEqual([['Siłownia', 'AQUA PARK', '2026-12-20', 1]])
    // Two of each: each once.
    expect(pairs(asks(planned([row('2026-12-10'), row('2026-12-20', { counterparty: 'AQUA PARK', description: 'AQUA PARK' })], [gym, pool]), [gym, pool])).sort()).toEqual([
      ['Basen', 'CALYPSO', '2026-12-10', 1],
      ['Siłownia', 'AQUA PARK', '2026-12-20', 1]
    ])
    // Two payments of one payee in one due: one of them, the nearer; the other stays an ordinary expense.
    const twice = planned([row('2026-12-15'), row('2026-12-21', { description: 'CALYPSO DWA' })], [gym])
    expect(asks(twice, [gym]).map((a) => a.keys)).toEqual([[twice.rows[1]!.key]])
  })

  it('dwa terminy w jednym pliku – jedno pytanie o obie płatności', () => {
    const gym = fee({ dueMonth: '2026-11', createdAt: '2026-11-01T09:00:00.000Z' })
    expect(pairs(asks(planned([row('2026-11-20'), row('2026-12-19')], [gym]), [gym]))).toEqual([['Siłownia', 'CALYPSO', '2026-11-20', 2]])
  })

  describe('połączona płatność zmienia dzień płatności opłaty – „Tak” ma zapłacić termin z pytania', () => {
    const rent = (over: Partial<Container> = {}) => fee({ name: 'Czynsz', amount: 85000, dueDay: 25, dueMonth: '2026-10', createdAt: '2026-10-01T09:00:00.000Z', ...over })
    const paid = (date: string) => row(date, { counterparty: 'WSPÓLNOTA', description: `WSPÓLNOTA ${date}`, amount: -85000 })
    const at = (c: Container, dates: string[], today: string, transactions: Transaction[] = []) => {
      const plan = planned(dates.map(paid), [c], transactions)
      const list = payeeAsks({ plan, fees: { containers: [c], start: '2026-10-01' }, transactions, today })
      // „Tak” to all of them: the fee's state after the import.
      const linked = list.flatMap((a) => a.keys).map((key) => tx({ date: plan.rows.find((r) => r.key === key)!.row.date, amount: -85000, containerId: c.id }))
      const after = cargoStatuses({ containers: [c], transactions: [...transactions, ...linked], today, coveredTo: {}, start: '2026-10-01' }).map((s) => `${s.due} ${s.state}`)
      return { asked: list.map((a) => [a.due, linked.map((t) => t.date)]), after }
    }

    it('opłata 25. dnia, płatności z 3.11 i 27.11: pytanie tylko o tę, która płaci swój termin', () => {
      expect(at(rent(), ['2026-11-03', '2026-11-27'], '2026-12-10')).toEqual({ asked: [['2026-11-25', ['2026-11-27']]], after: ['2026-10-27 overdue', '2026-12-27 waiting'] })
    })

    it('opłata płacona naprawdę 3. dnia: pytanie zostaje i mówi termin, który ta płatność zapłaci', () => {
      // Of the previous month: the fee's day becomes the 3rd, the payment is November's – never „termin 25.10”.
      expect(at(rent(), ['2026-11-03'], '2026-12-02')).toEqual({ asked: [['2026-11-03', ['2026-11-03']]], after: ['2026-10-03 overdue', '2026-12-03 waiting'] })
      // Of this month: the day stays, and a payment before November's day pays October first.
      expect(at(rent(), ['2026-11-20'], '2026-11-28')).toEqual({ asked: [['2026-10-25', ['2026-11-20']]], after: ['2026-11-25 overdue'] })
    })
  })

  it('„Nie” powiedziane wcześniej – o tę parę już nie pyta, o innego odbiorcę tak', () => {
    const gym = fee()
    const refused = (id: string) => id === feePayeeKey(gym.id, 'Calypso')
    expect(asks(planned([row('2026-12-19')], [gym]), [gym], [], refused)).toEqual([])
    expect(pairs(asks(planned([row('2026-12-19', { counterparty: 'AQUA PARK' })], [gym]), [gym], [], refused))).toEqual([['Siłownia', 'AQUA PARK', '2026-12-20', 1]])
  })
})

describe('odpowiedź zapisana dopiero przez import', () => {
  const build = (plan: ImportPlan, c: ImportChoices, containers: Container[], rules: PlanSource['rules'] = []) => buildImport(plan, c, { now: NOW, makeId, rules: [...rules], fees: feeLinks(asks(plan, containers), c, { containers }, cats) })

  it('„Tak”: płatność jest opłaty i ma jej kategorię, opłata dostaje odbiorcę; „Nie” i brak odpowiedzi – zwykły wydatek', () => {
    const gym = fee()
    const plan = planned([row('2026-12-19')], [gym])
    const list = asks(plan, [gym])
    const yes = choices({ fees: { [list[0]!.id]: true } })
    const made = build(plan, yes, [gym]).create
    expect(made.map((t) => [t.containerId, t.categoryId])).toEqual([[gym.id, SPORT]])
    expect(payeesLearned(list, yes, made).map((a) => [a.containerId, a.payee])).toEqual([[gym.id, 'CALYPSO']])
    for (const c of [choices({ fees: { [list[0]!.id]: false } }), choices()]) {
      const plain = build(plan, c, [gym]).create
      expect(plain.map((t) => [t.containerId, t.categoryId])).toEqual([[null, null]])
      expect(payeesLearned(list, c, plain)).toEqual([])
    }
  })

  it('„Tak” przy operacji wyłączonej z importu niczego nie zapamiętuje', () => {
    const gym = fee()
    const plan = planned([row('2026-12-19')], [gym])
    const list = asks(plan, [gym])
    const c = choices({ fees: { [list[0]!.id]: true }, skip: { [plan.rows[0]!.key]: true } })
    const made = build(plan, c, [gym]).create
    expect(made).toEqual([])
    expect(payeesLearned(list, c, made)).toEqual([])
  })

  it('kategoria z reguły albo decyzji użytkownika wygrywa z kategorią opłaty', () => {
    const gym = fee()
    const rule = importRuleSchema.parse({ id: makeId(), match: 'calypso', mode: 'exact', direction: 'out', kind: 'expense', categoryId: FOOD, updatedAt: NOW })
    const plan = planned([row('2026-12-19')], [gym], [], { rules: [rule] })
    const yes = choices({ fees: { [asks(plan, [gym])[0]!.id]: true } })
    expect(build(plan, yes, [gym], [rule]).create.map((t) => [t.containerId, t.categoryId])).toEqual([[gym.id, FOOD]])
  })
})

describe('„Cofnij import” zdejmuje odbiorcę i „Nie”', () => {
  const batch = (over: Partial<Parameters<typeof importBatch>[0]> = {}) =>
    importBatch({ id: makeId(), at: NOW, savedAt: NOW, machine: 'PC', accountId: MBANK_ACCOUNT_ID, fileName: 'l.csv', period: null, counts: {}, created: [], updated: [], removed: [], rulesBefore: [], rulesAfter: [], before: { lastImport: null, coveredTo: null, accountNumber: null, inflows: {} }, after: { lastImport: NOW, coveredTo: null, accountNumber: null, inflows: {} }, ownName: null, ...over })

  it('odbiorca wraca do poprzedniego, dopóki nikt go nie zmienił; „Cofnij” cofnięcia oddaje go', () => {
    const b = batch({ feePayees: [{ id: '01KFP0000000000000000000A1', before: '', after: 'CALYPSO' }, { id: '01KFP0000000000000000000A2', before: '', after: 'AQUA PARK' }] })
    const now: Record<string, string> = { '01KFP0000000000000000000A1': 'CALYPSO', '01KFP0000000000000000000A2': 'Aqua Park Reda' }
    const payee = (id: string) => now[id]
    expect(undoPlan(b, { tx: () => undefined, rules: [], payee }).feePayees).toEqual([{ id: '01KFP0000000000000000000A1', counterparty: '' }])
    expect(payeesBack(b.feePayees, (id) => (id.endsWith('A1') ? '' : now[id]), true)).toEqual([{ id: '01KFP0000000000000000000A1', counterparty: 'CALYPSO' }])
    // A fee deleted since.
    expect(payeesBack(b.feePayees, () => undefined)).toEqual([])
  })

  it('„Nie” z tego importu znika i wraca z „Cofnij”; powiedziane później zostaje', () => {
    const [mine, later] = [feePayeeKey(makeId(), 'CALYPSO'), feePayeeKey(makeId(), 'AQUA PARK')]
    const b = batch({ feeRefusals: [mine, later] })
    const s = { ...fi, import: { ...fi.import, notDuplicates: { [mine]: NOW, [later]: '2026-12-25T09:00:00.000Z', 'a:b': NOW } } }
    const undone = settingsUndone(s, b)
    expect(undone.import.notDuplicates).toEqual({ [later]: '2026-12-25T09:00:00.000Z', 'a:b': NOW })
    expect(settingsRedone(undone, b).import.notDuplicates).toEqual(s.import.notDuplicates)
  })

  it('paczka starszej wersji (bez tych pól) – nic do cofnięcia', () => {
    const { feePayees: _p, feeRefusals: _r, ...old } = batch()
    const read = importBatchSchema.parse(old)
    expect([read.feePayees, read.feeRefusals]).toEqual([[], []])
  })
})
