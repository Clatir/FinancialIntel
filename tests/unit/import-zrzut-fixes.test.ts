/**
 * Fixes after the review R1 of 1.26.0 (import from a screenshot, D118): the plan of a screenshot's rows (T810, T811),
 * the hand-typed entries read with the recognition's misreadings (T811), the duplicates panel across accounts (T814),
 * the import's log and its „Cofnij” of „Cofnij” (T813), a row of 0 zł (T814). After the review R2: „the same screenshot
 * again” only with another operation of that import, its days of the dates as read (T816); the days a screenshot shows
 * whole (T817); a row maybe in the budget ticked joins its typed entry (T818); the misreadings in the duplicates panel and
 * the planned payments (T811). The store's part – the preview, the phone, the import itself – in
 * `import-zrzut-fixes-store.test.ts`.
 */
import { describe, expect, it } from 'vitest'
import { categoryIndex } from '@shared/calc/operations'
import { createDefaultSettings } from '@shared/defaults'
import { importBatch, settingsRedone, settingsUndone, type BatchFacts } from '@shared/import/batch'
import { deletedBankRows } from '@shared/import/deleted'
import { findDuplicates } from '@shared/import/duplicates'
import { keyKindOf, keyOccurrence, parseMbank, type MbankFile } from '@shared/import/mbank'
import { buildImport, coverageOf, createsRow, importGroups, planImport, reimportSuspicion, type ImportChoices, type RowPlan } from '@shared/import/reconcile'
import { screenFile } from '@shared/import/screen/file'
import type { ScreenRow } from '@shared/import/screen/types'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION, scheduledSchema, transactionSchema, type Transaction } from '@shared/schema'
import { scheduledDays } from '@shared/calc/scheduled'
import { planFromWire, planToWire } from '@shared/import/analyze'

const settings = createDefaultSettings('2026-01-01T00:00:00.000Z').settings
const ctx = () => ({ rules: [], ownNames: ['JAN KAPITAN'], categories: categoryIndex(settings.categories) })
const XTB = '01K4XTB0000000000000000001'
let seq = 0
const makeId = () => `01K7${String(++seq).padStart(22, '0')}`
const emptyChoices = (): ImportChoices => ({ themes: {}, rememberThemes: {}, groups: {}, rows: {}, remember: {}, noMerge: {}, removeVanished: {}, restoreDeleted: {}, skip: {}, moveHere: {} })
let clock = 0
/** Each import its own time (`bank.importedAt` tells the imports apart). */
const nextNow = () => `2026-12-11T1${Math.floor(clock / 60) % 10}:${String(clock++ % 60).padStart(2, '0')}:00.000Z`

const shotRow = (date: string, name: string, amount: number): ScreenRow => ({ date, time: null, name, amount, category: '', cancelled: false, doubt: null, text: `${name} ${amount}` })
const shot = (rows: Array<[string, string, number]>): MbankFile => screenFile(rows.map(([d, n, a]) => shotRow(d, n, a)))
/** A screenshot with rows on its list not taken (unticked – `take: false`, T817). */
const shotLeft = (rows: Array<[string, string, number]>, left: Array<[string, string, number]>): MbankFile =>
  screenFile([...rows.map(([d, n, a]) => shotRow(d, n, a)), ...left.map(([d, n, a]) => ({ ...shotRow(d, n, a), take: false }))])

function lista(rows: Array<[string, string, number]>, from = '2026-12-01', to = '2026-12-11'): MbankFile {
  const pl = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`
  const zl = (g: number) => `${g < 0 ? '-' : ''}${Math.floor(Math.abs(g) / 100)},${String(Math.abs(g) % 100).padStart(2, '0')}`
  const lines = ['#Klient;;;', 'JAN KAPITAN;;;', '#Za okres:;;;', `${pl(from)};${pl(to)};;`, '#Data operacji;#Opis operacji;#Kategoria;#Kwota']
  for (const [date, desc, amount] of rows) lines.push(`${pl(date)};${desc};;${zl(amount)} PLN`)
  return parseMbank(`${lines.join('\r\n')}\r\n`)
}

function importOnto(f: MbankFile, existing: readonly Transaction[], opts: { account?: string; choices?: (plan: ReturnType<typeof planImport>) => ImportChoices; deleted?: { keys?: ReadonlySet<string>; rows?: Parameters<typeof planImport>[5] } } = {}) {
  const account = opts.account ?? XTB
  const plan = planImport(f, account, existing, ctx(), opts.deleted?.keys, opts.deleted?.rows)
  const choices = opts.choices?.(plan) ?? emptyChoices()
  const result = buildImport(plan, choices, { now: nextNow(), makeId, rules: [] })
  const byId = new Map(existing.map((t) => [t.id, t]))
  for (const t of result.update) byId.set(t.id, t)
  for (const t of result.create) byId.set(t.id, t)
  for (const id of result.remove) byId.delete(id)
  return { plan, choices, result, after: [...byId.values()] }
}
const statuses = (plan: { rows: readonly RowPlan[] }) => plan.rows.map((p) => p.status)
const maybeOf = (plan: { rows: readonly RowPlan[] }) => plan.rows.filter((p): p is Extract<RowPlan, { status: 'maybe' }> => p.status === 'maybe')
const takeMaybes = (plan: { rows: readonly RowPlan[] }): ImportChoices => ({ ...emptyChoices(), restoreDeleted: Object.fromEntries(maybeOf(plan).map((p) => [p.key, true])) })

// The ticket of the review (R1 1): two alike the same day; the first screenshot shows the first at its bottom (its earliest
// day), the second shows the other at its top (its latest day) – the parts of 5.12 they show may be two tickets.
const SHOT_1: Array<[string, string, number]> = [
  ['2026-12-07', 'Sklep Ola', -2499],
  ['2026-12-06', 'Kawiarnia Mokka', -1250],
  ['2026-12-05', 'Bilet ZTM', -440]
]
const SHOT_2: Array<[string, string, number]> = [
  ['2026-12-05', 'Bilet ZTM', -440],
  ['2026-12-04', 'Apteka Pod Lipą', -1999],
  ['2026-12-03', 'Kiosk Ruch', -500]
]

describe('R1 1 (T810): identyczne wiersze dnia w dwóch zrzutach – „może już jest w budżecie”, nie cicho znane', () => {
  it('zrzut 1 z biletem na dole, zrzut 2 z biletem na górze: bilet niepewny, domyślnie nie wchodzi; zaznaczony – nowa operacja z własnym kluczem', () => {
    const first = importOnto(shot(SHOT_1), [])
    expect(first.result.create).toHaveLength(3)
    const ticket = first.after.find((t) => t.counterparty === 'Bilet ZTM')!
    const second = importOnto(shot(SHOT_2), first.after)
    expect(statuses(second.plan)).toEqual(['maybe', 'new', 'new'])
    const [maybe] = maybeOf(second.plan)
    // The pair to check: the row and the operation it may be.
    expect(maybe!.tx.id).toBe(ticket.id)
    // Its own key (the next occurrence free on the account), never the operation's: ticked, the two never share a key.
    expect(maybe!.key).not.toBe(ticket.bank!.key)
    expect([keyKindOf(maybe!.key), keyOccurrence(maybe!.key)]).toEqual(['scr', 1])
    // Not ticked: nothing of it written, counted with the known ones.
    expect(second.result.create.map((t) => t.counterparty)).toEqual(['Kiosk Ruch', 'Apteka Pod Lipą'])
    expect(second.result.counts).toMatchObject({ created: 2, known: 1 })
    expect(createsRow(maybe!, second.choices)).toBe(false)
    expect(importGroups(second.plan, second.choices.restoreDeleted).flatMap((g) => g.rows.map((p) => p.key))).not.toContain(maybe!.key)

    // Ticked („to inna operacja”): a new operation under its own key, decided as a new row (its group).
    const taken = importOnto(shot(SHOT_2), first.after, { choices: takeMaybes })
    expect(taken.result.create.map((t) => t.counterparty).sort()).toEqual(['Apteka Pod Lipą', 'Bilet ZTM', 'Kiosk Ruch'])
    const again = taken.result.create.find((t) => t.counterparty === 'Bilet ZTM')!
    expect(again.bank!.key).toBe(maybeOf(taken.plan)[0]!.key)
    expect(importGroups(taken.plan, taken.choices.restoreDeleted).some((g) => g.rows.some((p) => p.key === again.bank!.key))).toBe(true)
    expect(reimportSuspicion(taken.plan, first.after, taken.choices)).toBeNull()
    // The second screenshot again, both tickets in the budget: its ticket is its own (an import it showed whole) – known,
    // nothing to ask, nothing new.
    const repeat = importOnto(shot(SHOT_2), taken.after)
    expect(statuses(repeat.plan)).toEqual(['known', 'known', 'known'])
    expect(repeat.plan.rows[0]!.status === 'known' && repeat.plan.rows[0]!.tx.id).toBe(again.id)
    expect([repeat.result.create.length, repeat.result.update.length]).toEqual([0, 0])
    // And the first one again: its own ticket.
    const back = importOnto(shot(SHOT_1), taken.after)
    expect(statuses(back.plan)).toEqual(['known', 'known', 'known'])
    expect(back.plan.rows[2]!.status === 'known' && back.plan.rows[2]!.tx.id).toBe(ticket.id)
  })

  it('ten sam zrzut drugi raz (także zrzut z jednego dnia, nazwa przeczytana inaczej): wszystko znane, bez pytań', () => {
    const first = importOnto(shot(SHOT_1), [])
    expect(statuses(importOnto(shot(SHOT_1), first.after).plan)).toEqual(['known', 'known', 'known'])
    // One day only (the earliest and the latest at once): sure only as the same screenshot again.
    const day = importOnto(shot([['2026-12-05', 'Bilet ZTM', -440], ['2026-12-05', 'Bilet ZTM', -440]]), [])
    expect(statuses(importOnto(shot([['2026-12-05', 'Bilet ZTM', -440], ['2026-12-05', 'Bilet ZTM', -440]]), day.after).plan)).toEqual(['known', 'known'])
    expect(statuses(importOnto(shot([['2026-12-05', 'Bilet ZTM', -440], ['2026-12-05', 'Bi1et ZTM', -440]]), day.after).plan)).toEqual(['known', 'known'])
  })

  it('dzień ucięty po tej samej stronie w obu zrzutach (oba najwcześniejsze) – części jedna w drugiej: znane, reszta nowa', () => {
    const first = importOnto(shot([['2026-12-09', 'Kiosk Ruch', -500], ['2026-12-07', 'Sklep Ola', -2499], ['2026-12-05', 'Bilet ZTM', -440]]), [])
    // Another screenshot (not all of the first one): the ticket on its earliest day again – the newest rows of that day in both.
    const second = importOnto(shot([['2026-12-08', 'Apteka Pod Lipą', -1999], ['2026-12-07', 'Sklep Ola', -2499], ['2026-12-05', 'Bilet ZTM', -440], ['2026-12-05', 'Bilet ZTM', -440]]), first.after)
    expect(statuses(second.plan)).toEqual(['new', 'known', 'known', 'new'])
  })

  it('dzień cały w nowym zrzucie (między jego pierwszym a ostatnim dniem): liczy się jak w pliku banku – znane i nowe bez pytań', () => {
    const first = importOnto(shot([['2026-12-07', 'Kiosk Ruch', -500], ['2026-12-05', 'Bilet ZTM', -440]]), [])
    const second = importOnto(shot([['2026-12-06', 'Apteka Pod Lipą', -1999], ['2026-12-05', 'Bilet ZTM', -440], ['2026-12-05', 'Bilet ZTM', -440], ['2026-12-04', 'Sklep Ola', -2499]]), first.after)
    expect(statuses(second.plan)).toEqual(['new', 'known', 'new', 'new'])
  })

  it('dzień cały we wcześniejszym zrzucie: wiersz nowego z brzegu jest jedną z tamtych operacji – znany', () => {
    const first = importOnto(shot([['2026-12-07', 'Kiosk Ruch', -500], ['2026-12-05', 'Bilet ZTM', -440], ['2026-12-05', 'Bilet ZTM', -440], ['2026-12-03', 'Sklep Ola', -2499]]), [])
    const second = importOnto(shot([['2026-12-05', 'Bilet ZTM', -440], ['2026-12-04', 'Apteka Pod Lipą', -1999]]), first.after)
    expect(statuses(second.plan)).toEqual(['known', 'new'])
  })

  it('operacja potwierdzona plikiem banku (lista po zrzucie) albo z pliku banku: liczy się cały dzień – znana, bez pytań', () => {
    const first = importOnto(shot(SHOT_1), [])
    const list = importOnto(lista([['2026-12-05', 'BILET ZTM WARSZAWA  ZAKUP PRZY UŻYCIU KARTY W KRAJU', -440]]), first.after)
    expect(statuses(list.plan)).toEqual(['known'])
    expect(statuses(importOnto(shot(SHOT_2), list.after).plan)).toEqual(['known', 'new', 'new'])
    const fromList = importOnto(lista([['2026-12-05', 'BILET ZTM  ZAKUP PRZY UŻYCIU KARTY W KRAJU', -440]]), [])
    expect(statuses(importOnto(shot(SHOT_2), fromList.after).plan)).toEqual(['known', 'new', 'new'])
  })

  it('plik banku po zrzutach – bez zmian (pełny okres): lista z dwoma biletami zna oba', () => {
    const first = importOnto(shot(SHOT_1), [])
    const taken = importOnto(shot(SHOT_2), first.after, { choices: takeMaybes })
    const list = importOnto(
      lista([
        ['2026-12-05', 'BILET ZTM  ZAKUP PRZY UŻYCIU KARTY W KRAJU', -440],
        ['2026-12-05', 'BILET ZTM  ZAKUP PRZY UŻYCIU KARTY W KRAJU', -440]
      ]),
      taken.after
    )
    expect(statuses(list.plan)).toEqual(['known', 'known'])
    expect(list.result.create).toHaveLength(0)
  })
})

describe('R1 2 (T811, T817): zrzut nie pokrywa dnia, którego wiersze nie zostały wzięte', () => {
  // Rows of 4.12 not taken (the review's list, unticked) – the screenshot's first and last day are 3.12 and 8.12.
  const NEXT: Array<[string, string, number]> = [
    ['2026-12-08', 'Kiosk Ruch', -500],
    ['2026-12-06', 'Bolt', -1249],
    ['2026-12-03', 'Apteka Pod Lipą', -1999]
  ]
  const nextShot = () => shotLeft(NEXT, [['2026-12-04', 'Bolt', -1249]])
  it('Bolt 4.12 z pliku mBanku i osobno z wcześniejszego zrzutu; nowy zrzut z odznaczonym 4.12 i Boltem 6.12 – nowy, nie „znany”', () => {
    const fromList = importOnto(lista([['2026-12-04', 'BOLT.EU  ZAKUP PRZY UŻYCIU KARTY - INTERNET', -1249]]), [])
    expect(statuses(importOnto(nextShot(), fromList.after).plan)).toEqual(['new', 'new', 'new'])
    const fromShot = importOnto(shot([['2026-12-04', 'Bolt', -1249]]), [])
    expect(statuses(importOnto(nextShot(), fromShot.after).plan)).toEqual(['new', 'new', 'new'])
  })

  it('usunięty Bolt 4.12 (z listy, ze zrzutu) nie zatrzymuje Bolta 6.12 nowego zrzutu', () => {
    for (const f of [lista([['2026-12-04', 'BOLT.EU  ZAKUP PRZY UŻYCIU KARTY - INTERNET', -1249]]), shot([['2026-12-04', 'Bolt', -1249]])]) {
      const gone = importOnto(f, []).after[0]!
      const deleted = deletedBankRows([{ id: gone.id, savedAt: '2026-12-11T12:00:00.000Z', record: gone }], [], new Set())
      expect(statuses(importOnto(nextShot(), [], { deleted: { keys: deleted.keys, rows: deleted.rows } }).plan)).toEqual(['new', 'new', 'new'])
    }
  })

  it('dzień, który zrzut pokazuje: dalej ±3 dni do pliku banku (data w banku bywa inna); plik banku po zrzucie – pełny okres', () => {
    const fromList = importOnto(lista([['2026-12-04', 'BOLT.EU  ZAKUP PRZY UŻYCIU KARTY - INTERNET', -1249]]), [])
    expect(statuses(importOnto(shot([['2026-12-04', 'Kiosk Ruch', -500], ['2026-12-03', 'Bolt', -1249]]), fromList.after).plan)).toEqual(['new', 'known'])
    // The other way round: the list's period covers the screenshot's rows of any of its days.
    const fromShot = importOnto(shot(NEXT), [])
    const list = importOnto(lista([['2026-12-06', 'BOLT.EU  ZAKUP PRZY UŻYCIU KARTY - INTERNET', -1249], ['2026-12-07', 'KIOSK RUCH  ZAKUP PRZY UŻYCIU KARTY W KRAJU', -500]]), fromShot.after)
    expect(statuses(list.plan)).toEqual(['known', 'known'])
  })
})

describe('R1 4 (T811): wpis ręczny i nazwa przeczytana z błędem', () => {
  const manual = (counterparty: string, amount: number): Transaction =>
    transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: makeId(), createdAt: '2026-12-06T20:00:00.000Z', updatedAt: '2026-12-06T20:00:00.000Z', date: '2026-12-06', time: '19:00', accountId: XTB, amount, counterparty })

  it('„Googie” ze zrzutu łączy się z ręcznym „Google” tej samej kwoty – pewnie, bez pytania', () => {
    const own = manual('Google', -4599)
    const { plan, result } = importOnto(shot([['2026-12-06', 'Googie', -4599]]), [own])
    expect(plan.rows.map((p) => [p.status, p.status === 'merge' ? [p.tx.id, p.loose ?? null, !!p.ask] : null])).toEqual([['merge', [own.id, null, false]]])
    expect([result.counts.merged, result.create.length]).toEqual([1, 0])
  })

  it('kwota o grosze inna (możliwy duplikat) i nazwa z błędem – łączona jak podobna nazwa; inna nazwa – dalej pytanie', () => {
    const own = manual('Google', -4600)
    const { plan } = importOnto(shot([['2026-12-06', 'Googie', -4599]]), [own])
    expect(plan.rows.map((p) => (p.status === 'merge' ? [p.loose, !!p.ask] : p.status))).toEqual([['amount', false]])
    // A bank's file reads its names right: no tolerance there.
    expect(statuses(importOnto(lista([['2026-12-06', 'GOOGIE  ZAKUP PRZY UŻYCIU KARTY - INTERNET', -4599]]), [manual('Google', -4600)]).plan)).toEqual(['new'])
  })
})

describe('R1 6 (T814): panel duplikatów – zrzut na dwóch kontach to dwie operacje', () => {
  it('ten sam wiersz zrzutu (data, nazwa, kwota) na dwóch kontach – bez pary „ten sam wiersz”; plik banku na dwóch kontach – dalej para', () => {
    const rows: Array<[string, string, number]> = [['2026-12-05', 'Bilet ZTM', -440]]
    const a = importOnto(shot(rows), []).after
    const b = importOnto(shot(rows), [], { account: MBANK_ACCOUNT_ID }).after
    expect(findDuplicates([...a, ...b], []).filter((g) => g.kind === 'same-row')).toEqual([])
    const listRows: Array<[string, string, number]> = [['2026-12-05', 'BILET ZTM  ZAKUP PRZY UŻYCIU KARTY W KRAJU', -440]]
    const la = importOnto(lista(listRows), []).after
    const lb = importOnto(lista(listRows), [], { account: MBANK_ACCOUNT_ID }).after
    expect(findDuplicates([...la, ...lb], []).filter((g) => g.kind === 'same-row')).toHaveLength(1)
  })
})

describe('R1 7 (T813): „Cofnij” cofnięcia importu zrzutu nie dopisuje wpisu do dziennika importów', () => {
  const NONE = { lastImport: null, coveredTo: null, accountNumber: null, inflows: {} }
  const facts = (over: Partial<BatchFacts>): BatchFacts => ({
    id: makeId(),
    at: '2026-12-11T12:00:00.000Z',
    savedAt: '2026-12-11T12:00:05.000Z',
    machine: 'PC',
    accountId: XTB,
    fileName: 'zrzut.png',
    period: null,
    counts: {},
    created: [],
    updated: [],
    removed: [],
    rulesBefore: [],
    rulesAfter: [],
    before: NONE,
    after: NONE,
    ownName: null,
    ...over
  })
  it('zrzut (nie ustawił „ostatniego importu”): cofnięcie i „Cofnij” zostawiają dziennik bez zmian; plik banku – wpis wraca jak dotąd', () => {
    const shotBatch = importBatch(facts({}))
    const s = { ...settings, import: { ...settings.import, log: { '2026-12-01T08:00:00.000Z': MBANK_ACCOUNT_ID } } }
    expect(settingsUndone(s, shotBatch).import.log).toEqual(s.import.log)
    expect(settingsRedone(s, shotBatch).import.log).toEqual(s.import.log)
    const at = '2026-12-11T13:00:00.000Z'
    const fileBatch = importBatch(facts({ at, accountId: MBANK_ACCOUNT_ID, after: { ...NONE, lastImport: at } }))
    const imported = { ...s, import: { ...s.import, lastImport: { [MBANK_ACCOUNT_ID]: at }, log: { ...s.import.log, [at]: MBANK_ACCOUNT_ID } } }
    const undone = settingsUndone(imported, fileBatch)
    expect(undone.import.log).toEqual(s.import.log)
    expect(settingsRedone(undone, fileBatch).import.log).toEqual(imported.import.log)
  })
})

describe('R1 9 (T814): wiersz 0,00 zł nie wchodzi do pliku zrzutu', () => {
  it('kwota 0 – jak brak kwoty: pominięta, numery wierszy po kolei', () => {
    const f = screenFile([shotRow('2026-12-05', 'Zero', 0), shotRow('2026-12-05', 'Bilet ZTM', -440)])
    expect(f.rows.map((r) => [r.line, r.counterparty])).toEqual([[1, 'Bilet ZTM']])
  })
})

// ------------------------------------------------------------------ the review R2

const typed = (counterparty: string, amount: number, date: string, accountId = XTB): Transaction =>
  transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, id: makeId(), createdAt: `${date}T20:00:00.000Z`, updatedAt: `${date}T20:00:00.000Z`, date, time: '19:00', accountId, amount, counterparty })

describe('R2 1 (T816): „ten sam zrzut jeszcze raz” tylko z inną operacją tamtego importu; jego dni z dat odczytanych', () => {
  const B: Array<[string, string, number]> = [
    ['2026-12-06', 'Kiosk Ruch', -500],
    ['2026-12-05', 'Bilet ZTM', -440]
  ]

  it('zrzut A wniósł tylko bilet (dzień na górze A), zrzut B pokazuje ten dzień na dolnym brzegu z drugim biletem – do sprawdzenia, nie znany', () => {
    // A: the ticket on its latest day, its other row known from the bank's list – A brought the ticket alone.
    const list = importOnto(lista([['2026-12-04', 'SKLEP OLA  ZAKUP PRZY UŻYCIU KARTY W KRAJU', -2499]]), [])
    const a = importOnto(shot([['2026-12-05', 'Bilet ZTM', -440], ['2026-12-04', 'Sklep Ola', -2499]]), list.after)
    expect(statuses(a.plan)).toEqual(['new', 'known'])
    const b = importOnto(shot(B), a.after)
    expect(statuses(b.plan)).toEqual(['new', 'maybe'])
    expect(b.result.create.map((t) => t.counterparty)).toEqual(['Kiosk Ruch'])
    // A of the ticket alone: the same.
    const one = importOnto(shot([['2026-12-05', 'Bilet ZTM', -440]]), [])
    expect(statuses(importOnto(shot(B), one.after).plan)).toEqual(['new', 'maybe'])
  })

  it('pozostałe operacje tamtego importu usunięte albo przeniesione na inne konto – to nie „ten sam zrzut”', () => {
    const a = importOnto(shot([['2026-12-05', 'Bilet ZTM', -440], ['2026-12-04', 'Apteka Pod Lipą', -1999]]), [])
    expect(statuses(importOnto(shot(B), a.after).plan)).toEqual(['new', 'maybe'])
    const deleted = a.after.filter((t) => t.counterparty !== 'Apteka Pod Lipą')
    expect(statuses(importOnto(shot(B), deleted).plan)).toEqual(['new', 'maybe'])
    const moved = a.after.map((t) => (t.counterparty === 'Apteka Pod Lipą' ? { ...t, accountId: MBANK_ACCOUNT_ID } : t))
    expect(statuses(importOnto(shot(B), moved).plan)).toEqual(['new', 'maybe'])
  })

  it('data operacji zmieniona przez Ciebie nie poszerza dni tamtego zrzutu (dni z kluczy wierszy, nie z dat operacji)', () => {
    // A: the ticket on its latest day (3–5.12).
    const a = importOnto(shot([['2026-12-05', 'Bilet ZTM', -440], ['2026-12-04', 'Apteka Pod Lipą', -1999], ['2026-12-03', 'Sklep Ola', -2499]]), [])
    expect(statuses(importOnto(shot(B), a.after).plan)).toEqual(['new', 'maybe'])
    // Sklep Ola moved by the user to 7.12: A showed 3–5.12 still – the ticket's day on its top, not within it.
    const edited = a.after.map((t) => (t.counterparty === 'Sklep Ola' ? { ...t, date: '2026-12-07' } : t))
    expect(statuses(importOnto(shot(B), edited).plan)).toEqual(['new', 'maybe'])
  })

  it('jednowierszowy zrzut drugi raz: do sprawdzenia, domyślnie niebrany – nic nie wchodzi bez Twojej decyzji; zrzut kilku operacji – znany jak dotąd', () => {
    const ticket: Array<[string, string, number]> = [['2026-12-05', 'Bilet ZTM', -440]]
    const first = importOnto(shot(ticket), [])
    const again = importOnto(shot(ticket), first.after)
    expect(statuses(again.plan)).toEqual(['maybe'])
    expect([again.result.create.length, again.result.update.length, again.result.counts.known]).toEqual([0, 0, 1])
    expect(reimportSuspicion(again.plan, first.after, again.choices)).toBeNull()
    const two: Array<[string, string, number]> = [['2026-12-05', 'Bilet ZTM', -440], ['2026-12-04', 'Apteka Pod Lipą', -1999]]
    const both = importOnto(shot(two), [])
    expect(statuses(importOnto(shot(two), both.after).plan)).toEqual(['known', 'known'])
  })
})

describe('R2 5 (T817): dzień między pierwszym a ostatnim dniem zrzutu bez żadnego wiersza – pokazany w całości', () => {
  const ZABKA = 'ZABKA Z1234 K.1  ZAKUP PRZY UŻYCIU KARTY W KRAJU'

  it('mBank „ZABKA -12,99” 6.12, zrzut z wierszami 7.12 i 5.12 (zakup 5.12, bez wierszy 6.12) – znana (B5), nie nowa', () => {
    const fromList = importOnto(lista([['2026-12-06', ZABKA, -1299]]), [])
    const s = importOnto(shot([['2026-12-07', 'Kiosk Ruch', -500], ['2026-12-05', 'Żabka', -1299]]), fromList.after)
    expect(statuses(s.plan)).toEqual(['new', 'known'])
    expect(s.plan.rows[1]!.status === 'known' && s.plan.rows[1]!.tx.id).toBe(fromList.after[0]!.id)
    // Its deleted operation stays out by it too.
    const deleted = deletedBankRows([{ id: fromList.after[0]!.id, savedAt: '2026-12-11T12:00:00.000Z', record: fromList.after[0]! }], [], new Set())
    expect(statuses(importOnto(shot([['2026-12-07', 'Kiosk Ruch', -500], ['2026-12-05', 'Żabka', -1299]]), [], { deleted: { keys: deleted.keys, rows: deleted.rows } }).plan)).toEqual(['new', 'deleted'])
  })

  it('dzień poza zrzutem (przed pierwszym, po ostatnim) i dzień z wierszem niewziętym – niepokryte: nowa', () => {
    const before = importOnto(lista([['2026-12-04', ZABKA, -1299]]), [])
    expect(statuses(importOnto(shot([['2026-12-07', 'Kiosk Ruch', -500], ['2026-12-05', 'Żabka', -1299]]), before.after).plan)).toEqual(['new', 'new'])
    const after = importOnto(lista([['2026-12-08', ZABKA, -1299]]), [])
    expect(statuses(importOnto(shot([['2026-12-07', 'Żabka', -1299], ['2026-12-05', 'Kiosk Ruch', -500]]), after.after).plan)).toEqual(['new', 'new'])
    const day = importOnto(lista([['2026-12-06', ZABKA, -1299]]), [])
    expect(statuses(importOnto(shotLeft([['2026-12-07', 'Kiosk Ruch', -500], ['2026-12-05', 'Żabka', -1299]], [['2026-12-06', 'Żabka', -1299]]), day.after).plan)).toEqual(['new', 'new'])
  })
})

describe('R2 3 (T818): wiersz „może już jest w budżecie”, zaznaczony, łączy się z wpisem ręcznym', () => {
  it('ręczny „Bilet ZTM -4,40” 5.12: zaznaczony wiersz zrzutu – połączenie z wpisem, nie nowa operacja; niezaznaczony – wpis bez zmian', () => {
    const first = importOnto(shot(SHOT_1), [])
    const own = typed('Bilet ZTM', -440, '2026-12-05')
    const existing = [...first.after, own]
    const left = importOnto(shot(SHOT_2), existing)
    expect(statuses(left.plan)).toEqual(['maybe', 'new', 'new'])
    const [maybe] = maybeOf(left.plan)
    expect(maybe!.join?.tx.id).toBe(own.id)
    expect(left.result.update.map((t) => t.id)).not.toContain(own.id)
    expect(left.result.counts).toMatchObject({ created: 2, known: 1, merged: 0 })

    const taken = importOnto(shot(SHOT_2), existing, { choices: takeMaybes })
    expect(createsRow(maybeOf(taken.plan)[0]!, taken.choices)).toBe(false)
    expect(taken.result.create.map((t) => t.counterparty).sort()).toEqual(['Apteka Pod Lipą', 'Kiosk Ruch'])
    const joined = taken.result.update.find((t) => t.id === own.id)!
    expect([joined.bank!.key, joined.date, joined.amount]).toEqual([maybeOf(taken.plan)[0]!.key, '2026-12-05', -440])
    expect(taken.result.counts).toMatchObject({ created: 2, merged: 1, known: 0 })
    expect(importGroups(taken.plan, taken.choices.restoreDeleted).flatMap((g) => g.rows.map((p) => p.key))).not.toContain(maybe!.key)
    expect(reimportSuspicion(taken.plan, existing, taken.choices)).toBeNull()
  })

  it('plan przez Workera (T464): wpis do połączenia jako odnośnik, z powrotem ta sama operacja okna', () => {
    const first = importOnto(shot(SHOT_1), [])
    const own = typed('Bilet ZTM', -440, '2026-12-05')
    const existing = [...first.after, own]
    const { plan } = importOnto(shot(SHOT_2), existing)
    const wire = planToWire(plan)
    expect(wire.rows[0]!.join).toEqual({ tx: { id: own.id } })
    const back = maybeOf(planFromWire(structuredClone(wire), existing))[0]!
    expect(back.join!.tx).toBe(own)
    expect(back.tx).toBe(maybeOf(plan)[0]!.tx)
  })

  it('nowy wiersz tego samego biletu bierze wpis ręczny przed wierszem „może” (ten pewnie jest już w budżecie)', () => {
    const first = importOnto(shot(SHOT_1), [])
    const own = typed('Bilet ZTM', -440, '2026-12-05')
    const second = importOnto(shot([SHOT_2[0]!, ...SHOT_2]), [...first.after, own])
    expect(statuses(second.plan)).toEqual(['maybe', 'merge', 'new', 'new'])
    expect(second.plan.rows[1]!.status === 'merge' && second.plan.rows[1]!.tx.id).toBe(own.id)
    expect(maybeOf(second.plan)[0]!.join).toBeUndefined()
  })
})

describe('R2 6 (T811): błędy rozpoznania także w panelu duplikatów i przy płatnościach planowanych', () => {
  it('operacja ze zrzutu „Googie -45,99” i ręczny „Google -46,00” tego dnia – para w panelu duplikatów; z pliku banku – nie', () => {
    const own = typed('Google', -4600, '2026-12-06')
    const fromShot = importOnto(shot([['2026-12-06', 'Googie', -4599]]), []).after
    expect(findDuplicates([own, ...fromShot], []).filter((g) => g.kind === 'manual').map((g) => [g.keep, g.remove])).toEqual([[own.id, [fromShot[0]!.id]]])
    const fromList = importOnto(lista([['2026-12-06', 'GOOGIE  ZAKUP PRZY UŻYCIU KARTY - INTERNET', -4599]]), []).after
    expect(findDuplicates([own, ...fromList], []).filter((g) => g.kind === 'manual')).toEqual([])
  })

  it('płatność planowana „Google -45,99” i operacja ze zrzutu „Googie” – zapłacona', () => {
    const buoy = scheduledSchema.parse({ schemaVersion: SCHEMA_VERSION, id: makeId(), createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', name: 'Google', date: '2026-12-06', amount: -4599 })
    const fromShot = importOnto(shot([['2026-12-06', 'Googie', -4599]]), []).after
    const [day] = scheduledDays([buoy], fromShot, '2026-12-11', '2026-12-01', '2026-12-31')
    expect([day!.state, day!.txId, day!.matched]).toEqual(['done', fromShot[0]!.id, true])
  })
})

describe('R3: pierwszy i ostatni dzień zrzutu – tylko z wierszy wziętych', () => {
  it('odznaczony wiersz z błędnie odczytaną datą nie robi z tygodni wokół „pokazanych, pustych” dni', () => {
    const row = (date: string) => ({ line: 1, date, description: 'Kawa', operation: '', counterparty: 'Kawa', title: '', accountNo: '', category: '', amount: -1200, pending: false, balanceAfter: null })
    const covers = coverageOf({ format: 'zrzut', period: null, rows: [row('2026-12-01'), row('2026-12-03')], notTakenDays: ['2026-11-03'] })
    expect(covers('2026-12-02')).toBe(true)
    expect(covers('2026-11-30')).toBe(false)
    expect(covers('2026-11-10')).toBe(false)
  })
})
