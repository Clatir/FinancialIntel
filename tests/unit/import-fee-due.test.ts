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

/** „Zapłacone” pressed on that day. */
const markedOn = (c: Container, date: string, over: Partial<Transaction> = {}): Transaction => paidByHand(c, { date, createdAt: `${date}T18:00:00.000Z`, ...over })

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

/** The bank's operation in the budget linked to no fee: its name is not written as the fee's payee. */
const inBudget = (date: string, amount: number, name: string, over: Partial<Transaction> = {}): Transaction =>
  paidByBank(RENT_FEE, date, {
    amount,
    counterparty: name,
    containerId: null,
    categoryId: null,
    bank: { format: 'mbank', key: `mbank:${++seq}`, description: name, counterparty: name, operation: ORDER, category: '', pending: false, importedAt: `${date}T20:00:00.000Z`, source: 'lista' },
    ...over
  })
const panel = (all: Transaction[], containers: Container[]) => findDuplicates(all, [], {}, {}, { containers, start: START })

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
    const bank = row('2026-11-12', { counterparty: 'PZU SA', description: 'PZU', title: 'POLISA', amount: -96000 })
    expect(joined(planned([bank], [own], [insurance]))).toEqual([[own.id, null, false]])
    // Marked paid five weeks before the bank took it: asked, not a second payment said nowhere.
    const early = paidByHand(insurance, { date: '2026-10-08' })
    expect(joined(planned([bank], [early], [insurance]))).toEqual([[early.id, 'due', true]])
  })

  it('opłata w wybranych miesiącach: wiersz listopadowej raty nie łączy się po cichu z wpisem wrześniowej', () => {
    const tax = fee({ name: 'Podatek od nieruchomości', amount: 21000, cycleMonths: 12, schedule: [3, 5, 9, 11], dueMonth: '2026-09', dueDay: 15, counterparty: 'URZĄD GMINY TESTOWO', categoryId: BILLS })
    const own = paidByHand(tax, { date: '2026-09-20' })
    const bank = (date: string) => row(date, { counterparty: 'URZĄD GMINY TESTOWO', description: `URZĄD GMINY ${date}`, title: 'RATA', amount: -21000 })
    // The September's is paid by its entry: weeks later the bank's is the November's, nothing to ask.
    expect(joined(planned([bank('2026-11-12')], [own], [tax]))).toEqual(['new'])
    expect(joined(planned([bank('2026-09-14')], [own], [tax]))).toEqual([[own.id, null, false]])
  })

  it('ta sama kwota z sąsiedniego terminu przed inną kwotą z tego samego (druga umowa jednego odbiorcy)', () => {
    const net = fee({ name: 'Internet', amount: 7900, dueDay: 12, counterparty: 'Orange Światłowód', categoryId: BILLS })
    const linked = ['2026-09-12', '2026-10-12'].map((d) => paidByBank(net, d))
    const late = inBudget('2026-11-25', -7900, 'ORANGE POLSKA S.A.', { createdAt: NOW })
    const phone = inBudget('2026-12-10', -4500, 'ORANGE POLSKA S.A.', { createdAt: NOW })
    const own = paidByHand(net, { date: '2026-12-14' })
    expect(panel([...linked, late, phone, own], [net])).toMatchObject([{ keep: own.id, remove: [late.id], ask: true, fee: { doubt: 'due' } }])
    // Alone, the other contract's is asked about.
    expect(panel([...linked, phone, own], [net])).toMatchObject([{ keep: own.id, remove: [phone.id], ask: true, differs: 'amount' }])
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

  it('inna kwota zostawiona w imporcie jest w duplikatach także, gdy wiersz banku nie wszedł jako płatność opłaty', () => {
    // „TAURON SPRZEDAZ” is not written as the fee's payee: the import does not link it to the fee.
    const power = fee({ name: 'Prąd', amount: 18000, dueDay: 20, counterparty: 'Tauron', categoryId: BILLS, variable: true })
    const own = paidByHand(power)
    const before = [...['2026-09-20', '2026-10-20', '2026-11-20'].map((d) => paidByBank(power, d)), own]
    const plan = planned([row('2026-12-12', { counterparty: 'TAURON SPRZEDAZ', description: 'TAURON SPRZEDAZ', title: '', amount: -16342 })], before, [power])
    expect(joined(plan)).toEqual([[own.id, 'amount', true]])
    const apart = write(plan)
    expect(apart.create[0]!.containerId ?? null).toBeNull()
    const [g, ...more] = panel(after(before, apart), [power])
    expect(more).toEqual([])
    expect(g).toMatchObject({ kind: 'manual', keep: own.id, remove: [apart.create[0]!.id], differs: 'amount', ask: true, fee: { name: 'Prąd', due: '2026-12-20', doubt: 'amount' } })
  })

  it('„Zapłacone” po imporcie wiersza, którego nic nie podpięło do opłaty: możliwy duplikat, nie druga płatność po cichu', () => {
    const net = fee({ name: 'Internet', amount: 7900, dueDay: 12, counterparty: 'Orange Światłowód', categoryId: BILLS })
    const linked = ['2026-09-12', '2026-10-12', '2026-11-12'].map((d) => paidByBank(net, d))
    // In the budget since 13.12 as an expense of no fee – the fee looked unpaid, so it was marked paid on 23.12.
    const bank = inBudget('2026-12-12', -7900, 'ORANGE POLSKA S.A.')
    const own = paidByHand(net)
    expect(panel([...linked, bank, own], [net])).toMatchObject([{ keep: own.id, remove: [bank.id], ask: true, differs: '', fee: { name: 'Internet', due: '2026-12-12', doubt: 'late' } }])
    // Written before the bank's came: surely one.
    const [sure] = panel([...linked, { ...bank, createdAt: NOW }, own], [net])
    expect(sure).toMatchObject({ keep: own.id, remove: [bank.id], fee: { doubt: null } })
    expect(sure!.ask).toBeUndefined()
    // Another shop of the amount says nothing.
    expect(panel([...linked, inBudget('2026-12-12', -7900, 'KSIĘGARNIA TESTOWA', { categoryId: FOOD }), own], [net])).toEqual([])
  })

  it('kilka zaległych terminów oznaczonych jednego dnia po imporcie historii: każdy ze swoim wierszem, choćby sprzed miesięcy', () => {
    const net = fee({ name: 'Internet', amount: 7900, dueDay: 12, counterparty: 'Orange Światłowód', categoryId: BILLS })
    const bank = ['2026-09-12', '2026-10-12', '2026-11-12', '2026-12-12'].map((d) => inBudget(d, -7900, 'ORANGE POLSKA S.A.', { createdAt: '2026-12-20T18:00:00.000Z' }))
    const typed = bank.map(() => paidByHand(net))
    const groups = panel([...bank, ...typed], [net])
    expect(groups.map((g) => g.fee?.due).sort()).toEqual(['2026-09-12', '2026-10-12', '2026-11-12', '2026-12-12'])
    expect(new Set(groups.flatMap((g) => [g.keep, ...g.remove]))).toEqual(new Set([...bank, ...typed].map((t) => t.id)))
    expect(groups.every((g) => g.ask && g.fee?.doubt === 'late')).toBe(true)
  })

  it('termin już zapłacony wierszem banku i wpis z telefonu, który tego importu jeszcze nie miał: pyta – inna kwota i następny termin to osobne płatności', () => {
    const december = paidByBank(RENT_FEE, '2026-12-05')
    const phone = paidByHand(RENT_FEE, { date: '2026-12-10', createdAt: '2026-12-10T18:00:00.000Z' })
    const paid = [...paidBefore(RENT_FEE), december]
    expect(panel([...paid, phone], [RENT_FEE])).toMatchObject([{ keep: phone.id, remove: [december.id], ask: true, fee: { due: '2026-12-05', doubt: 'late' } }])
    expect(panel([...paid, { ...phone, amount: -100000 }], [RENT_FEE])).toEqual([])
    expect(panel([...paid, { ...phone, date: '2026-12-23' }], [RENT_FEE])).toEqual([])
  })

  it('nazwa, która nic nie mówi: dwa wpisy i dwa wiersze – oba w parach, choć bliższy dniem jest cudzy wiersz', () => {
    const garage = fee({ name: 'Garaż', amount: 20000, dueDay: 10, counterparty: '', categoryId: BILLS })
    const bank = [inBudget('2026-10-15', -20000, 'JANINA TESTOWA', { createdAt: NOW }), inBudget('2026-11-07', -20000, 'JANINA TESTOWA', { createdAt: NOW })]
    const typed = ['2026-10-30', '2026-11-18'].map((date) => paidByHand(garage, { date }))
    const groups = panel([paidByBank(garage, '2026-09-10'), ...bank, ...typed], [garage])
    expect(groups).toHaveLength(2)
    expect(groups.every((g) => g.ask && g.fee?.doubt === 'name')).toBe(true)
    // Its due is read in the entry's place: October's, though September's was never paid.
    expect(panel([inBudget('2026-10-11', -20000, 'JANINA TESTOWA', { createdAt: NOW }), markedOn(garage, '2026-10-15')], [garage])).toMatchObject([{ ask: true, fee: { due: '2026-10-10', doubt: 'name' } }])
  })

  it('zaległe terminy oznaczone jednego dnia, dwa dni po ostatnim wierszu: żaden wiersz nie wchodzi drugi raz', () => {
    const days = ['2026-09-05', '2026-10-05', '2026-11-05', '2026-12-05']
    const typed = days.map(() => paidByHand(RENT_FEE, { date: '2026-12-07', createdAt: '2026-12-07T18:00:00.000Z' }))
    const plan = planned(days.map((d) => row(d)), typed, [RENT_FEE])
    // The nearest row takes an entry by ±3 days – the other three keep the dues left.
    expect(plan.rows.map((p) => p.status)).toEqual(['merge', 'merge', 'merge', 'merge'])
    expect(plan.rows.some((p) => p.status === 'merge' && p.ask)).toBe(false)
    expect(write(plan).create).toEqual([])
    // Imported before the entries were written: the panel has them all.
    const bank = days.map((d) => paidByBank(RENT_FEE, d, { containerId: null, createdAt: '2026-12-06T09:00:00.000Z' }))
    const groups = panel([...bank, ...typed], [RENT_FEE])
    expect(new Set(groups.flatMap((g) => [g.keep, ...g.remove]))).toEqual(new Set([...bank, ...typed].map((t) => t.id)))
    // The same with bills of varying amounts: the pairs of another amount are asked – and in the panel, when left apart.
    const power = fee({ name: 'Prąd', amount: 18000, dueDay: 5, counterparty: 'TAURON', categoryId: BILLS, variable: true })
    const bills = days.map(() => paidByHand(power, { date: '2026-12-07', createdAt: '2026-12-07T18:00:00.000Z' }))
    const some = planned(days.map((d, i) => row(d, { counterparty: 'TAURON', description: `TAURON ${d}`, title: '', amount: -17500 - i * 100 })), bills, [power])
    expect(some.rows.map((p) => p.status)).toEqual(['merge', 'merge', 'merge', 'merge'])
    const apart = write(some)
    const left = panel(after(bills, apart), [power])
    expect(left).toHaveLength(apart.create.length)
  })

  it('wcześniejsze miesiące wpisane ręcznie, których żaden plik nie miał: grudniowy wiersz płaci grudzień, nie najstarszy termin', () => {
    // Marked paid before the first import, or a month paid in cash: they paid their own dues. The row days before the due
    // day too – while an older due is unpaid, such a payment is that one's.
    const net = fee({ name: 'Internet', amount: 7900, dueDay: 15, counterparty: 'ORANGE', categoryId: BILLS })
    const bank = (date: string) => row(date, { counterparty: 'ORANGE', description: `ORANGE ${date}`, title: 'ABONAMENT', amount: -7900 })
    const byHand = ['2026-09-15', '2026-10-14', '2026-11-20'].map((date) => markedOn(net, date))
    const cash = [...['2026-09-15', '2026-10-15'].map((d) => paidByBank(net, d, { counterparty: 'ORANGE' })), markedOn(net, '2026-11-20', { accountId: CASH_ACCOUNT_ID })]
    const own = paidByHand(net)
    for (const paid of [byHand, cash])
      for (const date of ['2026-12-05', '2026-12-14', '2026-12-19']) {
        const plan = planned([bank(date)], [...paid, own], [net])
        expect(joined(plan), date).toEqual([[own.id, null, false]])
        expect(plan.rows[0], date).toMatchObject({ fee: { due: '2026-12-15' } })
        // In the budget apart: the panel says the same.
        const groups = panel([...paid, own, paidByBank(net, date, { counterparty: 'ORANGE', createdAt: NOW })], [net])
        expect(groups, date).toMatchObject([{ keep: own.id, fee: { due: '2026-12-15', doubt: null } }])
      }
    // December not marked: the row is December's – November's entry of 20.11 is only asked about, and further away not at all.
    expect(planned([bank('2026-12-05')], byHand, [net]).rows[0]).toMatchObject({ status: 'merge', ask: true, tx: { id: byHand[2]!.id }, fee: { due: '2026-12-15', doubt: 'due' } })
    expect(joined(planned([bank('2026-12-19')], byHand, [net]))).toEqual(['new'])
  })

  it('zaległy termin oznaczony późno (gotówką), a kilka dni później wiersz następnego: żadna płatność nie ginie po cichu', () => {
    // November's rent marked on 23.11, no file has it; the row of 4.12 – a day before December's due – may be December's.
    const paid = paidBefore(RENT_FEE).slice(0, 2)
    const late = markedOn(RENT_FEE, '2026-11-23')
    for (const date of ['2026-11-28', '2026-12-04', '2026-12-05']) {
      const plan = planned([row(date)], [...paid, late], [RENT_FEE])
      expect(joined(plan), date).toEqual([[late.id, 'due', true]])
      expect(plan.rows[0], date).toMatchObject({ fee: { due: '2026-12-05' } })
      expect(write(plan).create, date).toHaveLength(1)
    }
    // December marked too: the row is its payment, for sure.
    const own = paidByHand(RENT_FEE)
    expect(joined(planned([row('2026-12-04')], [...paid, late, own], [RENT_FEE]))).toEqual([[own.id, null, false]])
    // Marked ahead in the due's own window (November paid): the bank takes it days later – one payment.
    const ahead = markedOn(RENT_FEE, '2026-11-22')
    expect(joined(planned([row('2026-12-04')], [...paidBefore(RENT_FEE), ahead], [RENT_FEE]))).toEqual([[ahead.id, null, false]])
    // A late payment of the old due taken by the bank before it was marked: still one, whatever window it fell in.
    const after = markedOn(RENT_FEE, '2026-11-30')
    expect(joined(planned([row('2026-11-25')], [...paid, after], [RENT_FEE]))).toEqual([[after.id, null, false]])
    // The first month of the budget too: the entry of 24.09 pays September's, the row of 1.10 – October's window.
    const first = markedOn(RENT_FEE, '2026-09-24')
    expect(joined(planned([row('2026-10-01')], [first], [RENT_FEE]))).toEqual([[first.id, 'due', true]])
  })

  it('wpis tuż przed następnym terminem (3 dni) albo po nim, gdy poprzedni bank już pobrał: pyta, chyba że następny ma własną płatność', () => {
    // November's row was not in the budget when December's rent was paid some other way and marked on 2.12: Ładownia
    // counted the entry to November – joined with its row, December's payment would be gone.
    const paid = paidBefore(RENT_FEE).slice(0, 2)
    for (const date of ['2026-12-02', '2026-12-04']) {
      const own = markedOn(RENT_FEE, date)
      const plan = planned([row('2026-11-05')], [...paid, own], [RENT_FEE])
      expect(joined(plan), date).toEqual([[own.id, 'due', true]])
      expect(plan.rows[0], date).toMatchObject({ fee: { due: '2026-11-05' } })
      // December's taken by the bank too: one of the three payments is the entry – the older one's, as it was counted.
      expect(joined(planned([row('2026-11-05'), row('2026-12-08')], [...paid, own], [RENT_FEE])), date).toEqual([[own.id, null, false], 'new'])
    }
    const early = markedOn(RENT_FEE, '2026-12-01')
    expect(joined(planned([row('2026-11-05')], [...paid, early], [RENT_FEE]))).toEqual([[early.id, null, false]])
    // November's and December's marked on 23.12, only November's taken by the bank: its entry for sure – the other stays.
    const both = [markedOn(RENT_FEE, '2026-12-23'), markedOn(RENT_FEE, '2026-12-23')]
    const older = planned([row('2026-11-05')], [...paid, ...both], [RENT_FEE])
    expect(joined(older)).toEqual([[both[0]!.id, null, false]])
    // One marked, both unpaid: which one is it?
    expect(joined(planned([row('2026-11-05')], [...paid, both[0]!], [RENT_FEE]))).toEqual([[both[0]!.id, 'due', true]])
  })

  it('dwa wpisy i dwa starsze wiersze: para połączona po dacie banku nie zakrywa terminu, który mógł opłacić drugi wpis', () => {
    // October's and November's rows come together: the entry of 27.11 is October's by the order of the dues, the one of
    // 4.12 – November's, or December's paid a day early: the first one, October's now, pays no December's.
    const paid = paidBefore(RENT_FEE).slice(0, 1)
    const [first, second] = ['2026-11-27', '2026-12-04'].map((date) => markedOn(RENT_FEE, date))
    for (const november of ['2026-11-06', '2026-11-04']) {
      const plan = planned([row('2026-10-06'), row(november)], [...paid, first!, second!], [RENT_FEE])
      expect(joined(plan), november).toEqual([
        [first!.id, null, false],
        [second!.id, 'due', true]
      ])
      expect(write(plan).create, november).toHaveLength(1)
    }
    // Joined, the first one counts with the bank's day (5.09), not the one it was marked on (26.09) – that one would move the
    // usual payment day, and the row of 4.11 would be November's for sure, though October's is unpaid.
    const [september, november] = ['2026-09-26', '2026-11-09'].map((date) => markedOn(RENT_FEE, date))
    expect(joined(planned([row('2026-09-05'), row('2026-11-04')], [september!, november!], [RENT_FEE]))).toEqual([
      [september!.id, null, false],
      [november!.id, 'due', true]
    ])
  })

  it('duplikaty: para już znaleziona to jedna płatność – bank i wpis nie płacą dwóch terminów przy ocenie następnej', () => {
    const imported = (date: string) => paidByBank(RENT_FEE, date, { createdAt: NOW })
    const pairs = (own: string[], bank: string[]) => {
      const all = [...own.map((d) => markedOn(RENT_FEE, d)), ...bank.map(imported)]
      const day = new Map(all.map((t) => [t.id, t.date]))
      return panel(all, [RENT_FEE]).map((g) => [day.get(g.keep), day.get(g.remove[0]!), g.fee?.doubt ?? null, !!g.ask])
    }
    // The entry of 4.11 – October's, or November's a day early – is asked about, not ticked.
    expect(pairs(['2026-09-07', '2026-11-04'], ['2026-09-08', '2026-10-02'])).toEqual([
      ['2026-09-07', '2026-09-08', null, false],
      ['2026-11-04', '2026-10-02', 'due', true]
    ])
    expect(pairs(['2026-11-01', '2026-12-03'], ['2026-10-02', '2026-12-06'])).toEqual([
      ['2026-12-03', '2026-12-06', null, false],
      ['2026-11-01', '2026-10-02', 'due', true]
    ])
  })

  it('starsze terminy bez płatności nie robią pytania z pewnej pary: wpis płaci termin, na który wskazuje Ładownia', () => {
    // September's and October's never paid: the entry of 26.11 is December's all the same (November's paid).
    const ahead = markedOn(RENT_FEE, '2026-11-26')
    const plan = planned([row('2026-12-05')], [paidByBank(RENT_FEE, '2026-11-05'), ahead], [RENT_FEE])
    expect(joined(plan)).toEqual([[ahead.id, null, false]])
    expect(plan.rows[0]).toMatchObject({ fee: { due: '2026-12-05' } })
    const november = markedOn(RENT_FEE, '2026-11-18')
    expect(joined(planned([row('2026-11-06')], [november], [RENT_FEE]))).toEqual([[november.id, null, false]])
  })

  it('termin wiersza inny w jego miesiącu i w miesiącu wpisu (dzień płatności przesunął sam wiersz): pyta', () => {
    // No payment before: on 1.10, by the due day 5, the row pays the unpaid September's – by December the usual day is the 1st
    // and the row is October's. The entries were counted to September's, the oldest unpaid.
    for (const [bank, own] of [['2026-10-01', '2026-12-25'], ['2026-11-03', '2026-12-03']] as const) {
      const entry = markedOn(RENT_FEE, own)
      const plan = planned([row(bank)], [entry], [RENT_FEE])
      expect(joined(plan), bank).toEqual([[entry.id, 'due', true]])
      expect(write(plan).create, bank).toHaveLength(1)
    }
  })

  it('wiersz banku tygodnie po wpisie płaci następny termin: nie łączy po cichu', () => {
    // November's rent typed on 10.11 (paid some other way) – the row of 2.12 pays December's.
    const paid = paidBefore(RENT_FEE).slice(0, 2)
    const own = markedOn(RENT_FEE, '2026-11-10')
    const plan = planned([row('2026-12-02')], [...paid, own], [RENT_FEE])
    expect(joined(plan)).toEqual([[own.id, 'due', true]])
    expect(write(plan).create).toHaveLength(1)
    expect(joined(planned([row('2026-12-09')], [...paid, own], [RENT_FEE]))).toEqual(['new'])
    // Nor is December's, marked two weeks ahead and paid once more on 21.12: a month later it is another payment.
    const early = markedOn(RENT_FEE, '2026-11-22')
    expect(joined(planned([row('2026-12-21')], [...paidBefore(RENT_FEE), early], [RENT_FEE]))).toEqual(['new'])
    // A payment written ahead for the next due (5.02 and 5.03): nothing to ask.
    const ahead = paidByHand(RENT_FEE, { date: '2027-03-05', createdAt: '2027-02-01T18:00:00.000Z' })
    const winter = [...paidBefore(RENT_FEE), paidByBank(RENT_FEE, '2026-12-05'), paidByBank(RENT_FEE, '2027-01-05')]
    expect(joined(planned([row('2027-02-05')], [...winter, ahead], [RENT_FEE]))).toEqual(['new'])
    // Taken a few days after the entry – the same payment.
    expect(joined(planned([row('2026-11-18')], [...paid, own], [RENT_FEE]))).toEqual([[own.id, null, false]])
  })

  it('płatność zaplanowana z góry nie znika pod wierszem, który bank pobrał, zanim ją wpisano', () => {
    // January's rent planned on 23.12 for 3.01, December's not marked paid – the file brings it.
    const plan = paidByHand(RENT_FEE, { date: '2027-01-03' })
    expect(joined(planned([row('2026-12-05')], [...paidBefore(RENT_FEE), plan], [RENT_FEE]))).toEqual(['new'])
    // Nor is it asked about when the days are few.
    expect(joined(planned([row('2026-12-15')], [...paidBefore(RENT_FEE), plan], [RENT_FEE]))).toEqual(['new'])
    // Planned on 8.12 for 20.12: taken in between, or a day before it was planned – one payment of December's due.
    const near = paidByHand(RENT_FEE, { date: '2026-12-20', createdAt: '2026-12-08T18:00:00.000Z' })
    for (const day of ['2026-12-10', '2026-12-07'])
      expect(joined(planned([row(day)], [...paidBefore(RENT_FEE), near], [RENT_FEE])), day).toEqual([[near.id, null, false]])
  })

  it('inna kwota przy wpisie liczonym do innego terminu: też pyta, gdy dzieli je mniej niż miesiąc', () => {
    // November's due not paid: the row of 12.12 pays it, the entry of 23.12 – December's; both may be one bill.
    const power = fee({ name: 'Prąd', amount: 18000, dueDay: 20, counterparty: 'TAURON', categoryId: BILLS, variable: true })
    const paid = ['2026-09-20', '2026-10-20'].map((d) => paidByBank(power, d, { counterparty: 'TAURON' }))
    const own = paidByHand(power)
    const bank = (date: string) => row(date, { counterparty: 'TAURON', description: `TAURON ${date}`, title: 'PRĄD', amount: -16342 })
    expect(joined(planned([bank('2026-12-12')], [...paid, own], [power]))).toEqual([[own.id, 'amount', true]])
    expect(joined(planned([bank('2026-11-18')], [...paid, own], [power]))).toEqual(['new'])
  })

  it('dwa wiersze jednego terminu, jeden sprzed wpisu: pyta; pewna para nie ustępuje wątpliwej', () => {
    const net = fee({ name: 'Internet', amount: 7900, dueDay: 12, counterparty: 'Orange Światłowód', categoryId: BILLS })
    const linked = ['2026-09-12', '2026-10-12', '2026-11-12'].map((d) => paidByBank(net, d))
    const before = inBudget('2026-12-12', -7900, 'ORANGE POLSKA S.A.')
    const later = inBudget('2026-12-16', -7900, 'ORANGE POLSKA S.A.', { createdAt: NOW })
    const own = paidByHand(net)
    expect(panel([...linked, before, later, own], [net])).toMatchObject([{ keep: own.id, remove: [later.id], ask: true, fee: { doubt: 'two' } }])
    // The entry of 20.12 is the row of 12.12 for sure – not left to the one of another amount, though it could take November's.
    const sure = paidByHand(net, { date: '2026-12-20' })
    const other = paidByHand(net, { date: '2026-12-28', amount: -8200 })
    const [bank, november] = ['2026-12-12', '2026-11-25'].map((d) => inBudget(d, -7900, 'ORANGE POLSKA S.A.', { createdAt: NOW }))
    const groups = panel([...linked, bank!, november!, sure, other], [net])
    expect(groups).toMatchObject([{ keep: sure.id, remove: [bank!.id], fee: { doubt: null } }])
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
