/**
 * Import from a screenshot (D118 (6), 1.26.0): the rows read from it as a file of their own format (`zrzut`,
 * `screen/file.ts`, T786–T787) through the same plan as mBank's and another bank's CSV – its keys (`scr:`) of its own,
 * matched to the other formats and to itself by the B5 measure (the names read by the recognition differ), never twice
 * in the budget: a screenshot again, a later list of operations of the same rows, the other way round.
 */
import { describe, expect, it } from 'vitest'
import { categoryIndex } from '@shared/calc/operations'
import { createDefaultSettings } from '@shared/defaults'
import { inboxItems } from '@shared/calc/inbox'
import { analyzeImport, type PlanSource } from '@shared/import/analyze'
import { deletedBankRows, returnedOf } from '@shared/import/deleted'
import { findDuplicates } from '@shared/import/duplicates'
import { keyKindOf, keyKindOfFile, parseMbank, rowKeys, type MbankFile } from '@shared/import/mbank'
import { buildImport, byMeasure, formatOfBanks, misreadAlike, planImport, type ImportChoices } from '@shared/import/reconcile'
import { screenFile } from '@shared/import/screen/file'
import type { ScreenRow } from '@shared/import/screen/types'
import { MBANK_ACCOUNT_ID, type Transaction } from '@shared/schema'

const settings = createDefaultSettings('2026-01-01T00:00:00.000Z').settings
const ctx = () => ({ rules: [], ownNames: ['JAN KAPITAN'], categories: categoryIndex(settings.categories) })
const XTB = '01K4XTB0000000000000000001'
let seq = 0
const makeId = () => `01K6${String(++seq).padStart(22, '0')}`
const emptyChoices = (): ImportChoices => ({ themes: {}, rememberThemes: {}, groups: {}, rows: {}, remember: {}, noMerge: {}, removeVanished: {}, restoreDeleted: {}, skip: {}, moveHere: {} })

/** A row read from a screenshot (the review list's, as taken). */
const screenRow = (date: string | null, name: string, amount: number | null, more: Partial<ScreenRow> = {}): ScreenRow => ({
  date,
  time: null,
  name,
  amount,
  category: '',
  cancelled: false,
  doubt: null,
  text: `${name} ${amount ?? ''}`,
  ...more
})

/** The rows of the screenshot below: a card purchase, a transfer in, a café, the same ride twice the same day. */
const SHOT: ScreenRow[] = [
  screenRow('2026-12-05', 'Sklep Ola', -2499, { time: '14:03' }),
  screenRow('2026-12-04', 'Wynagrodzenie Firma Testowa', 520000),
  screenRow('2026-12-03', 'Kawiarnia Mokka', -1250, { category: 'Osobiste - kawa' }),
  screenRow('2026-12-02', 'Bolt', -1249),
  screenRow('2026-12-02', 'Bolt', -1249)
]

/** mBank's list of operations of the same rows (its descriptions – another key). */
function lista(rows: Array<[string, string, number]>): MbankFile {
  const pl = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`
  const zl = (g: number) => `${g < 0 ? '-' : ''}${Math.floor(Math.abs(g) / 100)},${String(Math.abs(g) % 100).padStart(2, '0')}`
  const lines = ['#Klient;;;', 'JAN KAPITAN;;;', '#Za okres:;;;', '01.12.2026;11.12.2026;;', '#Data operacji;#Opis operacji;#Kategoria;#Kwota']
  for (const [date, desc, amount] of rows) lines.push(`${pl(date)};${desc};;${zl(amount)} PLN`)
  return parseMbank(`${lines.join('\r\n')}\r\n`)
}
const LISTA: Array<[string, string, number]> = [
  ['2026-12-05', 'SKLEP OLA  ZAKUP PRZY UŻYCIU KARTY W KRAJU', -2499],
  ['2026-12-04', 'FIRMA TESTOWA SP. Z O.O., WYNAGRODZENIE  PRZELEW ZEWNĘTRZNY PRZYCHODZĄCY', 520000],
  ['2026-12-03', 'KAWIARNIA MOKKA  ZAKUP PRZY UŻYCIU KARTY W KRAJU', -1250],
  ['2026-12-02', 'BOLT.EU  ZAKUP PRZY UŻYCIU KARTY - INTERNET', -1249],
  ['2026-12-02', 'BOLT.EU  ZAKUP PRZY UŻYCIU KARTY - INTERNET', -1249]
]

/** Import a file onto `account` against `existing` with the proposals: the plan, the result, the operations after it. */
function importOnto(f: MbankFile, existing: readonly Transaction[], account = XTB, deleted: { keys?: ReadonlySet<string>; rows?: Parameters<typeof planImport>[5] } = {}) {
  const plan = planImport(f, account, existing, ctx(), deleted.keys, deleted.rows)
  const result = buildImport(plan, emptyChoices(), { now: `2026-12-11T1${seq % 10}:00:00.000Z`, makeId, rules: [] })
  const byId = new Map(existing.map((t) => [t.id, t]))
  for (const t of result.update) byId.set(t.id, t)
  for (const t of result.create) byId.set(t.id, t)
  for (const id of result.remove) byId.delete(id)
  return { plan, result, after: [...byId.values()] }
}
const statuses = (plan: ReturnType<typeof planImport>) => plan.rows.map((p) => p.status)

describe('screen/file – wiersze zrzutu jako plik importu (T786)', () => {
  it('format „zrzut”, tylko wiersze z datą i kwotą, numer kolejny, nazwa jako kontrahent i opis, bez rachunku', () => {
    const f = screenFile([...SHOT.slice(0, 2), screenRow(null, 'Bez daty', -100), screenRow('2026-12-01', 'Bez kwoty', null), screenRow('2026-12-01', '  Apteka   Pod Lipą ', -1999, { category: 'Zdrowie - apteka' })])
    expect(f).toMatchObject({ format: 'zrzut', client: null, account: null, period: null, skipped: [] })
    expect(f.rows).toEqual([
      { line: 1, date: '2026-12-05', description: 'Sklep Ola', operation: '', counterparty: 'Sklep Ola', title: '', accountNo: '', category: '', amount: -2499, pending: false, balanceAfter: null },
      { line: 2, date: '2026-12-04', description: 'Wynagrodzenie Firma Testowa', operation: '', counterparty: 'Wynagrodzenie Firma Testowa', title: '', accountNo: '', category: '', amount: 520000, pending: false, balanceAfter: null },
      { line: 3, date: '2026-12-01', description: 'Apteka Pod Lipą', operation: '', counterparty: 'Apteka Pod Lipą', title: '', accountNo: '', category: 'Zdrowie - apteka', amount: -1999, pending: false, balanceAfter: null }
    ])
  })

  it('klucz wiersza zrzutu „scr:” (własny rodzaj); mBank i CSV bez zmian; format operacji ze zrzutu po kluczu, bez `bank.source`', () => {
    const f = screenFile(SHOT)
    expect(keyKindOfFile('zrzut')).toBe('scr')
    expect([keyKindOfFile('lista'), keyKindOfFile('historia'), keyKindOfFile('csv')]).toEqual(['mbank', 'mbank', 'csv'])
    const keys = rowKeys(f.rows, XTB, keyKindOfFile(f.format))
    expect(keys.every((k) => k.startsWith('scr:') && keyKindOf(k) === 'scr')).toBe(true)
    expect([keyKindOf('mbank:1972e5bbf90b34e1:0'), keyKindOf('csv:00:0')]).toEqual(['mbank', 'csv'])
    // The same ride twice the same day: two keys (the occurrence).
    expect(keys[3]).not.toBe(keys[4])
    const { result } = importOnto(f, [])
    expect(result.create).toHaveLength(5)
    expect(result.create.every((t) => t.bank!.key.startsWith('scr:') && t.bank!.source === undefined && t.bank!.operation === '')).toBe(true)
    const of = formatOfBanks(result.create.map((t) => t.bank))
    expect(result.create.map((t) => of(t.bank))).toEqual(['zrzut', 'zrzut', 'zrzut', 'zrzut', 'zrzut'])
    // Matched by the measure to every format – to its own too (the names read differ).
    expect([byMeasure('zrzut', 'zrzut'), byMeasure('lista', 'zrzut'), byMeasure('zrzut', 'lista'), byMeasure('zrzut', 'csv'), byMeasure('lista', 'lista'), byMeasure('historia', 'lista')]).toEqual([true, true, true, true, false, true])
  })
})

describe('format „zrzut” w planie importu – nigdy dwa razy w budżecie (D118 (6), T787)', () => {
  it('dwa razy ten sam zrzut: wszystko znane, nic nowego ani zmienionego', () => {
    const first = importOnto(screenFile(SHOT), [])
    const again = importOnto(screenFile(SHOT), first.after)
    expect(statuses(again.plan)).toEqual(['known', 'known', 'known', 'known', 'known'])
    expect([again.result.create.length, again.result.update.length, again.result.counts.known]).toEqual([0, 0, 5])
  })

  it('zrzut, potem lista operacji mBanku z tymi wierszami: znane (drugi format), zero nowych; klucz listy zapamiętany', () => {
    const first = importOnto(screenFile(SHOT), [])
    const list = importOnto(lista(LISTA), first.after)
    expect(statuses(list.plan)).toEqual(['known', 'known', 'known', 'known', 'known'])
    expect(list.plan.rows.every((p) => p.status === 'known' && p.other)).toBe(true)
    expect(list.result.create).toHaveLength(0)
    // The list's keys remembered (`altKeys`): the next list knows its rows by them.
    const next = importOnto(lista(LISTA), list.after)
    expect(next.plan.rows.every((p) => p.status === 'known' && !p.other)).toBe(true)
    expect(next.result.update).toHaveLength(0)
  })

  it('odwrotnie: lista operacji, potem zrzut tych samych operacji – znane, zero nowych', () => {
    const first = importOnto(lista(LISTA), [])
    expect(first.result.create).toHaveLength(5)
    const shot = importOnto(screenFile(SHOT), first.after)
    expect(statuses(shot.plan)).toEqual(['known', 'known', 'known', 'known', 'known'])
    expect(shot.result.create).toHaveLength(0)
    // The same rides each once: two operations for two rows.
    const rides = shot.plan.rows.slice(3).map((p) => (p.status === 'known' ? p.tx.id : ''))
    expect(new Set(rides).size).toBe(2)
  })

  it('dwa identyczne wiersze jednego dnia: dwie operacje, ponownie obie znane (także gdy jedna przeczytana inaczej)', () => {
    const twice = [screenRow('2026-12-02', 'Bolt', -1249), screenRow('2026-12-02', 'Bolt', -1249)]
    const first = importOnto(screenFile(twice), [])
    expect(first.result.create).toHaveLength(2)
    const again = importOnto(screenFile(twice), first.after)
    expect(statuses(again.plan)).toEqual(['known', 'known'])
    expect(new Set(again.plan.rows.map((p) => (p.status === 'known' ? p.tx.id : ''))).size).toBe(2)
    // One of them read „Bo1t” the next time: its operation still (the measure), never a third one.
    const misread = importOnto(screenFile([twice[0]!, screenRow('2026-12-02', 'Bo1t', -1249)]), first.after)
    expect(statuses(misread.plan)).toEqual(['known', 'known'])
    expect(misread.result.create).toHaveLength(0)
  })

  it('nazwa z rozpoznania „Googie” zamiast „Google” – znana; inna nazwa tej samej kwoty tego dnia – nowa', () => {
    const first = importOnto(screenFile([screenRow('2026-12-06', 'Google', -4599), screenRow('2026-12-05', 'Apteka Pod Lipą', -1999)]), [])
    const misread = importOnto(screenFile([screenRow('2026-12-06', 'Googie', -4599), screenRow('2026-12-05', 'Apteka Pod Lipą', -1999)]), first.after)
    expect(statuses(misread.plan)).toEqual(['known', 'known'])
    expect(misread.result.create).toHaveLength(0)
    // A screenshot of that row alone (T816): maybe it – to check, nothing written without the user's tick, never new.
    const alone = importOnto(screenFile([screenRow('2026-12-06', 'Googie', -4599)]), first.after)
    expect(statuses(alone.plan)).toEqual(['maybe'])
    expect(alone.result.create).toHaveLength(0)
    const other = importOnto(screenFile([screenRow('2026-12-06', 'Biedronka', -4599)]), first.after)
    expect(statuses(other.plan)).toEqual(['new'])
    // A list of operations of Google's row („GOOGLE*YOUTUBE”) knows the screenshot's „Googie” too.
    const misreadFirst = importOnto(screenFile([screenRow('2026-12-06', 'Googie', -4599)]), [])
    const list = importOnto(lista([['2026-12-06', 'GOOGLE*YOUTUBE PREMIUM  ZAKUP PRZY UŻYCIU KARTY - INTERNET', -4599]]), misreadFirst.after)
    expect(statuses(list.plan)).toEqual(['known'])
  })

  it('podobieństwo nazw z błędami rozpoznania: litera-dwie według długości, nie krótkie słowa ani różne nazwy', () => {
    expect(misreadAlike('Googie', 'Google')).toBe(true)
    expect(misreadAlike('Bo1t', 'BOLT')).toBe(true)
    expect(misreadAlike('KAWIARNIA M0KKA', 'Kawiarnia Mokka')).toBe(true)
    expect(misreadAlike('Googie', 'GOOGLE*YOUTUBE PREMIUM')).toBe(true)
    expect(misreadAlike('Biedronka', 'Google')).toBe(false)
    expect(misreadAlike('KFC', 'KFG')).toBe(false)
    expect(misreadAlike('Allegro', 'Apteka')).toBe(false)
  })

  it('operacja ze zrzutu usunięta przez użytkownika: jej wiersz z listy operacji i z następnego zrzutu zostaje poza budżetem', () => {
    const first = importOnto(screenFile(SHOT.slice(0, 1)), [])
    const gone = first.after[0]!
    const deleted = deletedBankRows([{ id: gone.id, savedAt: '2026-12-11T12:00:00.000Z', record: gone }], [], new Set())
    expect(deleted.rows).toEqual([expect.objectContaining({ format: 'zrzut', name: 'Sklep Ola' })])
    const list = importOnto(lista(LISTA.slice(0, 1)), [], XTB, { keys: deleted.keys, rows: deleted.rows })
    expect(list.plan.rows.map((p) => [p.status, 'other' in p && p.other])).toEqual([['deleted', true]])
    // The screenshot again, its name read otherwise: out by the measure; read the same – by its key.
    const misread = importOnto(screenFile([screenRow('2026-12-05', 'Sklep 0la', -2499)]), [], XTB, { keys: deleted.keys, rows: deleted.rows })
    expect(statuses(misread.plan)).toEqual(['deleted'])
    const same = importOnto(screenFile(SHOT.slice(0, 1)), [], XTB, { keys: deleted.keys, rows: deleted.rows })
    expect(statuses(same.plan)).toEqual(['deleted'])
    // A new purchase like it the next day (the file has the deleted one's row by its key): it comes in.
    const more = importOnto(screenFile([SHOT[0]!, screenRow('2026-12-06', 'Sklep Ola', -2499)]), [], XTB, { keys: deleted.keys, rows: deleted.rows })
    expect(statuses(more.plan)).toEqual(['deleted', 'new'])
  })

  it('analiza pliku gotowego (zrzut – bez bajtów): plan na wybranym koncie, w oknie i w Workerze ta sama funkcja', () => {
    const source: PlanSource = { transactions: [], containers: [], loans: [], accounts: [], categories: settings.categories, rules: [], aliases: {}, members: [], ownNames: [], accountNumbers: {}, locked: new Set(), docked: new Set() }
    const file = screenFile(SHOT)
    const a = analyzeImport({ parsed: file, chosen: XTB, fallback: MBANK_ACCOUNT_ID, source, deletedKeys: new Set(), deletedRows: [] })
    expect(a.kind).toBe('plan')
    if (a.kind !== 'plan') return
    expect([a.file, a.accountId, a.mapping, a.plan.format, a.plan.rows.length]).toEqual([file, XTB, null, 'zrzut', 5])
    // No account chosen: the fallback.
    const b = analyzeImport({ parsed: file, chosen: '', fallback: MBANK_ACCOUNT_ID, source, deletedKeys: new Set(), deletedRows: [] })
    expect(b.kind === 'plan' && b.accountId).toBe(MBANK_ACCOUNT_ID)
  })
})

describe('zrzut w panelu duplikatów i w Powiadomieniach', () => {
  it('operacja ze zrzutu i ta sama z pliku banku (dwa komputery przed synchronizacją) – duplikat; dwa identyczne przejazdy ze zrzutu – nie', () => {
    const shot = importOnto(screenFile(SHOT), []).after
    // The list imported on another computer, its folder not synced yet: the same rows as new operations.
    const list = importOnto(lista(LISTA), []).after
    const groups = findDuplicates([...shot, ...list], [])
    expect(groups.filter((g) => g.kind === 'bank-format')).toHaveLength(5)
    expect(findDuplicates(shot, [])).toEqual([])
    // On another account: no pair (another card, another bank – the screenshot's account is the user's choice).
    const elsewhere = list.map((t) => ({ ...t, accountId: MBANK_ACCOUNT_ID }))
    expect(findDuplicates([...shot, ...elsewhere], []).filter((g) => g.kind === 'bank-format')).toEqual([])
  })

  it('operacja, która wróciła po usunięciu, z importem zrzutu – „wróciła z importem zrzutu ekranu”', () => {
    // A row of the list deleted, its screenshot imported later as a new operation (as before 1.15.5).
    const listed = importOnto(lista(LISTA.slice(0, 1)), []).after
    const gone = listed[0]!
    const rows = deletedBankRows([{ id: gone.id, savedAt: '2026-12-11T12:00:00.000Z', record: gone }], [], new Set()).rows
    const back = buildImport(planImport(screenFile(SHOT.slice(0, 1)), XTB, [], ctx()), emptyChoices(), { now: '2026-12-11T13:00:00.000Z', makeId, rules: [] }).create
    const returned = returnedOf(back, rows)
    expect(returned.map((r) => [r.tx.id, r.format])).toEqual([[back[0]!.id, 'zrzut']])
    const items = inboxItems({
      today: '2026-12-11',
      started: true,
      deliveries: [],
      conflicts: 0,
      problems: 0,
      uncategorized: { count: 0, amount: 0, from: null },
      duplicates: 0,
      members: [],
      memberName: () => '',
      confirmations: [],
      loot: { month: null, amount: 0 } as never,
      accountName: () => 'XTB',
      returned: returned.map((r) => ({ id: r.tx.id, accountId: r.tx.accountId, date: r.tx.date, amount: r.tx.amount, name: 'Sklep Ola', deletedAt: r.deleted.deletedAt, cameWith: r.format }))
    })
    expect(items.map((i) => i.text)).toEqual(['XTB: „Sklep Ola” z 05.12.2026, 24,99 zł – usunięta przez Ciebie 11.12.2026, wróciła z importem zrzutu ekranu i znowu liczy się w saldzie.'])
  })
})
