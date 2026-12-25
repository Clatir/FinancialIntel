/**
 * The notices of 1.29.0 (D167, P2 „cisza”, P4 „kwota”): any expense of the day closes its evening; one reminder per
 * period without an import, after the budget's own number of days; one summary of the week on Sunday from 18:00 in place
 * of two notices; one threshold of the balances for the notice and the line on Pulpit; a waiting file of the bank instead
 * of the reminder to take one; up to which day the bank's files reach.
 */
import { describe, expect, it } from 'vitest'
import type { BankFile } from '@shared/api'
import { briefing, importsOf } from '@shared/calc/briefing'
import { addDays } from '@shared/calc/dates'
import { computeFleet } from '@shared/calc/fleet'
import { weekNumbers } from '@shared/calc/intel'
import { createDefaultSettings } from '@shared/defaults'
import { bankLags } from '@shared/import/bankFiles'
import { DEFAULT_MACHINE_PREFS, machinePrefsFrom, patchMachinePrefs } from '@shared/machine'
import { dueNotices, EVENING_TEXT, eveningState, heldKeys, noticeSent, weekText } from '@shared/notify'
import { plannedNotices } from '@shared/notifyPlan'
import { balanceSchema, containerSchema, defaultCategoryId, importSettingsSchema, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, XTB_WALLET_ACCOUNT_ID, type Settings } from '@shared/schema'

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: `01K8D16700000000000000${String(++seq).padStart(4, '0')}`, createdAt: AT, updatedAt: AT })
const FOOD = defaultCategoryId(1)
const AUTO = defaultCategoryId(3)
const settings = (over: (s: Settings) => Settings = (s) => s): Settings => {
  const s = createDefaultSettings(AT).settings
  return over({ ...s, budget: { ...s.budget, start: '2026-10-01' } })
}
const expense = (date: string, v: number, over: Record<string, unknown> = {}) => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount: -zl(v), categoryId: FOOD, ...over })
const bank = { format: 'mbank', key: 'k', description: '', counterparty: 'SKLEP', operation: '', category: '', pending: false, importedAt: AT }

function fleetAt(now: string) {
  const balances = [balanceSchema.parse({ ...base(), date: '2026-10-01', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(20000) })]
  const months = [monthPlanSchema.parse({ ...base(), month: '2026-10', salary: zl(3100), envelopes: { [FOOD]: zl(3100) } })]
  return computeFleet({ settings: settings(), transactions: [], months, balances, now })
}
type Input = Parameters<typeof dueNotices>[0]
const WEEK = { costs: zl(1573.6), categories: [{ id: FOOD, cost: zl(900) }] }
const input = (now: string, time: string, over: Partial<Input> = {}): Input => {
  const fleet = fleetAt(now)
  return {
    fleet,
    containers: [],
    imports: [{ name: 'mBank', last: `${fleet.today}T08:00:00.000Z` }],
    confirmations: [{ accountId: MBANK_ACCOUNT_ID, name: 'mBank', last: fleet.today }],
    label: (id) => (id === AUTO ? 'Auto' : 'Jedzenie'),
    prefs: DEFAULT_MACHINE_PREFS.notify,
    quietHours: { from: '23:00', to: '05:00' },
    time,
    opened: false,
    briefingShown: true,
    money: (g) => `${(g / 100).toFixed(2).replace('.', ',')} zł`,
    week: () => WEEK,
    evening: { done: true, snooze: null },
    ...over
  }
}

describe('P2 (D167): wieczór zamyka każdy wydatek z tego dnia', () => {
  const DAY = '2026-10-14'
  it('wpis o dowolnej porze, bez godziny, połączony z bankiem, tylko z importu', () => {
    expect(eveningState([], DAY, {})).toEqual({ done: false, snooze: null })
    // 08:10 in the morning; before 1.29.0 only one written from 18:00 closed the evening.
    expect(eveningState([expense(DAY, 12, { time: '08:10', createdAt: '2026-10-14T06:15:00.000Z' })], DAY, {}).done).toBe(true)
    expect(eveningState([expense(DAY, 12, { time: null })], DAY, {}).done).toBe(true)
    // Written at 19:30 and joined with the bank's row the same evening: it still counts (the defect).
    expect(eveningState([expense(DAY, 42.5, { time: '19:30', createdAt: '2026-10-14T17:30:00.000Z', bank })], DAY, {}).done).toBe(true)
    // The bank's alone, never written by hand.
    expect(eveningState([expense(DAY, 42.5, { bank })], DAY, {}).done).toBe(true)
  })

  it('wydatek innego dnia, wpływ i zwrot nie zamykają; dawne „Dziś bez wydatków” w danych – nadal', () => {
    const income = transactionSchema.parse({ ...base(), date: DAY, accountId: MBANK_ACCOUNT_ID, kind: 'income', amount: zl(100) })
    const back = transactionSchema.parse({ ...base(), date: DAY, accountId: MBANK_ACCOUNT_ID, kind: 'expense', amount: zl(30), categoryId: FOOD })
    expect(eveningState([expense('2026-10-13', 12), income, back], DAY, {}).done).toBe(false)
    expect(eveningState([], DAY, { [DAY]: '2026-10-14T19:00:00.000Z' }).done).toBe(true)
  })

  it('dzień bez wpisu: jedno przypomnienie, bez pytania o dzień bez wydatków – komputer i plan telefonu', () => {
    const n = dueNotices(input('2026-10-14T19:05:00.000Z', '21:05', { evening: { done: false, snooze: null } }))
    expect(n.map((x) => [x.key, x.tag, x.body])).toEqual([['evening:2026-10-14', 'evening', EVENING_TEXT]])
    expect(EVENING_TEXT).not.toMatch(/bez wydatków|potwierdź/i)
    expect(dueNotices(input('2026-10-14T19:05:00.000Z', '21:05'))).toEqual([])
    const plan = (done: boolean) =>
      plannedNotices({ today: DAY, time: '13:00', days: 1, prefs: { ...DEFAULT_MACHINE_PREFS.notify, briefing: false }, quietHours: { from: '23:00', to: '05:00' }, items: [], money: String, evening: { done, snooze: null }, started: true }).map((x) => x.key)
    expect(plan(false)).toEqual(['evening:2026-10-14'])
    expect(plan(true)).toEqual([])
  })
})

describe('P4 (D167): jedno przypomnienie o imporcie na okres bez importu', () => {
  // 14.10.2026, noon.
  const NOW = '2026-10-14T10:00:00.000Z'
  const at = (last: string | null, importDays?: number, now = NOW) => dueNotices(input(now, '12:00', { imports: [{ name: 'mBank', last }], ...(importDays ? { importDays } : {}) })).filter((n) => n.tag === 'import')

  it('domyślnie od 7. dnia, z wyborem 3 albo 14; klucz bez dnia dzisiejszego – co dzień ten sam', () => {
    expect(at('2026-10-08T08:00:00.000Z')).toEqual([])
    expect(at('2026-10-07T08:00:00.000Z').map((n) => [n.key, n.title])).toEqual([['import:mBank:since:2026-10-07', 'Zaległy import z mBanku']])
    expect(at('2026-10-07T08:00:00.000Z', 7, '2026-10-15T10:00:00.000Z').map((n) => n.key)).toEqual(['import:mBank:since:2026-10-07'])
    expect(at('2026-10-07T08:00:00.000Z', 14)).toEqual([])
    expect(at('2026-10-11T08:00:00.000Z', 3).map((n) => n.key)).toEqual(['import:mBank:since:2026-10-11'])
    expect(at(null).map((n) => n.key)).toEqual(['import:mBank:since:never'])
  })

  it('ten sam próg ma wiersz „Do zrobienia”', () => {
    const rows = (last: string, importDays?: number) => briefing(input(NOW, '12:00', { imports: [{ name: 'mBank', last }], ...(importDays ? { importDays } : {}) })).filter((i) => i.kind === 'import').map((i) => i.text)
    expect(rows('2026-10-09T08:00:00.000Z')).toEqual([])
    expect(rows('2026-10-07T08:00:00.000Z')[0]).toContain('mBank: ostatni import 7 dni temu')
    expect(rows('2026-10-09T08:00:00.000Z', 3)[0]).toContain('mBank: ostatni import 5 dni temu')
    expect(rows('2026-10-07T08:00:00.000Z', 14)).toEqual([])
  })

  it('po aktualizacji nic drugi raz: codzienny klucz dawnej wersji z tego okresu to już to przypomnienie', () => {
    const key = 'import:mBank:since:2026-10-07'
    expect(noticeSent(key, {})).toBe(false)
    expect(noticeSent(key, { [key]: '2026-10-14' })).toBe(true)
    // 1.28.0 reminded every day from the 4th one, under that day's key.
    expect(noticeSent(key, { 'import:mBank:2026-10-11': '2026-10-11' })).toBe(true)
    // Its reminder of the import's own morning belongs to the period before; another account's says nothing.
    expect(noticeSent(key, { 'import:mBank:2026-10-07': '2026-10-07', 'import:Karta:2026-10-15': '2026-10-15', 'import:mBank:since:2026-09-20': '2026-09-27' })).toBe(false)
    expect(noticeSent('import:mBank:since:never', { 'import:mBank:2026-10-02': '2026-10-02' })).toBe(true)
    expect(noticeSent('import:mBank:since:never', { 'import:mBank 2:2026-10-02': '2026-10-02' })).toBe(false)
    // Told while nothing was ever imported; the first import begins a new period.
    expect(noticeSent(key, { 'import:mBank:since:never': '2026-10-01' })).toBe(false)
    // The other notices: their own key, as before.
    expect(noticeSent('evening:2026-10-14', { 'evening:2026-10-15': '2026-10-15' })).toBe(false)
    expect(noticeSent('watch:2026-10-18', { 'watch:2026-10-18': '2026-10-18' })).toBe(true)
  })

  it('dłużej niż 60 dni bez importu: pokazane przypomnienie zostaje zapamiętane co dzień od nowa – nie wraca', () => {
    const notices = at('2026-10-07T08:00:00.000Z')
    const key = 'import:mBank:since:2026-10-07'
    expect(heldKeys(notices, {}, '2026-10-14')).toEqual([])
    expect(heldKeys(notices, { [key]: '2026-10-14' }, '2026-10-14')).toEqual([])
    expect(heldKeys(notices, { [key]: '2026-10-14' }, '2026-10-15')).toEqual([key])
    // An earlier version's key of this period: taken over under the new one.
    expect(heldKeys(notices, { 'import:mBank:2026-10-12': '2026-10-12' }, '2026-10-14')).toEqual([key])
  })

  it('ustawienie wspólne dla budżetu: brak pola (starsza wersja) i zła wartość – 7, wartość nowszej wersji zostaje', () => {
    expect(importSettingsSchema.parse({}).remindDays).toBe(7)
    expect(importSettingsSchema.parse({ remindDays: 'x' }).remindDays).toBe(7)
    expect(importSettingsSchema.parse({ remindDays: 14 }).remindDays).toBe(14)
    expect(importSettingsSchema.parse({ remindDays: 30 }).remindDays).toBe(30)
    expect(importsOf(settings((s) => ({ ...s, import: { ...s.import, remindDays: 14, lastImport: { [MBANK_ACCOUNT_ID]: AT } } })))).toMatchObject({ imports: [{ id: MBANK_ACCOUNT_ID, last: AT }], importDays: 14 })
  })
})

describe('P4 (D167): niedziela od 18:00 – jedno podsumowanie tygodnia', () => {
  // 18.10.2026 is a Sunday.
  const SUNDAY = '2026-10-18T16:30:00.000Z'
  const conf = (last: string | null) => [{ accountId: MBANK_ACCOUNT_ID, name: 'mBank', last }]
  const week = (over: Partial<Input> = {}, time = '18:30') => dueNotices(input(SUNDAY, time, over)).filter((n) => ['balances', 'reports'].includes(n.tag))

  it('kwota tygodnia i największa kategoria; salda tylko, gdy jest co sprawdzić – wtedy prowadzi na Pulpit', () => {
    expect(week({ confirmations: conf('2026-10-11') })).toEqual([{ key: 'watch:2026-10-18', tag: 'balances', title: 'Podsumowanie tygodnia', body: 'Tydzień: 1573,60 zł, najwięcej Jedzenie. Sprawdź salda.' }])
    expect(week({ confirmations: conf('2026-10-12') })).toEqual([{ key: 'watch:2026-10-18', tag: 'reports', title: 'Podsumowanie tygodnia', body: 'Tydzień: 1573,60 zł, najwięcej Jedzenie.' }])
    // Never the separate „Potwierdzenie sald” of the morning.
    expect(week({ confirmations: conf(null) }, '10:00')).toEqual([])
    expect(week({ confirmations: conf(null) }, '17:59')).toEqual([])
    // Monday: nothing.
    expect(dueNotices(input('2026-10-19T16:30:00.000Z', '18:30', { confirmations: conf(null) })).filter((n) => n.key.startsWith('watch:'))).toEqual([])
  })

  it('zdanie: ukryte kwoty, stałe koszty, bez kategorii, tydzień bez wydatków', () => {
    const label = () => 'Jedzenie'
    const money = (g: number) => `${g / 100} zł`
    expect(weekText(WEEK, label, () => '••••• zł', true)).toBe('Tydzień: ••••• zł, najwięcej Jedzenie. Sprawdź salda.')
    expect(weekText({ costs: 145000, categories: [{ id: 'cargo', cost: 145000 }] }, label, money, false)).toBe('Tydzień: 1450 zł, najwięcej stałe koszty.')
    expect(weekText({ costs: 1000, categories: [{ id: '-', cost: 1000 }] }, label, money, false)).toBe('Tydzień: 10 zł, najwięcej bez kategorii.')
    expect(weekText({ costs: 0, categories: [] }, label, money, false)).toBe('Tydzień bez wydatków.')
    expect(weekText({ costs: 0, categories: [] }, label, money, true)).toBe('Tydzień bez wydatków. Sprawdź salda.')
    // A return alone: the report's number, never „bez wydatków”.
    expect(weekText({ costs: -5000, categories: [] }, label, money, false)).toBe('Tydzień: -50 zł.')
  })

  it('te same liczby co „Raport tygodnia” w Raportach', () => {
    const list = [expense('2026-10-11', 500), expense('2026-10-12', 100), expense('2026-10-18', 40, { categoryId: AUTO })]
    const w = weekNumbers(list, settings().categories, '2026-10-12')
    expect(weekText(w, () => 'Jedzenie', (g) => `${g / 100} zł`, false)).toBe('Tydzień: 140 zł, najwięcej Jedzenie.')
  })

  it('jeden przełącznik: włączony, gdy choć jeden z dwóch dawnych był; dawne pola zostają', () => {
    const read = (n: Record<string, unknown>) => machinePrefsFrom({ notify: n }).notify
    expect(DEFAULT_MACHINE_PREFS.notify.week).toBe(true)
    expect(read({ balances: true, watch: false })).toMatchObject({ week: true, balances: true, watch: false })
    expect(read({ balances: false, watch: true }).week).toBe(true)
    expect(read({ balances: false, watch: false })).toMatchObject({ week: false, balances: false, watch: false })
    // Switched here: its own value holds, whatever the old ones say.
    const off = patchMachinePrefs(machinePrefsFrom({ notify: { balances: true, watch: true } }), { notify: { week: false } })
    expect(off.notify).toMatchObject({ week: false, balances: true, watch: true })
    expect(machinePrefsFrom(off).notify.week).toBe(false)
    expect(week({ prefs: off.notify, confirmations: conf(null) })).toEqual([])
  })
})

describe('salda: jeden próg od 7. dnia włącznie (D167)', () => {
  it('niedziela po niedzielnym potwierdzeniu: powiadomienie ma swój wiersz na Pulpicie', () => {
    const rows = (last: string | null) => briefing(input('2026-10-18T16:30:00.000Z', '18:30', { confirmations: [{ accountId: MBANK_ACCOUNT_ID, name: 'mBank', last }] })).filter((i) => i.kind === 'balances').map((i) => i.text)
    expect(rows('2026-10-11')).toEqual(['mBank: saldo potwierdzone 7 dni temu – sprawdź z bankiem.'])
    expect(rows('2026-10-12')).toEqual([])
    expect(rows(null)).toHaveLength(1)
    // Without each account's own confirmation (the budget's last one): the same day.
    const one = (last: string) => briefing(input('2026-10-18T16:30:00.000Z', '18:30', { confirmations: undefined, lastConfirmation: last })).filter((i) => i.kind === 'balances').length
    expect([one('2026-10-11'), one('2026-10-12')]).toEqual([1, 0])
  })
})

describe('Pulpit nie prosi o plik, który już czeka (D167)', () => {
  const file = (over: Partial<BankFile> = {}): BankFile => ({ id: 'f1', name: 'lista_operacji.csv', where: 'Pobrane', mtime: Date.parse('2026-10-14T08:00:00Z'), size: 1000, format: 'lista', period: { from: '2026-10-05', to: '2026-10-13' }, account: null, rows: 12, ...over })
  const with2 = (accountNumbers: Record<string, string> = {}) => settings((s) => ({ ...s, import: { ...s.import, lastImport: {}, accountNumbers } }))
  const keys = (s: Settings, bankFiles: BankFile[]) => briefing(input('2026-10-14T10:00:00.000Z', '12:00', { ...importsOf(s), bankFiles })).filter((i) => i.kind === 'import').map((i) => i.key.split(':')[0])

  it('nowy plik tego konta – bez przypomnienia; bez pliku – jest', () => {
    expect(keys(with2(), [])).toEqual(['import'])
    expect(keys(with2(), [file()])).toEqual(['bankfile'])
    expect(keys(with2({ [MBANK_ACCOUNT_ID]: '11 2222 3333' }), [file({ account: '11222 23333' })])).toEqual(['bankfile'])
    expect(dueNotices(input('2026-10-14T10:00:00.000Z', '12:00', { ...importsOf(with2()), bankFiles: [file()] })).map((n) => n.title)).toEqual(['Nowy plik z mBanku'])
  })

  it('plik innego konta przypomnienia nie ucisza – także rachunku, którego budżet nie zna', () => {
    const numbers = { [MBANK_ACCOUNT_ID]: '11 2222 3333', [XTB_WALLET_ACCOUNT_ID]: '99 0000 1111' }
    expect(keys(with2(numbers), [file({ account: '99 0000 1111' })])).toEqual(['import', 'bankfile'])
    expect(keys(with2(numbers), [file({ account: '55 5555 5555' })])).toEqual(['import', 'bankfile'])
  })
})

describe('„Na dziś”: do kiedy są dane z banku (D167)', () => {
  const TODAY = '2026-12-24'
  const lag = (coveredTo: Record<string, string>, over: (s: Settings) => Settings = (s) => s) => bankLags(settings((s) => over({ ...s, import: { ...s.import, coveredTo } })), TODAY)
  it('tylko, gdy ostatni dzień z pliku jest starszy niż wczoraj', () => {
    expect(lag({ [MBANK_ACCOUNT_ID]: '2026-12-20' })).toEqual([{ name: 'mBank', to: '2026-12-20' }])
    expect(lag({ [MBANK_ACCOUNT_ID]: addDays(TODAY, -1) })).toEqual([])
    expect(lag({ [MBANK_ACCOUNT_ID]: TODAY })).toEqual([])
    expect(lag({})).toEqual([])
  })
  it('konto bez importu i zarchiwizowane – nie', () => {
    expect(lag({ [XTB_WALLET_ACCOUNT_ID]: '2026-12-01' })).toEqual([])
    expect(lag({ [MBANK_ACCOUNT_ID]: '2026-12-20' }, (s) => ({ ...s, accounts: s.accounts.map((a) => (a.id === MBANK_ACCOUNT_ID ? { ...a, archived: true } : a)) }))).toEqual([])
  })
})

it('stała opłata, przekroczenia i brak pieniędzy na koncie – klucze bez zmian (D167)', () => {
  const c = containerSchema.parse({ ...base(), name: 'OC', amount: zl(1240), cycleMonths: 12, dueMonth: '2026-10', dueDay: 16 })
  const n = dueNotices(input('2026-10-14T10:00:00.000Z', '12:00', { containers: [c] }))
  expect(n.map((x) => x.key)).toEqual([`asteroid:${c.id}:2026-10-16:3`])
})
