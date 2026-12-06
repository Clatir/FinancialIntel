/**
 * Group G4-1 (1.24.4, the review of 1.24.0 – `docs/przeglad-1.24.0/obszary/I1.md`, `I2.md`): a file's rows already in
 * the budget under other keys stop the import with a question (I1-3, D112 Q6, T666); the same row on two accounts
 * without the file's account number is no move – a second operation, „do sprawdzenia” in the duplicates panel (I1-2,
 * D112 Q5, T667); a household member's money of other purposes is never one group of the preview (I2-4, T668).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { categoryIndex } from '@shared/calc/operations'
import { createDefaultSettings } from '@shared/defaults'
import type { ClassifyContext } from '@shared/import/classify'
import { parseMappedCsv } from '@shared/import/csv'
import { findDuplicates } from '@shared/import/duplicates'
import { parseMbank, type MbankFile, type MbankRow } from '@shared/import/mbank'
import { buildImport, importGroups, importThemes, planImport, reimportQuestion, reimportSuspicion, type ImportChoices, type NewRow, type RowPlan } from '@shared/import/reconcile'
import { decodeText } from '@shared/import/text'
import { csvMappingSchema, importRuleSchema, MBANK_ACCOUNT_ID, type ImportRule, type Transaction } from '@shared/schema'

const settings = createDefaultSettings('2026-01-01T00:00:00.000Z').settings
const categories = categoryIndex(settings.categories)
const ctx = (over: Partial<ClassifyContext> = {}): ClassifyContext => ({ rules: [], ownNames: ['JAN KAPITAN'], categories, ...over })
const NOW = '2026-12-06T10:00:00.000Z'
let seq = 0
const makeId = () => `01KG4${String(++seq).padStart(21, '0')}`
const emptyChoices = (): ImportChoices => ({ themes: {}, rememberThemes: {}, groups: {}, rows: {}, remember: {}, noMerge: {}, removeVanished: {}, restoreDeleted: {}, skip: {}, moveHere: {} })
const LISTA = join(__dirname, '..', 'fixtures', 'mbank', 'lista_operacji.csv')
const lista = (): MbankFile => parseMbank(decodeText(new Uint8Array(readFileSync(LISTA))))
const withRows = (file: MbankFile, rows: MbankRow[]): MbankFile => ({ ...file, rows })

/** Import `file` onto `accountId` against `existing` with the proposals (plus `choices`): the plan, the result, the operations after it. */
function importOnto(file: MbankFile, accountId: string, existing: Transaction[], choices: ImportChoices = emptyChoices(), over: Partial<ClassifyContext> = {}) {
  const plan = planImport(file, accountId, existing, ctx(over))
  const result = buildImport(plan, choices, { now: NOW, makeId, rules: [] })
  const byId = new Map(existing.map((t) => [t.id, t]))
  for (const t of result.update) byId.set(t.id, t)
  for (const id of result.remove) byId.delete(id)
  for (const t of result.create) byId.set(t.id, t)
  return { plan, result, after: [...byId.values()] }
}

describe('G4-1 I1-3 (Q6): wiersze już w budżecie pod innym kluczem – import pyta przed zapisem', () => {
  // The same rows in another wording (mBank changed its export, or FI the reading of it): each of them another key.
  const reworded = (rows: MbankRow[]) => rows.map((r) => ({ ...r, description: `${r.description} PL` }))

  it('ten sam okres listy z innym opisem: wszystkie wiersze jako nowe, każdy z parą (data, kwota) na koncie → pytanie', () => {
    const f = lista()
    const rows = f.rows.filter((r) => !r.pending).slice(0, 20)
    const { after } = importOnto(withRows(f, rows), MBANK_ACCOUNT_ID, [])
    const plan = planImport(withRows(f, reworded(rows)), MBANK_ACCOUNT_ID, after, ctx())
    expect(plan.rows.every((p) => p.status === 'new')).toBe(true)
    const doubt = reimportSuspicion(plan, after, emptyChoices())
    expect(doubt).toEqual({ suspect: 20, total: 20 })
    expect(reimportQuestion(doubt!)).toBe('20 z 20 wierszy pliku wygląda na już zaimportowane (ta sama data i kwota na tym koncie) – może bank zmienił opis operacji. Importować mimo to?')
    // The same file again (its keys known): nothing new – no question.
    expect(reimportSuspicion(planImport(withRows(f, rows), MBANK_ACCOUNT_ID, after, ctx()), after, emptyChoices())).toBeNull()
  })

  it('próg: więcej niż połowa wierszy pliku – połowa nie wystarcza', () => {
    const f = lista()
    const rows = f.rows.filter((r) => !r.pending).slice(0, 4)
    const { after } = importOnto(withRows(f, rows.slice(0, 3)), MBANK_ACCOUNT_ID, [])
    // Two of four rows reworded, two of another day and amount: 2 of 4 – no question.
    const fresh = (r: MbankRow, i: number): MbankRow => ({ ...r, date: '2026-12-01', amount: -101 - i, description: `NOWY SKLEP ${i}` })
    const half = withRows(f, [...reworded(rows.slice(0, 2)), fresh(rows[2]!, 0), fresh(rows[3]!, 1)])
    expect(reimportSuspicion(planImport(half, MBANK_ACCOUNT_ID, after, ctx()), after, emptyChoices())).toBeNull()
    // Three of four: asked.
    const more = withRows(f, [...reworded(rows.slice(0, 3)), fresh(rows[3]!, 1)])
    expect(reimportSuspicion(planImport(more, MBANK_ACCOUNT_ID, after, ctx()), after, emptyChoices())).toEqual({ suspect: 3, total: 4 })
    expect(reimportQuestion({ suspect: 3, total: 4 })).toMatch(/^3 z 4 wierszy pliku wyglądają na już zaimportowane/)
    expect(reimportQuestion({ suspect: 1, total: 1 })).toMatch(/^1 z 1 wiersza pliku wygląda na już zaimportowane/)
  })

  it('para tylko z operacją z banku na tym koncie, której plan nie wziął; każda operacja raz; wiersze „nie importuj” się nie liczą', () => {
    const f = lista()
    const [row] = f.rows.filter((r) => !r.pending)
    const { after } = importOnto(withRows(f, [row!]), MBANK_ACCOUNT_ID, [])
    // The known row and a second purchase of the same day and amount (another description): the operation is the known
    // row's – the second one is no reimport.
    const second = { ...row!, description: `${row!.description} DRUGI` }
    expect(reimportSuspicion(planImport(withRows(f, [row!, second]), MBANK_ACCOUNT_ID, after, ctx()), after, emptyChoices())).toBeNull()
    // Two such purchases imported (keys :0 and :1); the file has the first one by its key and two reworded rows: the
    // known row's operation is not counted – 1 of 3, no question (2 of 3 were it counted).
    const twice = importOnto(withRows(f, [row!, row!]), MBANK_ACCOUNT_ID, []).after
    const known = planImport(withRows(f, [row!, ...reworded([second, { ...row!, description: `${row!.description} TRZECI` }])]), MBANK_ACCOUNT_ID, twice, ctx())
    expect(known.rows.map((p) => p.status)).toEqual(['known', 'new', 'new'])
    expect(reimportSuspicion(known, twice, emptyChoices())).toBeNull()
    // Two reworded rows of the same day and amount, one operation: one of them paired.
    const two = withRows(f, reworded([row!, { ...row!, description: `${row!.description} X` }]))
    const plan = planImport(two, MBANK_ACCOUNT_ID, after, ctx())
    expect(plan.rows.map((p) => p.status)).toEqual(['new', 'new'])
    expect(reimportSuspicion(plan, after, emptyChoices())).toBeNull()
    // Another account's operation of the day and amount: not this account's.
    const WALLET = `01KG4W${'0'.repeat(19)}1`
    const elsewhere = after.map((t) => ({ ...t, accountId: WALLET }))
    const one = withRows(f, reworded([row!]))
    expect(reimportSuspicion(planImport(one, MBANK_ACCOUNT_ID, elsewhere, ctx()), elsewhere, emptyChoices())).toBeNull()
    // The row left out of the import (`skip`): it does not come in – nothing to ask.
    const asked = planImport(one, MBANK_ACCOUNT_ID, after, ctx())
    expect(reimportSuspicion(asked, after, emptyChoices())).toEqual({ suspect: 1, total: 1 })
    expect(reimportSuspicion(asked, after, { ...emptyChoices(), skip: { [asked.rows[0]!.key]: true } })).toBeNull()
    // A hand-typed operation of the day and amount is no imported one (the plan joins those).
    const manual = after.map((t) => ({ ...t, bank: null }))
    const typed = planImport(withRows(f, reworded([row!])), MBANK_ACCOUNT_ID, manual, ctx())
    expect(typed.rows.map((p) => p.status)).toEqual(['merge'])
    // Even were it kept apart (a new row, the operation taken by no row): no imported one – nothing to ask.
    const apart = { ...typed, rows: typed.rows.map((p): RowPlan => (p.status === 'merge' ? { status: 'new', row: p.row, key: p.key, ...p.planned } : p)) }
    expect(reimportSuspicion(apart, manual, emptyChoices())).toBeNull()
  })
})

describe('G4-1 I1-2 (Q5): ten sam wiersz na dwóch kontach bez numeru rachunku w pliku – bez przenoszenia', () => {
  // A poor export of another bank (no balance, no transaction number): the same bus ticket bought the same day by two
  // people, each from their own account – one row of identical cells in both files.
  const m = csvMappingSchema.parse({ separator: ';', skipRows: 0, header: true, headers: ['Data', 'Opis', 'Kwota'], dateFormat: 'RRRR-MM-DD', decimal: ',', columns: { date: 0, description: 1, amount: 2 } })
  const A = '01KG4ACC000000000000000001'
  const B = '01KG4ACC000000000000000002'

  it('CSV innego banku: wiersz konta A nie jest przenoszony na B – druga operacja na B, para „do sprawdzenia” w duplikatach', () => {
    const fileA = parseMappedCsv('Data;Opis;Kwota\r\n2026-10-04;MPK BILET KOMUNIKACJI;-4,50\r\n2026-10-05;PIEKARNIA;-9,00\r\n', m)
    const onA = importOnto(fileA, A, [])
    expect(onA.result.create).toHaveLength(2)
    const fileB = parseMappedCsv('Data;Opis;Kwota\r\n2026-10-04;MPK BILET KOMUNIKACJI;-4,50\r\n', m)
    const onB = importOnto(fileB, B, onA.after)
    expect(onB.plan.rows.map((p) => p.status)).toEqual(['new'])
    expect(onB.result.update).toEqual([])
    expect(onB.result.create.map((t) => [t.accountId, t.amount])).toEqual([[B, -450]])
    // A's ticket stays on A.
    expect(onB.after.filter((t) => t.accountId === A)).toHaveLength(2)
    // The duplicates panel: the pair shown, not ticked – to check (two people, or one file imported twice).
    const dups = findDuplicates(onB.after, [])
    expect(dups.map((g) => [g.kind, g.ask, g.accountUnsure])).toEqual([['same-row', true, true]])
  })

  it('plik mBanku bez numeru rachunku (zamaskowany): też bez przenoszenia; z numerem – B35 jak dotąd', () => {
    const f = lista()
    const rows = f.rows.filter((r) => r.counterparty.startsWith('KOLEO')).slice(0, 2)
    const masked = withRows(f, rows)
    expect(masked.account).toMatch(/X{10}/)
    const WALLET = `01KG4W${'0'.repeat(19)}2`
    const wrong = importOnto(masked, WALLET, []).after
    const plan = planImport(masked, MBANK_ACCOUNT_ID, wrong, ctx())
    expect(plan.rows.map((p) => p.status)).toEqual(['new', 'new'])
    // The pair of each row in the duplicates panel – to check.
    const both = [...wrong, ...buildImport(plan, emptyChoices(), { now: NOW, makeId, rules: [] }).create]
    expect(findDuplicates(both, []).map((g) => [g.kind, g.ask, g.accountUnsure])).toEqual([
      ['same-row', true, true],
      ['same-row', true, true]
    ])
    // The file's number known (and none other there): this account's file went there by mistake – moved here (B35).
    const numbered = { ...masked, account: 'eKonto - 11 1111 1111 1111 1111 1111 1111' }
    const wrongNumbered = importOnto(numbered, WALLET, []).after
    expect(planImport(numbered, MBANK_ACCOUNT_ID, wrongNumbered, ctx()).rows.map((p) => [p.status, p.status === 'elsewhere' && p.move])).toEqual([
      ['elsewhere', true],
      ['elsewhere', true]
    ])
    // One of this account the user moved there on purpose (its key of this account): it stays there – no number needed.
    const right = importOnto(masked, MBANK_ACCOUNT_ID, []).after
    const moved = [{ ...right[0]!, accountId: WALLET }, right[1]!]
    expect(
      planImport(masked, MBANK_ACCOUNT_ID, moved, ctx())
        .rows.map((p) => [p.status, p.status === 'elsewhere' && p.move])
        .sort()
    ).toEqual([
      ['elsewhere', false],
      ['known', false]
    ])
  })

  it('przegląd R1 4: plik bez numeru, ale zapisane numery obu kont znane i równe – rachunek pewny, B35 jak dotąd', () => {
    const N = '22222222222222222222222222'
    const fileA = parseMappedCsv('Data;Opis;Kwota\r\n2026-10-04;MPK BILET KOMUNIKACJI;-4,50\r\n', m)
    const onA = importOnto(fileA, A, [])
    // Both accounts are one bank account (their numbers known from earlier files): A's row is this account's file
    // imported there by mistake – moved here, as with the number in the file.
    const same = planImport(fileA, B, onA.after, ctx({ accountNumbers: { [A]: N, [B]: N } }))
    expect(same.rows.map((p) => [p.status, p.status === 'elsewhere' && p.move])).toEqual([['elsewhere', true]])
    // One of them unknown, or another number: not sure – a second operation, never moved.
    expect(planImport(fileA, B, onA.after, ctx({ accountNumbers: { [A]: N } })).rows.map((p) => p.status)).toEqual(['new'])
    expect(planImport(fileA, B, onA.after, ctx({ accountNumbers: { [B]: N } })).rows.map((p) => p.status)).toEqual(['new'])
    expect(planImport(fileA, B, onA.after, ctx({ accountNumbers: { [A]: N, [B]: '33333333333333333333333333' } })).rows.map((p) => p.status)).toEqual(['new'])
  })

  it('panel duplikatów: ten sam wiersz na kontach jednego znanego rachunku – zaznaczony jak dotąd (bez „do sprawdzenia”)', () => {
    const f = lista()
    const rows = f.rows.filter((r) => r.counterparty.startsWith('KOLEO')).slice(0, 1)
    const WALLET = `01KG4W${'0'.repeat(19)}3`
    const one = withRows(f, rows)
    const both = [...importOnto(one, WALLET, []).after, ...importOnto(one, MBANK_ACCOUNT_ID, []).after]
    const N = '11111111111111111111111111'
    expect(findDuplicates(both, [], {}, { [WALLET]: N, [MBANK_ACCOUNT_ID]: N }).map((g) => [g.kind, !!g.ask, !!g.accountUnsure])).toEqual([['same-row', false, false]])
    // One of the accounts without a number: not sure – to check.
    expect(findDuplicates(both, [], {}, { [MBANK_ACCOUNT_ID]: N }).map((g) => [g.kind, !!g.ask, !!g.accountUnsure])).toEqual([['same-row', true, true]])
  })
})

describe('G4-1 I2-4: cel wpłaty domownika w podpisie propozycji – osobne grupy', () => {
  const IN = 'PRZELEW ZEWNĘTRZNY PRZYCHODZĄCY'
  const row = (amount: number, date: string): MbankRow => ({ line: 1, description: `ANNA TESTOWA, PRZELEW  ${IN}`, operation: IN, title: 'PRZELEW', accountNo: '', category: '', pending: false, balanceAfter: null, date, amount, counterparty: 'ANNA TESTOWA' })
  const fileOf = (rows: MbankRow[]): MbankFile => ({ format: 'lista', client: 'JAN KAPITAN', account: null, period: null, rows, skipped: [] })
  const ANNA = '01KG4ANNA00000000000000002'
  const anna = { id: ANNA, name: 'Anna', bankNames: ['ANNA TESTOWA'], inflow: 'income' as const, archived: false }
  const condRule = (over: Partial<ImportRule>): ImportRule =>
    importRuleSchema.parse({ id: makeId(), match: 'r', mode: 'conditions', combine: 'all', direction: 'in', label: 'r', kind: 'income', household: true, memberId: ANNA, categoryId: null, learned: false, hits: 0, updatedAt: NOW, ...over })

  it('do 100 zł „niezależny przychód”, powyżej – „spłata”: dwie grupy i dwa tematy; import zapisuje to, co pokazał podgląd', () => {
    const small = condRule({ inflowKind: 'income', conditions: [{ field: 'counterparty', value: 'anna testowa' }, { field: 'amount', min: null, max: 10000 }] })
    const big = condRule({ inflowKind: 'repay', conditions: [{ field: 'counterparty', value: 'anna testowa' }, { field: 'amount', min: 10001, max: null }] })
    const plan = planImport(fileOf([row(5000, '2026-11-02'), row(50000, '2026-11-03')]), MBANK_ACCOUNT_ID, [], ctx({ rules: [small, big], loans: [], members: [...settings.household.members, anna] }))
    const rows = plan.rows.filter((p): p is NewRow => p.status === 'new')
    expect(rows.map((p) => p.decision.inflowKind)).toEqual(['income', 'repay'])
    const groups = importGroups(plan)
    expect(groups.map((g) => [g.rows.map((p) => p.row.amount), g.proposed.inflowKind]).sort()).toEqual([
      [[5000], 'income'],
      [[50000], 'repay']
    ])
    expect(importThemes(groups)).toHaveLength(2)
    // A decision of one group – the other keeps its own.
    const choices = { ...emptyChoices(), groups: { [groups.find((g) => g.proposed.inflowKind === 'income')!.group]: { ...groups.find((g) => g.proposed.inflowKind === 'income')!.proposed } } }
    const out = buildImport(plan, choices, { now: NOW, makeId, rules: [small, big] })
    expect(out.create.map((t) => [t.amount, t.inflowKind ?? 'repay'])).toEqual([
      [5000, 'income'],
      [50000, 'repay']
    ])
  })

  it('ta sama osoba i ten sam cel – jedna grupa (bez „repay” zapisanego wprost i z nim)', () => {
    const repay = condRule({ inflowKind: 'repay', conditions: [{ field: 'counterparty', value: 'anna testowa' }, { field: 'amount', min: 10001, max: null }] })
    const plain = condRule({ conditions: [{ field: 'counterparty', value: 'anna testowa' }, { field: 'amount', min: null, max: 10000 }] })
    const plan = planImport(fileOf([row(5000, '2026-11-02'), row(50000, '2026-11-03')]), MBANK_ACCOUNT_ID, [], ctx({ rules: [plain, repay], loans: [], members: [...settings.household.members, anna] }))
    expect(importGroups(plan).map((g) => g.rows.length)).toEqual([2])
  })
})
