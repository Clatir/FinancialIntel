// The window's side of the engine's answers of 22.12.2026 (paczka 1.28.0, krok w2): „to nie ta para” (D146) writes the
// payout's id on the bank's operation – never anything in ICTTJ's folder – and the docking's list and the engine count
// without the pair at once; „Saldo Gotówki na start: 0 zł” (D143) writes the cash's opening of 0 zł at the start's day and
// the answer in fi.json, „Zostaw bez zmian” only the answer – each with „Cofnij”, the proposal never back once answered.
import { afterAll, describe, expect, it, vi } from 'vitest'
import type { Snapshot } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { EMPTY_ICTJ, type IctjEntry, type IctjSnapshot } from '@shared/ictj'
import { COLLECTIONS } from '@shared/paths'
import { balanceSchema, CASH_ACCOUNT_ID, MBANK_ACCOUNT_ID, monthPlanSchema, SCHEMA_VERSION, transactionSchema, type Account, type Transaction } from '@shared/schema'

const api = {
  saveRecord: vi.fn(async (_c: string, record: { id: string }) => ({ record, relPath: `${record.id}.json`, readOnly: false })),
  saveRecords: vi.fn(async () => []),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(async () => undefined),
  deleteRecords: vi.fn(async () => []),
  historyKeep: vi.fn(async () => undefined)
}
vi.stubGlobal('window', { fi: api })
// The engine's day: 20 October 2026, noon in Warsaw.
vi.useFakeTimers({ toFake: ['Date'] })
vi.setSystemTime(new Date('2026-10-20T10:00:00.000Z'))
afterAll(() => vi.useRealTimers())
const data = await import('../../src/renderer/store/data')
const fleet = await import('../../src/renderer/store/fleet')
const { useIctj } = await import('../../src/renderer/store/ictj')
const { useUi } = await import('../../src/renderer/store/ui')
const { deliveriesFor } = await import('../../src/renderer/store/deliveries')
const { notThePair, skipDelivery, skipOutcome, splitRefusal } = await import('../../src/renderer/features/dock/actions')
const cash = await import('../../src/renderer/features/bridge/cashStart')
const { setPhoneCopyNow } = await import('../../src/renderer/store/copyNow')

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
let seq = 0
const nextId = () => `01K9W2S00000000000000000${String(++seq).padStart(2, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const START = '2026-10-01'
/** An archived bank account the wizard before 1.27.1 did not show – no opening of its own. */
const OLD_BANK = '01K9W2ACC00000000000000009'
const oldBank: Account = { id: OLD_BANK, name: 'Stare konto', kind: 'bank', importFormat: null, archived: true }

type Records = Snapshot['records']
function open(o: { transactions?: Transaction[]; cashOpening?: boolean; start?: string; cashStart?: string; accounts?: Account[] } = {}): void {
  const defaults = createDefaultSettings(AT)
  const fi = { ...defaults, settings: { ...defaults.settings, accounts: [...defaults.settings.accounts, ...(o.accounts ?? [])] } }
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Records
  const at = <T extends { id: string }>(dir: string, record: T) => ({ record, relPath: `${dir}/${record.id}.json`, readOnly: false })
  records.balances = [at('balances', balanceSchema.parse({ ...base(), date: START, accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(10000) }))]
  if (o.cashOpening) records.balances.push(at('balances', balanceSchema.parse({ ...base(), date: START, accountId: CASH_ACCOUNT_ID, kind: 'opening', amount: 0 })))
  records.months = [at('months', monthPlanSchema.parse({ ...base(), month: '2026-10', salary: zl(4000), envelopes: {} }))]
  records.transactions = (o.transactions ?? []).map((t) => at('transactions', t))
  const start = o.start ?? START
  data.applySnapshot({
    fi: { ...fi, settings: { ...fi.settings, budget: { ...fi.settings.budget, start, initial: { shields: 0, hull: 0, goals: {} }, ...(o.cashStart ? { cashStart: o.cashStart } : {}) } } },
    records,
    problems: [],
    conflicts: [],
    status: { dataDir: '/dane-w2', available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null },
    loadMs: 0
  })
  data.useData.setState({ startLeft: null, startMissing: [], backgroundHeld: false, appInfo: null })
  useUi.setState({ toasts: [] })
}
const lastToast = () => useUi.getState().toasts.at(-1)
const undo = () => lastToast()!.action!.run()
const txNow = (id: string) => data.useData.getState().records.transactions[id]?.record

// ------------------------------------------------------------------ P3

const entry = (date: string, amount: number): IctjEntry => ({ id: nextId(), kind: 'withdrawal', date, amount, pool: 'goals', note: '', updatedAt: null })
const snapshot = (entries: IctjEntry[]): IctjSnapshot => ({ ...EMPTY_ICTJ, dir: 'C:\\ICTJ', status: 'ok', entries, readAt: '2026-10-20T09:59:00.000Z' })
const xtb = (date: string, amount: number) => transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount, kind: 'trading', counterparty: 'XTB S.A.' })

describe('P3 (D146): „to nie ta para” w oknie – zapis w operacji, „Cofnij”', () => {
  it('para „prawie tej kwoty” do podziału: wpis ICTTJ na operacji banku, lista i silnik bez pary od razu; „Cofnij” ją przywraca', () => {
    const e = entry('2026-10-09', 118_812)
    const t = xtb('2026-10-12', zl(1200))
    open({ transactions: [t] })
    useIctj.setState({ snap: snapshot([e]) })
    const list = () => {
      const s = data.useData.getState()
      return deliveriesFor(s.records, s.fi!.settings.ictj.skipped, useIctj.getState().snap, START, '2026-10-20', s.fi!.settings.import.coveredTo)
    }
    const d = list().find((x) => x.entry?.id === e.id)!
    expect(d).toMatchObject({ near: true, transaction: { id: t.id } })
    // The engine counts the pair by the entry's pool (Cele) until a docking – precondition.
    expect(fleet.fleetNow()!.toDock.count).toBe(1)

    expect(notThePair(d)).toBe(true)
    expect(txNow(t.id)!.notPairOf).toEqual([e.id])
    expect(lastToast()).toMatchObject({ kind: 'success', action: { label: 'Cofnij' } })
    expect(lastToast()!.text).toContain('To nie ta para')
    expect(list().find((x) => x.entry?.id === e.id)!.transaction).toBeNull()
    expect(list().find((x) => x.key === `tx:${t.id}`)).toMatchObject({ entry: null, missingEntry: true })
    expect(fleet.fleetNow()!.toDock.count).toBe(0)
    // Said again: nothing more written.
    expect(notThePair(d)).toBe(false)

    undo()
    expect(txNow(t.id)).not.toHaveProperty('notPairOf')
    expect(list().find((x) => x.entry?.id === e.id)!.transaction?.id).toBe(t.id)
    expect(fleet.fleetNow()!.toDock.count).toBe(1)
  })

  it('tylko para „prawie tej kwoty”: para tej samej kwoty – nic nie zapisane', () => {
    const e = entry('2026-10-09', zl(1200))
    const t = xtb('2026-10-12', zl(1200))
    open({ transactions: [t] })
    expect(notThePair({ entry: e, transaction: t, near: false })).toBe(false)
    expect(txNow(t.id)).not.toHaveProperty('notPairOf')
  })

  it('„Cofnij” po zmianie operacji w międzyczasie – zmiana zostaje, ze słowem', () => {
    const e = entry('2026-10-09', 118_812)
    const t = xtb('2026-10-12', zl(1200))
    open({ transactions: [t] })
    expect(notThePair({ entry: e, transaction: t, near: true })).toBe(true)
    data.updateRecord('transactions', t.id, (r) => ({ ...r, note: 'sprawdzone' }))
    undo()
    expect(txNow(t.id)).toMatchObject({ note: 'sprawdzone', notPairOf: [e.id] })
  })
})

// ------------------------------------------------------------------ D143

const atm = (date: string, amount: number): Transaction =>
  transactionSchema.parse({ ...base(), date, accountId: MBANK_ACCOUNT_ID, amount: -amount, kind: 'transfer', categoryId: null, counterAccountId: CASH_ACCOUNT_ID, bothSides: true, counterparty: 'WYPŁATA W BANKOMACIE' })
const offerNow = () => {
  const s = data.useData.getState()
  return cash.cashStartOfferOf(s.fi, data.listOf(s.records.transactions), data.listOf(s.records.balances), '2026-10-20')
}
const startMoney = () => fleet.fleetNow()!.log.find((e) => e.kind === 'start')!.amount
const cashOpening = () => data.listOf(data.useData.getState().records.balances).find((b) => b.accountId === CASH_ACCOUNT_ID && b.kind === 'opening')

describe('D143: „Saldo Gotówki na start: 0 zł” – jednorazowo, z podglądem i „Cofnij”', () => {
  it('propozycja tylko, gdy dotyczy: z historią Gotówki sprzed startu – tak; z saldem Gotówki – nie', () => {
    open({ transactions: [atm('2026-08-03', zl(500)), atm('2026-09-07', zl(400))] })
    const offer = offerNow()!
    expect(offer).toEqual({ start: START, gaps: [{ accountId: CASH_ACCOUNT_ID, name: 'Gotówka', label: 'Gotówka', kind: 'cash', archived: false, before: zl(900), count: 2 }] })
    expect(cash.cashStartLabel(offer.gaps)).toBe('Saldo Gotówki na start: 0 zł')
    expect(cash.cashStartText(offer)).toBe('Gotówka nie ma salda na start – do pieniędzy startu (01.10.2026) liczy się jej historia sprzed startu: +900,00 zł.')
    open({ transactions: [atm('2026-08-03', zl(500))], cashOpening: true })
    expect(offerNow()).toBeNull()
  })

  it('podgląd skutku przed zapisem: pieniądze startu i saldo Gotówki – liczby, które da zapis', () => {
    open({ transactions: [atm('2026-08-03', zl(500)), atm('2026-09-07', zl(400))] })
    const lines = cash.cashStartPreview(offerNow()!)!
    expect(lines.find((l) => l.label === 'Pieniądze startu')).toEqual({ key: 'start', label: 'Pieniądze startu', before: zl(10900), after: zl(10000) })
    expect(lines.find((l) => l.label === 'Gotówka – saldo teraz')).toEqual({ key: `account:${CASH_ACCOUNT_ID}`, label: 'Gotówka – saldo teraz', before: zl(900), after: 0 })
    // Nothing written by the preview.
    expect(cashOpening()).toBeUndefined()
    expect(startMoney()).toBe(zl(10900))
  })

  it('„Ustaw 0 zł”: saldo otwarcia Gotówki 0 zł na dzień startu i odpowiedź w fi.json – silnik liczy start bez historii Gotówki; „Cofnij” przywraca propozycję', () => {
    open({ transactions: [atm('2026-08-03', zl(500)), atm('2026-09-07', zl(400))] })
    expect(startMoney()).toBe(zl(10900))
    expect(cash.takeCashStart(offerNow()!)).toBe(true)
    expect(cashOpening()).toMatchObject({ date: START, amount: 0, kind: 'opening' })
    expect(data.useData.getState().fi!.settings.budget.cashStart).toBe('set')
    expect(startMoney()).toBe(zl(10000))
    expect(offerNow()).toBeNull()
    expect(lastToast()!.text).toContain('Saldo Gotówki na start: 0 zł – ustawione')

    undo()
    expect(cashOpening()).toBeUndefined()
    expect(data.useData.getState().fi!.settings.budget).not.toHaveProperty('cashStart')
    expect(startMoney()).toBe(zl(10900))
    expect(offerNow()).not.toBeNull()
  })

  it('„Zostaw bez zmian” (i „×”): tylko odpowiedź – liczby bez zmian, propozycja nie wraca; „Cofnij” ją przywraca', () => {
    open({ transactions: [atm('2026-08-03', zl(500))] })
    const offer = offerNow()!
    expect(cash.keepCashStart(offer)).toBe(true)
    expect(lastToast()!.text).toContain('Saldo Gotówki na start zostaje puste')
    expect(data.useData.getState().fi!.settings.budget.cashStart).toBe('kept')
    expect(cashOpening()).toBeUndefined()
    expect(startMoney()).toBe(zl(10500))
    expect(offerNow()).toBeNull()
    // Answered once – never asked again (another answer refused too).
    expect(cash.keepCashStart(offer)).toBe(false)
    undo()
    expect(data.useData.getState().fi!.settings.budget).not.toHaveProperty('cashStart')
    expect(offerNow()).not.toBeNull()
  })

  it('propozycja sprzed chwili, a saldo Gotówki ustawione w międzyczasie (inny komputer, Ustawienia) – nic nie zapisane', () => {
    open({ transactions: [atm('2026-08-03', zl(500))] })
    const offer = offerNow()!
    data.addRecord('balances', balanceSchema.parse({ ...base(), date: START, accountId: CASH_ACCOUNT_ID, kind: 'opening', amount: zl(80) }))
    expect(cash.takeCashStart(offer)).toBe(false)
    expect(data.listOf(data.useData.getState().records.balances).filter((b) => b.accountId === CASH_ACCOUNT_ID).map((b) => b.amount)).toEqual([zl(80)])
    expect(data.useData.getState().fi!.settings.budget).not.toHaveProperty('cashStart')
  })

  it('„Cofnij” po zmianie salda Gotówki w Ustawieniach – saldo i odpowiedź zostają', () => {
    open({ transactions: [atm('2026-08-03', zl(500))] })
    expect(cash.takeCashStart(offerNow()!)).toBe(true)
    const id = cashOpening()!.id
    data.updateRecord('balances', id, (b) => ({ ...b, amount: zl(150) }))
    undo()
    expect(cashOpening()).toMatchObject({ id, amount: zl(150) })
    expect(data.useData.getState().fi!.settings.budget.cashStart).toBe('set')
  })
  it('niedokończony start (rekordy startu nie w folderze – „Dokończ”) albo zapis w toku: bez propozycji, „Ustaw 0 zł” odmawia – nigdy drugie saldo Gotówki', () => {
    open({ transactions: [atm('2026-08-03', zl(500))] })
    const offer = offerNow()!
    data.useData.setState({ startLeft: { start: START, records: [] } })
    expect(cash.cashStartOfferIn(data.useData.getState(), '2026-10-20')).toBeNull()
    expect(cash.takeCashStart(offer)).toBe(false)
    expect(lastToast()!.text).toContain('ustawisz za chwilę')
    data.useData.setState({ startLeft: null, backgroundHeld: true })
    expect(cash.cashStartOfferIn(data.useData.getState(), '2026-10-20')).toBeNull()
    expect(cash.takeCashStart(offer)).toBe(false)
    expect(cashOpening()).toBeUndefined()
    expect(data.useData.getState().fi!.settings.budget).not.toHaveProperty('cashStart')
    data.useData.setState({ backgroundHeld: false })
    expect(cash.cashStartOfferIn(data.useData.getState(), '2026-10-20')).not.toBeNull()
  })

  it('starszy budżet bez salda otwarcia innego konta z dnia startu (B8 – saldo sprzed kreatora zostało ze swoją datą; data zmieniona w Ustawieniach → Konta) – propozycja jest', () => {
    open({ transactions: [atm('2026-08-03', zl(500))] })
    const s = data.useData.getState()
    const txs = data.listOf(s.records.transactions)
    // mBank without an opening at all: a gap too (every account – D161; its start's opening on its way wins the day's tie).
    const others = data.listOf(s.records.balances).filter((b) => b.accountId !== MBANK_ACCOUNT_ID)
    expect(cash.cashStartOfferOf(s.fi, txs, others, '2026-10-20')?.gaps.map((g) => g.accountId)).toEqual([MBANK_ACCOUNT_ID, CASH_ACCOUNT_ID])
    const moved = data.listOf(s.records.balances).map((b) => ({ ...b, date: '2026-09-15' }))
    expect(cash.cashStartOfferOf(s.fi, txs, moved, '2026-10-20')).toMatchObject({ start: START, gaps: [{ accountId: CASH_ACCOUNT_ID }] })
  })

  it('budżet uruchomiony kreatorem od 1.28.0 (znacznik w fi.json razem ze startem) – nigdy propozycji, także gdy saldo Gotówki ze startu jeszcze nie przyszło', () => {
    // fi.json with the start and its mark came, the start's opening of the cash not yet (another computer's start on its way).
    open({ transactions: [atm('2026-08-03', zl(500))], cashStart: 'wizard' })
    expect(cashOpening()).toBeUndefined()
    expect(offerNow()).toBeNull()
    expect(cash.cashStartOfferIn(data.useData.getState(), '2026-10-20')).toBeNull()
    expect(cash.takeCashStart({ start: START, gaps: [{ accountId: CASH_ACCOUNT_ID, name: 'Gotówka', label: 'Gotówka', kind: 'cash', archived: false, before: zl(500), count: 1 }] })).toBe(false)
    expect(cashOpening()).toBeUndefined()
    expect(data.useData.getState().fi!.settings.budget.cashStart).toBe('wizard')
    // „×” of a proposal shown before the mark came: the mark stays.
    expect(cash.keepCashStart({ start: START, gaps: [{ accountId: CASH_ACCOUNT_ID, name: 'Gotówka', label: 'Gotówka', kind: 'cash', archived: false, before: zl(500), count: 1 }] })).toBe(false)
    expect(data.useData.getState().fi!.settings.budget.cashStart).toBe('wizard')
  })

  it('budżet bez znacznika uruchomiony w dniu wydania 1.27.1 (22.12.2026) albo później – jego kreator zapisał saldo Gotówki: bez propozycji; dzień wcześniej – jest', () => {
    expect(cash.CASH_WIZARD_SINCE).toBe('2026-12-22')
    const at = (start: string) => {
      open({ transactions: [atm('2026-08-03', zl(500))], start })
      const s = data.useData.getState()
      return cash.cashStartOfferOf(s.fi, data.listOf(s.records.transactions), data.listOf(s.records.balances), '2026-12-23')
    }
    // The start's opening of the cash (written by the wizard of 1.27.1) still on its way: never a second one with a later stamp.
    expect(at('2026-12-22')).toBeNull()
    expect(at('2026-12-21')).toMatchObject({ start: '2026-12-21', gaps: [{ accountId: CASH_ACCOUNT_ID, before: zl(500) }] })
  })

  it('start dziś – bez propozycji (rekordy startu z innego urządzenia mogą być w drodze); od następnego dnia – tak', () => {
    open({ transactions: [atm('2026-08-03', zl(500))], start: '2026-10-20' })
    const s = data.useData.getState()
    const args = [s.fi, data.listOf(s.records.transactions), data.listOf(s.records.balances)] as const
    expect(cash.cashStartOfferOf(...args, '2026-10-20')).toBeNull()
    expect(cash.cashStartOfferIn(s, '2026-10-20')).toBeNull()
    expect(cash.cashStartOfferOf(...args, '2026-10-21')).toMatchObject({ start: '2026-10-20', gaps: [{ accountId: CASH_ACCOUNT_ID, before: zl(500) }] })
  })

  it('telefon: kopia folderu nie z teraz (bez przebiegu synchronizacji po powrocie do przodu) – bez propozycji, „Ustaw 0 zł” odmawia; po przebiegu – jest', () => {
    open({ transactions: [atm('2026-08-03', zl(500))] })
    const offer = offerNow()!
    const phone = { version: '1.28.0', machineName: 'iPhone', platform: 'ios', userDataDir: '', freeze: { afterOpenMs: 0, quietMs: 0 } }
    data.useData.setState({ appInfo: phone })
    setPhoneCopyNow(false)
    expect(cash.cashStartOfferIn(data.useData.getState(), '2026-10-20')).toBeNull()
    expect(cash.takeCashStart(offer)).toBe(false)
    expect(lastToast()!.text).toContain('telefon jeszcze pobiera zmiany z OneDrive')
    expect(cashOpening()).toBeUndefined()
    expect(data.useData.getState().fi!.settings.budget).not.toHaveProperty('cashStart')
    setPhoneCopyNow(true)
    expect(cash.cashStartOfferIn(data.useData.getState(), '2026-10-20')).not.toBeNull()
    // A computer reads the folder itself: the phone's state says nothing there.
    setPhoneCopyNow(false)
    data.useData.setState({ appInfo: { ...phone, machineName: 'DOM', platform: 'win32' } })
    expect(cash.cashStartOfferIn(data.useData.getState(), '2026-10-20')).not.toBeNull()
    expect(cash.takeCashStart(offer)).toBe(true)
  })

  it('dwa urządzenia „Ustaw 0 zł” zanim OneDrive przyniósł drugie – jedno saldo otwarcia (ten sam rekord), nigdy drugie', () => {
    open({ transactions: [atm('2026-08-03', zl(500))] })
    const offer = offerNow()!
    expect(cash.takeCashStart(offer)).toBe(true)
    const mine = cashOpening()!
    // The phone's own „Ustaw 0 zł” a minute later, brought by OneDrive: its opening has the same id – the same record (its
    // other stamps at most a sync copy of the same content).
    const theirs = { ...cash.cashStartOpenings(offer, '2026-10-20T10:01:00.000Z')[0]!, updatedBy: 'iPhone' }
    expect(theirs.id).toBe(mine.id)
    data.useData.setState((s) => ({ records: { ...s.records, balances: { ...s.records.balances, [theirs.id]: { record: theirs, relPath: 'x.json', readOnly: false } } } }))
    expect(data.listOf(data.useData.getState().records.balances).filter((b) => b.accountId === CASH_ACCOUNT_ID)).toHaveLength(1)
    // Each account its own id – also two of the fixed accounts, whose ids share their time.
    const two = cash.cashStartOpenings({ start: START, gaps: [{ accountId: CASH_ACCOUNT_ID, name: 'Gotówka', label: 'Gotówka', kind: 'cash', archived: false, before: 1, count: 1 }, { accountId: MBANK_ACCOUNT_ID, name: 'mBank', label: 'mBank', kind: 'bank', archived: false, before: 1, count: 1 }] }, AT)
    expect(new Set(two.map((b) => b.id)).size).toBe(2)
    expect(cash.cashStartOpenings(offer, AT)[0]!.id).toBe(mine.id)
  })
  it('każde konto bez salda (odpowiedź 23.12.2026): Gotówka i zarchiwizowane konto bankowe – jedna propozycja, podgląd obu, „Ustaw 0 zł” oba salda, „Cofnij” oba', () => {
    const toOld = transactionSchema.parse({ ...base(), date: '2026-07-01', accountId: MBANK_ACCOUNT_ID, amount: -zl(300), kind: 'transfer', categoryId: null, counterAccountId: OLD_BANK, bothSides: true, counterparty: 'Przelew na stare konto' })
    open({ transactions: [atm('2026-08-03', zl(500)), toOld], accounts: [oldBank] })
    const offer = offerNow()!
    expect(offer.gaps.map((g) => [g.accountId, g.kind, g.before])).toEqual([
      [CASH_ACCOUNT_ID, 'cash', zl(500)],
      [OLD_BANK, 'bank', zl(300)]
    ])
    expect(cash.cashStartLabel(offer.gaps)).toBe('Salda kont „Gotówka” i „Stare konto” na start: 0 zł')
    const lines = cash.cashStartPreview(offer)!
    expect(lines.find((l) => l.key === 'start')).toMatchObject({ before: zl(10800), after: zl(10000) })
    expect(lines.find((l) => l.key === `account:${OLD_BANK}`)).toMatchObject({ label: 'Stare konto – saldo teraz', before: zl(300), after: 0 })
    expect(cash.takeCashStart(offer)).toBe(true)
    const openings = () => data.listOf(data.useData.getState().records.balances).filter((b) => b.kind === 'opening' && b.accountId !== MBANK_ACCOUNT_ID)
    expect(openings().map((b) => [b.accountId, b.date, b.amount]).sort()).toEqual([
      [CASH_ACCOUNT_ID, START, 0],
      [OLD_BANK, START, 0]
    ].sort())
    expect(startMoney()).toBe(zl(10000))
    expect(data.useData.getState().fi!.settings.budget.cashStart).toBe('set')
    undo()
    expect(openings()).toEqual([])
    expect(data.useData.getState().fi!.settings.budget).not.toHaveProperty('cashStart')
    expect(startMoney()).toBe(zl(10800))
  })

  it('plik salda w folderze nieczytelny (np. tylko w chmurze) – bez propozycji, „Ustaw 0 zł” odmawia: saldo otwarcia konta może być w nim', () => {
    open({ transactions: [atm('2026-08-03', zl(500))] })
    const offer = offerNow()!
    data.useData.setState({ problems: [{ relPath: 'balances/2026/2026-10-01_01K9W2SXXXXXXXXXXXXXXXXXXX.json', kind: 'corrupt', message: 'nie da się odczytać', unreadable: true }] })
    expect(cash.cashStartOfferIn(data.useData.getState(), '2026-10-20')).toBeNull()
    expect(cash.takeCashStart(offer)).toBe(false)
    expect(lastToast()!.text).toContain('plik salda otwarcia w folderze jest teraz nieczytelny')
    expect(cashOpening()).toBeUndefined()
    // A file whose name is no record's – read by no device: no opening in it.
    data.useData.setState({ problems: [{ relPath: 'balances/notatka.json', kind: 'unknown-file', message: 'Nieznany plik JSON' }] })
    expect(cash.cashStartOfferIn(data.useData.getState(), '2026-10-20')).not.toBeNull()
    data.useData.setState({ problems: [{ relPath: 'transactions/2026/x.json', kind: 'corrupt', message: 'nie da się odczytać' }] })
    expect(cash.cashStartOfferIn(data.useData.getState(), '2026-10-20')).not.toBeNull()
  })

  it('konto, które doszło po pokazaniu propozycji (np. import historii zarchiwizowanego konta) – „Ustaw 0 zł” nic nie zapisuje i nie zamyka propozycji: okno pokazuje je teraz', () => {
    open({ transactions: [atm('2026-08-03', zl(500))], accounts: [oldBank] })
    const offer = offerNow()!
    expect(offer.gaps.map((g) => g.accountId)).toEqual([CASH_ACCOUNT_ID])
    data.addRecord('transactions', transactionSchema.parse({ ...base(), date: '2026-07-01', accountId: MBANK_ACCOUNT_ID, amount: -zl(300), kind: 'transfer', categoryId: null, counterAccountId: OLD_BANK, bothSides: true, counterparty: 'Przelew' }))
    const now = offerNow()!
    expect(now.gaps.map((g) => g.accountId)).toEqual([CASH_ACCOUNT_ID, OLD_BANK])
    const openings = () => data.listOf(data.useData.getState().records.balances).filter((b) => b.kind === 'opening').map((b) => b.accountId).sort()
    expect(cash.takeCashStart(offer)).toBe(false)
    expect(lastToast()!.text).toBe('Propozycja obejmuje teraz także konto „Stare konto” – sprawdź skutek i ustaw jeszcze raz.')
    expect(openings()).toEqual([MBANK_ACCOUNT_ID])
    expect(data.useData.getState().fi!.settings.budget).not.toHaveProperty('cashStart')
    // With it in the preview: both set.
    expect(cash.takeCashStart(now)).toBe(true)
    expect(openings()).toEqual([CASH_ACCOUNT_ID, MBANK_ACCOUNT_ID, OLD_BANK].sort())
  })

  it('aktywne konto bankowe dodane po starcie z historią sprzed startu – też w propozycji (D161); „Zostaw bez zmian” po dojściu konta spoza podglądu – nic nie zapisane', () => {
    const newBank: Account = { id: '01K9W2ACC00000000000000010', name: 'Nowe konto', kind: 'bank', importFormat: null, archived: false }
    open({ transactions: [atm('2026-08-03', zl(500))], accounts: [newBank] })
    const offer = offerNow()!
    expect(offer.gaps.map((g) => g.accountId)).toEqual([CASH_ACCOUNT_ID])
    data.addRecord('transactions', transactionSchema.parse({ ...base(), date: '2026-07-01', accountId: MBANK_ACCOUNT_ID, amount: -zl(300), kind: 'transfer', categoryId: null, counterAccountId: newBank.id, bothSides: true, counterparty: 'Przelew' }))
    expect(offerNow()!.gaps.map((g) => g.accountId)).toEqual([CASH_ACCOUNT_ID, newBank.id])
    expect(cash.keepCashStart(offer)).toBe(false)
    expect(lastToast()!.text).toBe('Propozycja obejmuje teraz także konto „Nowe konto” – sprawdź skutek i zdecyduj jeszcze raz.')
    expect(data.useData.getState().fi!.settings.budget).not.toHaveProperty('cashStart')
    expect(cash.keepCashStart(offerNow()!)).toBe(true)
    expect(data.useData.getState().fi!.settings.budget.cashStart).toBe('kept')
  })

  it('„Pomiń wpis” przy parze w saldach otwarcia: słowa „w saldach otwarcia”, okno jej nie dzieli', () => {
    const e = entry('2026-10-01', 118_812)
    const t = xtb('2026-09-30', zl(1200))
    open({ transactions: [t] })
    expect(skipOutcome({ transaction: t, direction: 'in', state: 'before-start' })).toBe('wpływ w banku jest już w saldach otwarcia')
    expect(skipOutcome({ transaction: t, direction: 'in', state: 'pending' })).toBe('wpływ w banku zostaje w budżecie zwykłą kolejnością podziału')
    expect(skipDelivery({ entry: e, transaction: t, direction: 'in', state: 'before-start' })).toBe(true)
    expect(lastToast()!.text).toContain('wpływ w banku jest już w saldach otwarcia')
    expect(splitRefusal({ state: 'skipped', transaction: t, pairInOpenings: 'start' })).toContain('sprzed startu budżetu')
    expect(splitRefusal({ state: 'skipped', transaction: t, pairInOpenings: 'opening' })).toContain('sprzed salda otwarcia konta')
    expect(splitRefusal({ state: 'skipped', transaction: t })).toBeNull()
    // A return goes out of the bank: its own word.
    expect(splitRefusal({ state: 'skipped', transaction: t, pairInOpenings: 'start', direction: 'out' })).toMatch(/^Wypływ w banku tego wpisu/)
  })

  it('pominięty wpis, którego parą jest operacja zadokowana – okno ze starego powiadomienia go nie dzieli (nigdy drugi raz na Portfelu XTB)', () => {
    const t = xtb('2026-10-12', zl(1200))
    // The operation stays its own row's (`transaction` null on the skipped one): never „Podziel na Portfelu XTB” for it.
    expect(splitRefusal({ state: 'skipped', transaction: null, pairDocked: true, direction: 'in' })).toBe('Wpływ w banku tego wpisu jest już podzielony – przywróć wpis, żeby podzielić go z pulą wpisu.')
    expect(splitRefusal({ state: 'skipped', transaction: null, pairDocked: true, direction: 'out' })).toMatch(/^Wypływ w banku tego wpisu jest już podzielony/)
    expect(splitRefusal({ state: 'skipped', transaction: null })).toBeNull()
    expect(t.id).toBeTruthy()
  })

  it('powód propozycji: Gotówka i zarchiwizowane – słowa kreatora; aktywne konto bez salda – „nie ma salda otwarcia”, saldo w drodze ustąpi', () => {
    const gap = (accountId: string, name: string, kind: Account['kind'], archived: boolean) => ({ accountId, name, label: name, kind, archived, before: zl(300), count: 2 })
    const cashGap = gap(CASH_ACCOUNT_ID, 'Gotówka', 'cash', false)
    const archivedGap = gap(OLD_BANK, 'Stare konto', 'bank', true)
    const activeGap = gap('01K9W2ACC00000000000000010', 'Nowe konto', 'bank', false)
    expect(cash.cashStartWhy({ start: START, gaps: [cashGap, archivedGap] })).toBe(
      'Kreator startu bierze puste saldo za 0 zł, ale ten budżet wystartował bez zapisanych sald kont „Gotówka” i „Stare konto” – dlatego do pieniędzy startu (01.10.2026) liczy się ich historia sprzed startu: 4 operacje, razem 600,00 zł (np. wypłaty z bankomatu zapisane jako przelew własny).'
    )
    expect(cash.cashStartWhy({ start: START, gaps: [activeGap] })).toBe(
      'Konto „Nowe konto” nie ma salda otwarcia – do pieniędzy startu (01.10.2026) liczy się jego historia sprzed startu: 2 operacje, razem 300,00 zł. Jeśli jego saldo jest jeszcze w drodze z OneDrive, saldo z propozycji mu ustąpi.'
    )
    expect(cash.cashStartWhy({ start: START, gaps: [cashGap, activeGap] })).toContain('Konta „Gotówka” i „Nowe konto” nie mają salda otwarcia')
    expect(cash.cashStartWhy({ start: START, gaps: [cashGap, activeGap] })).toContain('Jeśli ich salda są jeszcze w drodze z OneDrive, salda z propozycji im ustąpią.')
  })

  it('B8: saldo Gotówki z marca (sprzed startu) przychodzi po „Ustaw 0 zł” – liczy się ono, nie 0 zł z propozycji', () => {
    open({ transactions: [atm('2026-08-03', zl(500))] })
    expect(cash.takeCashStart(offerNow()!)).toBe(true)
    expect(startMoney()).toBe(zl(10000))
    data.addRecord('balances', balanceSchema.parse({ ...base(), date: '2026-03-02', accountId: CASH_ACCOUNT_ID, kind: 'opening', amount: zl(5000) }))
    expect(data.listOf(data.useData.getState().records.balances).filter((b) => b.accountId === CASH_ACCOUNT_ID)).toHaveLength(2)
    expect(fleet.fleetNow()!.accounts.find((a) => a.id === CASH_ACCOUNT_ID)?.opening).toEqual({ date: '2026-03-02', amount: zl(5000) })
    // 10 000 zł of mBank + 5 000 zł and the ATM withdrawal after it (500 zł).
    expect(startMoney()).toBe(zl(15500))
  })

  it('dwa konta „Gotówka” (zarchiwizowane i bieżące) – zarchiwizowane nazwane w propozycji i w podglądzie', () => {
    const oldCash: Account = { id: '01K9W2ACC00000000000000011', name: 'Gotówka', kind: 'cash', importFormat: null, archived: true }
    const toOldCash = transactionSchema.parse({ ...base(), date: '2026-07-01', accountId: MBANK_ACCOUNT_ID, amount: -zl(200), kind: 'transfer', categoryId: null, counterAccountId: oldCash.id, bothSides: true, counterparty: 'Przelew' })
    // The current „Gotówka” has its opening: only the archived one.
    open({ transactions: [toOldCash], accounts: [oldCash], cashOpening: true })
    const offer = offerNow()!
    expect(offer.gaps).toEqual([{ accountId: oldCash.id, name: 'Gotówka', label: 'Gotówka (zarchiwizowane)', kind: 'cash', archived: true, before: zl(200), count: 1 }])
    expect(cash.cashStartLabel(offer.gaps)).toBe('Saldo konta „Gotówka” (zarchiwizowane) na start: 0 zł')
    expect(cash.cashStartText(offer)).toContain('Konto „Gotówka” (zarchiwizowane) nie ma salda na start')
    expect(cash.cashStartPreview(offer)!.find((l) => l.key === `account:${oldCash.id}`)).toMatchObject({ label: 'Gotówka (zarchiwizowane) – saldo teraz', before: zl(200), after: 0 })
  })

  it('nazwy w propozycji – faktyczne konto: „Gotówka”, konto o innej nazwie, konto bankowe, kilka kont po nazwach', () => {
    const gap = (accountId: string, name: string, kind: Account['kind'] = 'cash', label = name, archived = false) => ({ accountId, name, label, kind, archived, before: zl(100), count: 1 })
    const own = [gap(CASH_ACCOUNT_ID, 'Portfel')]
    const bank = [gap(OLD_BANK, 'Stare konto', 'bank')]
    const two = [gap(CASH_ACCOUNT_ID, 'Gotówka'), gap(OLD_BANK, 'Stare konto', 'bank')]
    const three = [...two, gap('01K9W2ACC00000000000000007', 'Skarbonka')]
    expect(cash.cashStartLabel(own)).toBe('Saldo konta „Portfel” na start: 0 zł')
    expect(cash.cashStartLabel(bank)).toBe('Saldo konta „Stare konto” na start: 0 zł')
    // A bank account named as the cash is no „Gotówka” of the budget.
    expect(cash.cashStartLabel([gap(OLD_BANK, 'Gotówka', 'bank')])).toBe('Saldo konta „Gotówka” na start: 0 zł')
    expect(cash.cashStartLabel(two)).toBe('Salda kont „Gotówka” i „Stare konto” na start: 0 zł')
    expect(cash.cashStartLabel(three)).toBe('Salda kont „Gotówka”, „Stare konto” i „Skarbonka” na start: 0 zł')
    expect(cash.cashStartText({ start: START, gaps: own })).toBe('Konto „Portfel” nie ma salda na start – do pieniędzy startu (01.10.2026) liczy się jego historia sprzed startu: +100,00 zł.')
    expect(cash.cashStartText({ start: START, gaps: bank })).toBe('Konto „Stare konto” nie ma salda na start – do pieniędzy startu (01.10.2026) liczy się jego historia sprzed startu: +100,00 zł.')
    expect(cash.cashStartText({ start: START, gaps: two })).toBe('Konta „Gotówka” i „Stare konto” nie mają salda na start – do pieniędzy startu (01.10.2026) liczy się ich historia sprzed startu: +200,00 zł.')
    expect(cash.cashStartWithout(two)).toBe('bez zapisanych sald kont „Gotówka” i „Stare konto”')
    expect(cash.cashStartWithout(own)).toBe('bez zapisanego salda konta „Portfel”')
    expect(cash.cashStartWithout([gap(CASH_ACCOUNT_ID, 'Gotówka')])).toBe('bez zapisanego salda Gotówki')
    // The ATM withdrawals as the example only with a cash account among them.
    expect(cash.cashStartHasCash(two)).toBe(true)
    expect(cash.cashStartHasCash(bank)).toBe(false)
    open({ transactions: [atm('2026-08-03', zl(500))] })
    expect(cash.keepCashStart({ start: START, gaps: own })).toBe(true)
    expect(lastToast()!.text).toContain('Saldo konta „Portfel” na start zostaje puste')
  })
})
