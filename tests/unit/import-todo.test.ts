/**
 * W3 (D167): the short list of an open file – what waits for the user, one row per shop, and the rest recognized; every
 * operation the button counts is in exactly one of the two, whatever was decided; a row decided stays where it was.
 */
import { describe, expect, it } from 'vitest'
import { createDefaultSettings } from '@shared/defaults'
import { planFor, type PlanSource } from '@shared/import/analyze'
import { payeeAsks } from '@shared/import/feePayee'
import type { MbankFile, MbankRow } from '@shared/import/mbank'
import { buildImport, importGroups, type Choice, type ImportChoices, type ImportPlan } from '@shared/import/reconcile'
import { containerSchema, defaultCategoryId, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Container, type Transaction } from '@shared/schema'
import { previewCounts, uncategorizedIn } from '../../src/renderer/features/import/counts'
import { decides, todoOf, type Todo } from '../../src/renderer/features/import/todo'

const NOW = '2026-12-24T09:00:00.000Z'
const fi = createDefaultSettings(NOW).settings
const EATING = defaultCategoryId(1, 2)
const CARD = 'ZAKUP PRZY UŻYCIU KARTY W KRAJU'
const PERIOD = { from: '2026-12-01', to: '2026-12-31' }

let seq = 0
const makeId = () => `01KTD${String(++seq).padStart(21, '0')}`
const choices = (over: Partial<ImportChoices> = {}): ImportChoices => ({ themes: {}, rememberThemes: {}, groups: {}, rows: {}, remember: {}, noMerge: {}, removeVanished: {}, restoreDeleted: {}, skip: {}, moveHere: {}, removeCopies: {}, implicit: {}, fees: {}, ...over })
const spent = (categoryId: string | null, over: Partial<Choice> = {}): Choice => ({ kind: 'expense', categoryId, refundable: false, household: false, memberId: null, advance: false, counterAccountId: null, ...over })
const tx = (over: Partial<Transaction>): Transaction => transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: makeId(), createdAt: NOW, updatedAt: NOW, date: '2026-12-19', accountId: MBANK_ACCOUNT_ID, amount: -1000, ...over })
const row = (date: string, counterparty: string, zl: number, over: Partial<MbankRow> = {}): MbankRow =>
  ({ line: 1, date, description: `${counterparty} ${CARD}`, operation: CARD, counterparty, title: '', accountNo: '', category: '', amount: Math.round(zl * 100), pending: false, balanceAfter: null, ...over }) as MbankRow
const planned = (rows: MbankRow[], transactions: Transaction[] = [], containers: Container[] = [], over: Partial<PlanSource> = {}): ImportPlan =>
  planFor({
    file: { format: 'lista', client: 'JAN KAPITAN', account: null, period: PERIOD, rows, skipped: [] } as unknown as MbankFile,
    accountId: MBANK_ACCOUNT_ID,
    source: { transactions, containers, loans: [], accounts: fi.accounts, categories: fi.categories, rules: [], aliases: {}, members: [], ownNames: ['JAN KAPITAN'], accountNumbers: {}, locked: new Set(), docked: new Set(), budgetStart: '2026-09-01', ...over },
    deletedKeys: new Set(),
    deletedRows: []
  })
const list = (plan: ImportPlan, c: ImportChoices = choices(), containers: Container[] = [], rests: ReadonlyMap<string, number> = new Map()): Todo =>
  todoOf({ plan, choices: c, groups: importGroups(plan, c.restoreDeleted), asks: payeeAsks({ plan, fees: { containers, start: '2026-09-01' }, transactions: [], today: '2026-12-24' }), rests, surplus: new Set() })
const what = (t: Todo) => t.items.map((i) => [i.kind, i.kind === 'group' ? i.g.label : i.kind === 'fee' ? i.ask.payee : i.kind === 'joined' ? i.label : i.kind === 'same' ? i.p.row.counterparty : '', i.settled])
/** Every operation on the button is in one place: in the list or among the recognized. */
const parts = (plan: ImportPlan, c: ImportChoices, t: Todo): number => {
  const r = t.recognized
  const o = r.other
  const taken = (keys: readonly string[]) => keys.filter((k) => !c.skip[k]).length
  const joinedOf = r.joined.length
  return r.groups.reduce((n, g) => n + taken(g.rows.map((p) => p.key)), 0) + joinedOf + o.sides + o.apart + o.settled + o.moved + o.copies + o.removed
}
const consistent = (plan: ImportPlan, c: ImportChoices, t: Todo) => {
  expect(t.recognized.count).toBe(parts(plan, c, t))
  const inList = previewCounts(plan, c).total - t.recognized.count
  expect(inList).toBeGreaterThanOrEqual(0)
  return inList
}

describe('todoOf: krótka lista pliku (W3)', () => {
  it('sklep z kilkoma operacjami to jeden wiersz; rozpoznane osobno; suma zgadza się z przyciskiem', () => {
    const plan = planned([row('2026-12-19', 'WERANDA GORNA', -58), row('2026-12-21', 'WERANDA GORNA', -12), row('2026-12-15', 'KRYSZTAL 7 WARSZAWA', -99), row('2026-12-16', 'BIEDRONKA 1 WARSZAWA', -40), row('2026-12-17', 'BIEDRONKA 1 WARSZAWA', -41)])
    const c = choices()
    const t = list(plan, c)
    expect(what(t)).toEqual([['group', 'KRYSZTAL 7 WARSZAWA', false], ['group', 'WERANDA GORNA', false]])
    expect(t.open).toBe(2)
    expect(t.recognized.count).toBe(2)
    expect(t.recognized.groups.map((g) => g.g.label)).toEqual(['Biedronka'])
    expect(consistent(plan, c, t)).toBe(3)
  })

  it('decyzja zostawia wiersz na miejscu; bez kategorii nic nie rozstrzyga; pominięty jest rozstrzygnięty', () => {
    const plan = planned([row('2026-12-19', 'WERANDA GORNA', -58), row('2026-12-15', 'KRYSZTAL 7 WARSZAWA', -99)])
    const g = (name: string) => importGroups(plan).find((x) => x.label === name)!
    const before = list(plan)
    const c = choices({ groups: { [g('KRYSZTAL 7 WARSZAWA').group]: spent(EATING) } })
    const after = list(plan, c)
    expect(after.items.map((i) => i.id)).toEqual(before.items.map((i) => i.id))
    expect([after.open, what(after)[0]]).toEqual([1, ['group', 'KRYSZTAL 7 WARSZAWA', true]])
    expect(list(plan, choices({ groups: { [g('WERANDA GORNA').group]: spent(null) } })).open).toBe(2)
    const skip = choices({ skip: Object.fromEntries(g('WERANDA GORNA').rows.map((p) => [p.key, true])) })
    expect(list(plan, skip).open).toBe(1)
    expect(consistent(plan, skip, list(plan, skip))).toBe(1)
    // A theme's decision (made in the details) settles its shops too.
    expect(list(plan, choices({ themes: { [g('WERANDA GORNA').theme]: spent(EATING) } })).items.find((i) => i.kind === 'group' && i.g.label === 'WERANDA GORNA')!.settled).toBe(true)
    // A member's purchase needs no category.
    expect(decides(spent(null, { refundable: true }))).toBe(true)
  })

  it('możliwy duplikat z pytaniem: do odpowiedzi; „To samo” i „Zostaw obie” zamykają go, a operacja jest policzona raz', () => {
    const own = tx({ date: '2026-12-15', amount: -4800, counterparty: 'KINO', categoryId: EATING })
    const plan = planned([row('2026-12-18', 'ZZ SALA TESTOWA', -48)], [own])
    const p = plan.rows[0]!
    expect(p.status === 'merge' && [p.ask, p.loose]).toEqual([true, 'name'])
    const t = list(plan)
    expect(what(t)).toEqual([['same', 'ZZ SALA TESTOWA', false]])
    const same = choices({ noMerge: { [p.key]: false } })
    expect(list(plan, same).open).toBe(0)
    expect([previewCounts(plan, same).merged, consistent(plan, same, list(plan, same))]).toEqual([1, 1])
    // Kept apart, the bank's one is a shop's nobody described: its category is asked in the same row.
    const both = choices({ noMerge: { [p.key]: true } })
    const asked = list(plan, both)
    expect(asked.items.map((i) => i.kind === 'same' && [i.lacks, i.settled])).toEqual([[true, false]])
    const described = choices({ noMerge: { [p.key]: true }, rows: { [p.key]: spent(EATING) } })
    expect(list(plan, described).open).toBe(0)
    expect(consistent(plan, described, list(plan, described))).toBe(1)
    expect(buildImport(plan, described, { now: NOW, makeId, rules: [] }).create.map((x) => x.categoryId)).toEqual([EATING])
  })

  it('połączone przez aplikację mimo innej nazwy: na liście, już rozstrzygnięte, z drogą powrotną; pewne – w rozpoznanych', () => {
    const loose = tx({ date: '2026-12-18', amount: -3500, counterparty: 'BLIK 48501', categoryId: EATING })
    const sure = tx({ date: '2026-12-10', amount: -2000, counterparty: 'APTEKA DOZ', categoryId: EATING })
    const plan = planned([row('2026-12-18', 'DOBRY ZAKATEK', -35), row('2026-12-11', 'APTEKA DOZ', -20)], [loose, sure])
    const t = list(plan)
    expect(what(t)).toEqual([['same', 'DOBRY ZAKATEK', true]])
    expect([t.open, t.recognized.count, t.recognized.joined.length]).toEqual([0, 1, 1])
    // Taken apart by the user it stays among the recognized, with its way back.
    const apart = choices({ noMerge: { [t.recognized.joined[0]!.key]: true } })
    expect(list(plan, apart).recognized.joined).toHaveLength(1)
    consistent(plan, apart, list(plan, apart))
  })

  it('wpis ręczny bez kategorii połączony z bankiem (T995): do opisania; opisany zostaje na liście, a „bez kategorii” spada', () => {
    const typed = tx({ date: '2026-12-18', amount: -3500, counterparty: 'KIOSK NOWAK' })
    const plan = planned([row('2026-12-19', 'KIOSK NOWAK', -35)], [typed])
    const t = list(plan)
    expect(what(t)).toEqual([['joined', 'KIOSK NOWAK', false]])
    expect(uncategorizedIn(plan, choices(), importGroups(plan))).toBe(1)
    const c = choices({ rows: { [plan.rows[0]!.key]: spent(EATING) } })
    expect(what(list(plan, c))).toEqual([['joined', 'KIOSK NOWAK', true]])
    expect(uncategorizedIn(plan, c, importGroups(plan))).toBe(0)
    expect(consistent(plan, c, list(plan, c))).toBe(1)
    // The same shop on the list already: described with it, no second row.
    const two = planned([row('2026-12-19', 'KIOSK NOWAK', -35), row('2026-12-21', 'KIOSK NOWAK', -8)], [typed])
    expect(what(list(two))).toEqual([['group', 'KIOSK NOWAK', false]])
    consistent(two, choices(), list(two))
  })

  it('pytanie o stałą opłatę zamiast wiersza sklepu; „Nie” – sklep wraca do opisania, „Tak” – nic do kategorii', () => {
    const gym = containerSchema.parse({ schemaVersion: SCHEMA_VERSION, id: makeId(), createdAt: '2026-12-01T09:00:00.000Z', updatedAt: NOW, name: 'Siłownia', amount: 13900, dueMonth: '2026-12', dueDay: 20, categoryId: EATING, counterparty: '' })
    const plan = planned([row('2026-12-19', 'CALYPSO', -139), row('2026-12-17', 'CALYPSO', -9)], [], [gym])
    const t = list(plan, choices(), [gym])
    expect(what(t)).toEqual([['fee', 'CALYPSO', false], ['group', 'CALYPSO', false]])
    // The other payment of the same shop only.
    expect(t.items[1]!.kind === 'group' && t.items[1]!.rows.map((p) => p.row.amount)).toEqual([-900])
    const id = t.items[0]!.id
    const yes = choices({ fees: { [id]: true } })
    expect(what(list(plan, yes, [gym]))).toEqual([['fee', 'CALYPSO', true], ['group', 'CALYPSO', false]])
    expect(consistent(plan, yes, list(plan, yes, [gym]))).toBe(2)
    const no = choices({ fees: { [id]: false } })
    const refused = list(plan, no, [gym])
    expect(what(refused)).toEqual([['fee', 'CALYPSO', true], ['group', 'CALYPSO', false]])
    expect(refused.items[1]!.kind === 'group' && refused.items[1]!.rows).toHaveLength(2)
    expect(consistent(plan, no, refused)).toBe(2)
  })

  it('wpłata domownika: pytanie tylko z resztą ponad dług', () => {
    const member = { id: makeId(), name: 'Ola', bankNames: ['ALEKSANDRA TESTOWA'], inflow: 'ask' as const, archived: false, via: null, opening: { owed: 0, deposit: 0 } }
    const plan = planned([row('2026-12-20', 'ALEKSANDRA TESTOWA', 150, { operation: 'PRZELEW ZEWNĘTRZNY PRZYCHODZĄCY' })], [], [], { members: [member] as never })
    const g = importGroups(plan)[0]!
    expect([g.source, g.proposed.household]).toEqual(['none', true])
    expect(list(plan, choices(), [], new Map([[g.group, 0]])).items).toEqual([])
    const asked = list(plan, choices(), [], new Map([[g.group, 5000]]))
    expect(what(asked)).toEqual([['group', 'ALEKSANDRA TESTOWA', false]])
    const answered = choices({ groups: { [g.group]: { ...g.proposed, advance: true } } })
    expect(what(list(plan, answered))).toEqual([['group', 'ALEKSANDRA TESTOWA', true]])
  })
})
