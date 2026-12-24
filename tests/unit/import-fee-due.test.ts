/**
 * T994: a fixed fee marked paid by hand („Zapłacone” writes it with the day it was pressed on) and the bank's row of the
 * same due – one payment, however many days apart. In doubt (another amount, two of them, another account, a name that
 * tells nothing) the pair is only a possible duplicate: asked in the preview, found by the duplicates panel afterwards.
 */
import { describe, expect, it } from 'vitest'
import { createDefaultSettings } from '@shared/defaults'
import { analysisFromWire, answerer, planFor, type AnalyzeMessage, type PlanSource } from '@shared/import/analyze'
import { importBatch, undoPlan } from '@shared/import/batch'
import { duplicateKey, findDuplicates, mergeDuplicate } from '@shared/import/duplicates'
import type { MbankFile, MbankRow } from '@shared/import/mbank'
import { buildImport, type ImportChoices, type ImportPlan, type RowPlan } from '@shared/import/reconcile'
import { sameContentAs } from '@shared/merge'
import { CASH_ACCOUNT_ID, containerSchema, defaultCategoryId, importRuleSchema, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Container, type Transaction } from '@shared/schema'

/** Written before the import (the fees marked paid), and the import itself. */
const TYPED_AT = '2026-12-23T18:00:00.000Z'
const NOW = '2026-12-24T09:00:00.000Z'
const START = '2026-09-01'
const fi = createDefaultSettings(NOW).settings
const RENT = defaultCategoryId(2, 1)
const BILLS = defaultCategoryId(2, 2)
const FOOD = defaultCategoryId(1, 1)
const ORDER = 'ZLECENIE STAŁE'
const CARD = 'ZAKUP PRZY UŻYCIU KARTY W KRAJU'

let seq = 0
const makeId = () => `01KFE${String(++seq).padStart(21, '0')}`
const choices = (over: Partial<ImportChoices> = {}): ImportChoices => ({ themes: {}, rememberThemes: {}, groups: {}, rows: {}, remember: {}, noMerge: {}, removeVanished: {}, restoreDeleted: {}, skip: {}, moveHere: {}, ...over })

const fee = (over: Partial<Container>): Container =>
  containerSchema.parse({ schemaVersion: SCHEMA_VERSION, id: makeId(), createdAt: '2026-08-20T09:00:00.000Z', updatedAt: '2026-08-20T09:00:00.000Z', name: 'Czynsz', amount: 145000, dueMonth: '2026-09', dueDay: 5, categoryId: RENT, counterparty: 'Spółdzielnia Zorza', ...over })

const RENT_FEE = fee({})

const tx = (over: Partial<Transaction>): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: makeId(), createdAt: TYPED_AT, updatedAt: TYPED_AT, date: '2026-12-23', accountId: MBANK_ACCOUNT_ID, amount: -145000, ...over })

/** „Zapłacone” (`payContainer`): today's payment of the fee, linked to it. */
const paidByHand = (c: Container, over: Partial<Transaction> = {}): Transaction =>
  tx({ amount: -c.amount, categoryId: c.categoryId, counterparty: c.counterparty.trim() || c.name, containerId: c.id, ...over })

/** A payment of the fee imported before. */
const paidByBank = (c: Container, date: string, over: Partial<Transaction> = {}): Transaction =>
  tx({
    amount: -c.amount,
    categoryId: c.categoryId,
    counterparty: 'SPÓŁDZIELNIA ZORZA',
    containerId: c.id,
    date,
    createdAt: `${date}T20:00:00.000Z`,
    bank: { format: 'mbank', key: `mbank:${++seq}`, description: `SPÓŁDZIELNIA ZORZA ${ORDER}`, counterparty: 'SPÓŁDZIELNIA ZORZA', operation: ORDER, category: '', pending: false, importedAt: `${date}T20:00:00.000Z`, source: 'lista' },
    ...over
  })
/** The fee paid in time up to November. */
const paidBefore = (c: Container, day = '05'): Transaction[] => ['2026-09', '2026-10', '2026-11'].map((m) => paidByBank(c, `${m}-${day}`))

const row = (date: string, over: Partial<MbankRow> = {}): MbankRow =>
  ({ line: 1, date, description: `SPÓŁDZIELNIA ZORZA ${ORDER} ${date}`, operation: ORDER, counterparty: 'SPÓŁDZIELNIA ZORZA', title: 'CZYNSZ', accountNo: '', category: '', amount: -145000, pending: false, balanceAfter: null, ...over }) as MbankRow

const fileOf = (rows: MbankRow[]): MbankFile => ({ format: 'lista', client: 'JAN KAPITAN', account: null, period: { from: '2026-11-01', to: '2026-12-31' }, rows, skipped: [] }) as unknown as MbankFile

const source = (transactions: Transaction[], containers: Container[], over: Partial<PlanSource> = {}): PlanSource => ({
  transactions,
  containers,
  loans: [],
  accounts: fi.accounts,
  categories: fi.categories,
  rules: [],
  aliases: {},
  members: [],
  ownNames: ['JAN KAPITAN'],
  accountNumbers: {},
  locked: new Set(),
  docked: new Set(),
  budgetStart: START,
  ...over
})

const planned = (rows: MbankRow[], transactions: Transaction[], containers: Container[], over: Partial<PlanSource> = {}): ImportPlan =>
  planFor({ file: fileOf(rows), accountId: MBANK_ACCOUNT_ID, source: source(transactions, containers, over), deletedKeys: new Set(), deletedRows: [] })

/** The rows of a plan: what each is joined with and why it is only asked about. */
const joined = (plan: ImportPlan) => plan.rows.map((p: RowPlan) => (p.status === 'merge' ? [p.tx.id, p.fee?.doubt ?? null, !!p.ask] : p.status))
const write = (plan: ImportPlan, c: ImportChoices = choices()) => buildImport(plan, c, { now: NOW, makeId, rules: [] })
/** The operations after an import. */
const after = (before: Transaction[], r: ReturnType<typeof write>): Transaction[] => {
  const out = new Map(before.map((t) => [t.id, t]))
  for (const t of r.update as Transaction[]) out.set(t.id, transactionSchema.parse(t))
  for (const t of r.create) out.set(t.id, t)
  return [...out.values()]
}

describe('opłata oznaczona „Zapłacone” nie liczy się drugi raz po imporcie (T994)', () => {
  it('dowód W1: wpis z 23.12 i wiersz banku z 05.12, 19.12 i 20.12 to jedna płatność – bez pytania, z datą i wierszem banku', () => {
    for (const date of ['2026-12-05', '2026-12-19', '2026-12-20']) {
      const own = paidByHand(RENT_FEE, { note: 'z telefonu' })
      const before = [...paidBefore(RENT_FEE), own]
      const plan = planned([row(date)], before, [RENT_FEE])
      expect(joined(plan), date).toEqual([[own.id, null, false]])
      const r = write(plan)
      expect(r.create, date).toEqual([])
      expect(r.update, date).toHaveLength(1)
      expect(r.update[0]).toMatchObject({ id: own.id, date, amount: -145000, containerId: RENT_FEE.id, categoryId: RENT, note: 'z telefonu', bank: { key: plan.rows[0]!.key } })
      const all = after(before, r)
      expect(findDuplicates(all, [], {}, {}, { containers: [RENT_FEE], start: START })).toEqual([])
      // The same file again: known, nothing twice.
      expect(planned([row(date)], all, [RENT_FEE]).rows.map((p) => p.status)).toEqual(['known'])
    }
  })

  it('starszy termin bez płatności: wiersz banku płaci jego, wpis – swój; blisko siebie to tylko możliwy duplikat', () => {
    // November's due (20.11) not paid: the entry of 23.12 is December's, a bank's payment before 20.12 – November's.
    const power = fee({ name: 'Prąd', amount: 18000, dueDay: 20, counterparty: 'TAURON', categoryId: BILLS })
    const bank = (date: string) => row(date, { counterparty: 'TAURON', description: `TAURON ${date}`, title: 'PRĄD', amount: -18000 })
    const own = paidByHand(power)
    const paid = ['2026-09-20', '2026-10-20'].map((d) => paidByBank(power, d, { counterparty: 'TAURON' }))
    for (const date of ['2026-12-05', '2026-12-19']) {
      const plan = planned([bank(date)], [...paid, own], [power])
      expect(joined(plan), date).toEqual([[own.id, 'due', true]])
      expect(plan.rows[0]).toMatchObject({ fee: { name: 'Prąd', due: '2026-11-20' } })
      expect(write(plan).create, date).toHaveLength(1)
    }
    // Both rows of the file: each due its own – the entry is December's, for sure.
    expect(joined(planned([bank('2026-12-05'), bank('2026-12-19')], [...paid, own], [power]))).toEqual(['new', [own.id, null, false]])
    // A month before: another payment, nothing to ask.
    expect(joined(planned([bank('2026-11-20')], [...paid, own], [power]))).toEqual(['new'])
  })

  it('wiersz tuż obok wpisu ma pierwszeństwo przed wierszem z całego terminu (jak dotąd ±3 dni)', () => {
    const near = planned([row('2026-12-05'), row('2026-12-22')], [...paidBefore(RENT_FEE), paidByHand(RENT_FEE)], [RENT_FEE])
    expect(near.rows.map((p) => p.status)).toEqual(['new', 'merge'])
  })

  it('dwa terminy zapłacone jednego dnia (45 zł i 45 zł): każdy wiersz banku ze swoim', () => {
    const phone = fee({ name: 'Telefon', amount: 4500, dueDay: 15, counterparty: 'PLAY', categoryId: BILLS })
    const bank = (date: string) => row(date, { counterparty: 'PLAY', description: `PLAY ${date}`, title: 'ABONAMENT', amount: -4500 })
    const paid = ['2026-09-15', '2026-10-15'].map((d) => paidByBank(phone, d, { counterparty: 'PLAY' }))
    const two = [paidByHand(phone), paidByHand(phone)]
    const plan = planned([bank('2026-11-15'), bank('2026-12-15')], [...paid, ...two], [phone])
    expect(plan.rows.map((p) => (p.status === 'merge' ? [p.ask ?? false, p.fee?.due] : p.status))).toEqual([
      [false, '2026-11-15'],
      [false, '2026-12-15']
    ])
    expect(write(plan).create).toEqual([])
    expect(new Set(write(plan).update.map((t) => t.id))).toEqual(new Set(two.map((t) => t.id)))
  })

  it('różna kwota: para tylko do sprawdzenia – sama wchodzi osobno i zostaje w duplikatach; zaznaczona bierze kwotę banku', () => {
    const power = fee({ name: 'Prąd', amount: 18000, dueDay: 20, counterparty: 'TAURON', categoryId: BILLS, variable: true })
    const paid = ['2026-09-20', '2026-10-20', '2026-11-20'].map((d) => paidByBank(power, d, { counterparty: 'TAURON' }))
    const own = paidByHand(power, { date: '2026-12-23' })
    const before = [...paid, own]
    const plan = planned([row('2026-12-12', { counterparty: 'TAURON', description: 'TAURON', title: 'FAKTURA', amount: -16342 })], before, [power])
    expect(joined(plan)).toEqual([[own.id, 'amount', true]])
    const apart = write(plan)
    expect(apart.create).toHaveLength(1)
    const all = after(before, apart)
    const groups = findDuplicates(all, [], {}, {}, { containers: [power], start: START })
    expect(groups).toMatchObject([{ kind: 'manual', keep: own.id, remove: [apart.create[0]!.id], differs: 'amount', ask: true, fee: { name: 'Prąd', due: '2026-12-20' } }])
    // „To nie duplikat” is remembered.
    expect(findDuplicates(all, [], { [duplicateKey([own.id, apart.create[0]!.id])]: NOW }, {}, { containers: [power], start: START })).toEqual([])
    const together = write(plan, choices({ noMerge: { [plan.rows[0]!.key]: false } }))
    expect(together.create).toEqual([])
    expect(together.update[0]).toMatchObject({ id: own.id, amount: -16342, date: '2026-12-12', containerId: power.id })
    // A top-up of 50 zł is no copy of the rent.
    const topUp = tx({ amount: -5000, counterparty: 'Spółdzielnia Zorza', containerId: RENT_FEE.id })
    expect(joined(planned([row('2026-12-05')], [...paidBefore(RENT_FEE), topUp], [RENT_FEE]))).toEqual(['new'])
  })

  it('dwóch kandydatów: dwa wiersze na jeden wpis albo dwa wpisy na jeden wiersz – pyta o najbliższą parę', () => {
    const own = paidByHand(RENT_FEE)
    const two = planned([row('2026-12-04'), row('2026-12-11')], [...paidBefore(RENT_FEE), own], [RENT_FEE])
    expect(joined(two)).toEqual(['new', [own.id, 'two', true]])
    expect(write(two).create).toHaveLength(2)
    const both = [paidByHand(RENT_FEE, { date: '2026-12-19' }), paidByHand(RENT_FEE, { date: '2026-12-18' })]
    const one = planned([row('2026-12-05')], [...paidBefore(RENT_FEE), ...both], [RENT_FEE])
    expect(joined(one)).toEqual([[both[1]!.id, 'two', true]])
  })

  it('inne konto: pyta; zaznaczona para przechodzi na konto pliku i następny import ją zna', () => {
    const own = paidByHand(RENT_FEE, { accountId: CASH_ACCOUNT_ID })
    const before = [...paidBefore(RENT_FEE), own]
    const plan = planned([row('2026-12-05')], before, [RENT_FEE])
    expect(joined(plan)).toEqual([[own.id, 'account', true]])
    const r = write(plan, choices({ noMerge: { [plan.rows[0]!.key]: false } }))
    expect(r.update[0]).toMatchObject({ id: own.id, accountId: MBANK_ACCOUNT_ID, date: '2026-12-05' })
    expect(planned([row('2026-12-05')], after(before, r), [RENT_FEE]).rows.map((p) => p.status)).toEqual(['known'])
    // Left apart: the panel finds it, and joined there it is on the bank's account too.
    const all = after(before, write(plan))
    const [g] = findDuplicates(all, [], {}, {}, { containers: [RENT_FEE], start: START })
    expect(g).toMatchObject({ kind: 'manual', keep: own.id, ask: true })
    expect(mergeDuplicate(own, all.filter((t) => g!.remove.includes(t.id)), 'manual', NOW)).toMatchObject({ accountId: MBANK_ACCOUNT_ID, date: '2026-12-05', containerId: RENT_FEE.id })
    // Another amount on another account is another payment.
    expect(joined(planned([row('2026-12-05', { amount: -150000 })], before, [RENT_FEE]))).toEqual(['new'])
  })

  it('nazwa, która nic nie mówi: pyta – ale nie o wiersz rozpoznany jako coś innego', () => {
    const flat = fee({ name: 'Mieszkanie', counterparty: '' })
    const own = paidByHand(flat)
    const person = (over: Partial<MbankRow> = {}) => row('2026-12-05', { counterparty: 'JANINA TESTOWA', title: 'ZA GRUDZIEŃ', description: 'JANINA TESTOWA PRZELEW', operation: 'PRZELEW ZEWNĘTRZNY WYCHODZĄCY', ...over })
    const paid = paidBefore(flat).map((t) => ({ ...t, counterparty: 'JANINA TESTOWA' }))
    expect(joined(planned([person()], [...paid, own], [flat]))).toEqual([[own.id, 'name', true]])
    // Another amount under such a name is nothing.
    expect(joined(planned([person({ amount: -144900 })], [...paid, own], [flat]))).toEqual(['new'])
    // A chain, a rule's category: something else.
    expect(joined(planned([person({ counterparty: 'BIEDRONKA 44', operation: CARD })], [...paid, own], [flat]))).toEqual(['new'])
    const rule = importRuleSchema.parse({ id: makeId(), match: 'janinatestowa', mode: 'exact', direction: 'out', label: 'JANINA TESTOWA', kind: 'expense', categoryId: FOOD, learned: true, hits: 1, updatedAt: NOW })
    expect(joined(planned([person()], [...paid, own], [flat], { rules: [rule] }))).toEqual(['new'])
    // Two „BLIK n” are not one name.
    const blik = paidByHand(flat, { counterparty: 'BLIK 48501' })
    expect(joined(planned([person({ counterparty: 'BLIK 77112' })], [...paid, blik], [flat]))).toEqual([[blik.id, 'name', true]])
  })

  it('dwie opłaty jednego odbiorcy: inna kwota tylko z tą, której kwota jest najbliższa', () => {
    const phone = fee({ name: 'Telefon', amount: 4500, dueDay: 12, counterparty: 'ORANGE', categoryId: BILLS })
    const net = fee({ name: 'Internet', amount: 7900, dueDay: 12, counterparty: 'ORANGE', categoryId: BILLS })
    const paid = ['2026-09-12', '2026-10-12', '2026-11-12'].flatMap((d) => [paidByBank(phone, d, { counterparty: 'ORANGE' }), paidByBank(net, d, { counterparty: 'ORANGE' })])
    const bank = (amount: number) => row('2026-12-12', { counterparty: 'ORANGE', description: `ORANGE ${amount}`, title: 'FAKTURA', amount })
    const own = paidByHand(net)
    // The phone's row is no doubt about the internet's entry.
    expect(joined(planned([bank(-4500)], [...paid, own], [phone, net]))).toEqual(['new'])
    expect(joined(planned([bank(-4500), bank(-7900)], [...paid, own], [phone, net]))).toEqual(['new', [own.id, null, false]])
    expect(joined(planned([bank(-7950)], [...paid, own], [phone, net]))).toEqual([[own.id, 'amount', true]])
  })

  it('opłata roczna: jej termin ma rok, wpis po miesiącu od pobrania dalej jest tą samą płatnością', () => {
    const insurance = fee({ name: 'Ubezpieczenie', amount: 96000, cycleMonths: 12, dueMonth: '2026-11', dueDay: 10, counterparty: 'PZU', categoryId: BILLS })
    const own = paidByHand(insurance)
    expect(joined(planned([row('2026-11-12', { counterparty: 'PZU SA', description: 'PZU', title: 'POLISA', amount: -96000 })], [own], [insurance]))).toEqual([[own.id, null, false]])
  })

  it('wpis z nowszej wersji aplikacji, podzielony, zwykły bez opłaty: nie łączy', () => {
    const own = paidByHand(RENT_FEE)
    const paid = paidBefore(RENT_FEE)
    expect(joined(planned([row('2026-12-05')], [...paid, own], [RENT_FEE], { locked: new Set([own.id]) }))).toEqual(['new'])
    const free = tx({ counterparty: 'Spółdzielnia Zorza', categoryId: RENT })
    expect(joined(planned([row('2026-12-05')], [...paid, free], [RENT_FEE]))).toEqual(['new'])
    const half = tx({ counterparty: 'Zakupy i czynsz', amount: -155000, splits: [{ id: makeId(), amount: -145000, categoryId: RENT, containerId: RENT_FEE.id }, { id: makeId(), amount: -10000, categoryId: FOOD }] as unknown as Transaction['splits'] })
    expect(joined(planned([row('2026-12-05', { amount: -155000 })], [...paid, half], [RENT_FEE]))).toEqual(['new'])
  })

  it('odznaczone „połącz”: wiersz wchodzi osobno, a para zostaje w duplikatach', () => {
    const own = paidByHand(RENT_FEE)
    const before = [...paidBefore(RENT_FEE), own]
    const plan = planned([row('2026-12-05')], before, [RENT_FEE])
    const r = write(plan, choices({ noMerge: { [plan.rows[0]!.key]: true } }))
    expect(r.create).toHaveLength(1)
    expect(findDuplicates(after(before, r), [], {}, {}, { containers: [RENT_FEE], start: START })).toMatchObject([{ keep: own.id, remove: [r.create[0]!.id], differs: '' }])
  })

  it('duplikaty: płatność wpisana po imporcie (następny termin z góry) to nie duplikat poprzedniej', () => {
    const december = paidByBank(RENT_FEE, '2026-12-05')
    // The rent of January paid early and typed: December was known as paid then.
    const early = paidByHand(RENT_FEE)
    expect(findDuplicates([...paidBefore(RENT_FEE), december, early], [], {}, {}, { containers: [RENT_FEE], start: START })).toEqual([])
    // Typed before the import brought December's: the same due.
    const late = { ...december, createdAt: NOW }
    const [g] = findDuplicates([...paidBefore(RENT_FEE), late, early], [], {}, {}, { containers: [RENT_FEE], start: START })
    expect(g).toMatchObject({ keep: early.id, remove: [late.id], differs: '' })
    expect(g!.ask).toBeUndefined()
    // Without the fees (an older caller) – as before.
    expect(findDuplicates([...paidBefore(RENT_FEE), late, early], [])).toEqual([])
  })

  it('„Cofnij import” przywraca wpis sprzed: datę, konto, brak wiersza banku', () => {
    const own = paidByHand(RENT_FEE, { accountId: CASH_ACCOUNT_ID })
    const before = [...paidBefore(RENT_FEE), own]
    const plan = planned([row('2026-12-05')], before, [RENT_FEE])
    const r = write(plan, choices({ noMerge: { [plan.rows[0]!.key]: false } }))
    const none = { lastImport: null, coveredTo: null, accountNumber: null, inflows: {} }
    const batch = importBatch({ id: makeId(), at: NOW, savedAt: NOW, machine: 'PC', accountId: MBANK_ACCOUNT_ID, fileName: 'a.csv', period: null, counts: {}, created: r.create, updated: r.update.map((t) => ({ before: own, after: t as Transaction })), removed: [], rulesBefore: [], rulesAfter: [], before: none, after: none, ownName: null })
    const byId = new Map(after(before, r).map((t) => [t.id, t]))
    const undo = undoPlan(batch, { tx: (id) => byId.get(id), rules: [] })
    expect(undo.restore).toHaveLength(1)
    expect(sameContentAs(undo.restore[0]!, own)).toBe(true)
  })

  it('ten sam plan w Workerze i w oknie', () => {
    const own = paidByHand(RENT_FEE)
    const input = { parsed: fileOf([row('2026-12-04'), row('2026-12-11')]), chosen: MBANK_ACCOUNT_ID, fallback: MBANK_ACCOUNT_ID, source: source([...paidBefore(RENT_FEE), own], [RENT_FEE]), deletedKeys: new Set<string>(), deletedRows: [] }
    const messages: AnalyzeMessage[] = []
    answerer()({ id: 1, input: structuredClone(input) }, (m) => messages.push(structuredClone(m)))
    const last = messages.at(-1)!
    if (last.type !== 'done') throw new Error(last.type)
    const back = analysisFromWire(last.analysis, input.source.transactions)
    if (back.kind !== 'plan') throw new Error(back.kind)
    expect(joined(back.plan)).toEqual(joined(planned(input.parsed.rows, [...input.source.transactions], [RENT_FEE])))
    expect(back.plan.rows[1]).toMatchObject({ status: 'merge', fee: { name: 'Czynsz', due: '2026-12-05', doubt: 'two' } })
  })
})
