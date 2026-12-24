/**
 * W8 (1.29.0): a balance confirmed with one click – „Zgadza się” confirms the amount SHOWN at the row, never one the
 * folder's data changed in the meantime; every confirmation has „Cofnij” (its record and the correction it added – only
 * while still as it wrote them).
 */
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Snapshot } from '@shared/api'
import { balanceAt } from '@shared/calc/balances'
import { addDays, warsawNow } from '@shared/calc/dates'
import { createDefaultSettings } from '@shared/defaults'
import { derivedId } from '@shared/ids'
import { COLLECTIONS } from '@shared/paths'
import { balanceSchema, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Balance, type Transaction } from '@shared/schema'

const api = {
  saveRecord: vi.fn(async (_c: string, record: { id: string }) => ({ record, relPath: `${record.id}.json`, readOnly: false })),
  saveRecords: vi.fn(async (_c: string, list: Array<{ id: string }>) => list.map((record) => ({ record, relPath: `${record.id}.json`, readOnly: false }))),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(async (_c: string): Promise<void> => undefined),
  deleteRecords: vi.fn(async (_c: string, ids: readonly string[]) => ids.map((id) => ({ id }))),
  historyKeep: vi.fn(async () => undefined)
}
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })
vi.stubGlobal('window', { fi: api })
// Now: Wednesday 4 November 2026, noon in Warsaw.
vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
const NOON = new Date('2026-11-04T11:00:00.000Z')
const LATER = new Date('2026-11-04T15:00:00.000Z')
vi.setSystemTime(NOON)
afterAll(() => vi.useRealTimers())
const data = await import('../../src/renderer/store/data')
const balances = await import('../../src/renderer/features/balances/actions')
const { useUi } = await import('../../src/renderer/store/ui')

const zl = (v: number) => Math.round(v * 100)
const AT = '2026-01-01T00:00:00.000Z'
const TODAY = warsawNow().date
const BANK = MBANK_ACCOUNT_ID
let seq = 0
const nextId = () => `01K9K5S000000000000000${String(++seq).padStart(4, '0')}`
const base = () => ({ schemaVersion: SCHEMA_VERSION, id: nextId(), createdAt: AT, updatedAt: AT })
const tx = (amount: number, over: Partial<Transaction> = {}): Transaction =>
  transactionSchema.parse({ ...base(), date: addDays(TODAY, -3), accountId: BANK, amount: zl(amount), kind: amount < 0 ? 'expense' : 'income', ...over })
const opening = (amount: number): Balance => balanceSchema.parse({ ...base(), date: addDays(TODAY, -20), accountId: BANK, kind: 'opening', amount: zl(amount) })

let folder = 0
/** 20 000 zł on the opening, 150 zł spent since → 19 850 zł in the app. */
function open(o: { balances?: Balance[]; transactions?: Transaction[]; readOnly?: boolean } = {}): void {
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  const entry = <T extends { id: string }>(dir: string, record: T) => ({ record, relPath: `${dir}/${record.id}.json`, readOnly: false })
  records.balances = (o.balances ?? [opening(20000)]).map((b) => entry('balances', b))
  records.transactions = (o.transactions ?? [tx(-150)]).map((t) => entry('transactions', t))
  data.applySnapshot({
    fi: createDefaultSettings(AT),
    records,
    problems: [],
    conflicts: [],
    status: { dataDir: `/dane-k5b-${++folder}`, available: true, readOnly: !!o.readOnly, readOnlyReason: o.readOnly ? 'Tylko do odczytu.' : null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null },
    loadMs: 0
  })
  useUi.setState({ toasts: [] })
}
const all = <T,>(map: Record<string, { record: T }>): T[] => Object.values(map).map((e) => e.record)
const balancesNow = () => all(data.useData.getState().records.balances)
const confirmations = () => balancesNow().filter((b) => b.kind === 'confirmation')
const corrections = () => all(data.useData.getState().records.transactions).filter((t) => t.kind === 'correction')
const toasts = () => useUi.getState().toasts
const lastToast = () => toasts().at(-1)!
/** The account's balance in the app at the end of today. */
const inApp = () => balanceAt(BANK, TODAY, all(data.useData.getState().records.transactions), balancesNow())
/** The disk's answers read (its part of a „Cofnij” goes only after them). */
const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve()
}
const undoOf = (text: string) => toasts().find((t) => t.text.startsWith(text) && t.action?.label === 'Cofnij')!.action!.run
const KEPT = 'Nic nie cofnięto – zmieniło się od tego czasu i zostaje, jak jest.'

beforeEach(() => {
  vi.clearAllMocks()
  vi.setSystemTime(NOON)
})

describe('W8: „Zgadza się” potwierdza pokazaną kwotę', () => {
  it('saldo jak pokazane: potwierdzenie tej kwoty, bez korekty, z „Cofnij”', async () => {
    open()
    expect(balances.confirmShown(BANK, zl(19850), 'mBank')).toBe('done')
    expect(confirmations()).toHaveLength(1)
    expect(confirmations()[0]).toMatchObject({ accountId: BANK, date: TODAY, amount: zl(19850), correctionId: null, confirmedAt: NOON.toISOString() })
    expect(corrections()).toEqual([])
    expect(lastToast().text.replace(/\s/g, ' ')).toBe('mBank: saldo potwierdzone (19 850,00 zł).')
    undoOf('mBank: saldo potwierdzone')()
    expect(confirmations()).toEqual([])
    await vi.waitFor(() => expect(api.deleteRecord).toHaveBeenCalledTimes(1))
    expect(toasts().some((t) => t.kind === 'error')).toBe(false)
  })

  it('dane doczytane z OneDrive między pokazaniem a kliknięciem: nic się nie zapisuje – ani potwierdzenie, ani korekta', () => {
    open()
    // Another device's expense arrives: the row the user compared with the bank still said 19 850 zł.
    data.addRecord('transactions', tx(-40, { date: TODAY }))
    expect(balances.confirmShown(BANK, zl(19850), 'mBank')).toBe('changed')
    expect(confirmations()).toEqual([])
    expect(corrections()).toEqual([])
    expect(toasts().some((t) => t.text.includes('potwierdzone'))).toBe(false)
    expect(balances.confirmShown(BANK, zl(19810), 'mBank')).toBe('done')
    expect(confirmations().map((b) => b.amount)).toEqual([zl(19810)])
  })

  it('konto bez salda otwarcia: pokazana kwota niczego nie ustawia – saldo otwarcia tylko z wpisanej kwoty', () => {
    open({ balances: [] })
    expect(balances.confirmShown(BANK, 0, 'mBank')).toBe('changed')
    expect(balancesNow()).toEqual([])
  })

  it('folder tylko do odczytu: nic się nie zapisuje, bez „saldo potwierdzone”', () => {
    open({ readOnly: true })
    expect(balances.confirmShown(BANK, zl(19850), 'mBank')).toBe('no')
    expect(confirmations()).toEqual([])
    expect(toasts().some((t) => t.text.includes('potwierdzone'))).toBe(false)
  })
})

describe('W8: „Cofnij” potwierdzenia salda', () => {
  it('przy różnicy: znika potwierdzenie i dodana korekta', async () => {
    open()
    expect(balances.confirmBalance(BANK, zl(19800), TODAY, 'mBank')).toMatchObject({ kind: 'correction', diff: zl(-50) })
    expect(corrections().map((t) => t.amount)).toEqual([zl(-50)])
    undoOf('mBank: rozbieżność salda')()
    await settle()
    expect(confirmations()).toEqual([])
    expect(corrections()).toEqual([])
    // Confirmed again after it: written as the first time (the same ids on every computer).
    balances.confirmBalance(BANK, zl(19800), TODAY, 'mBank')
    expect(confirmations()).toHaveLength(1)
    expect(corrections()).toHaveLength(1)
  })

  it('korekta wyjaśniona po potwierdzeniu: potwierdzenie znika, korekta zostaje i to jest powiedziane', async () => {
    open()
    balances.confirmBalance(BANK, zl(19800), TODAY, 'mBank')
    const undo = undoOf('mBank: rozbieżność salda')
    data.updateRecord('transactions', corrections()[0]!.id, (t) => ({ ...t, explained: true }))
    undo()
    await settle()
    expect(confirmations()).toEqual([])
    expect(corrections()).toHaveLength(1)
    expect(lastToast().text).toBe('Potwierdzenie cofnięte. Korekta salda zmieniona od tego czasu zostaje, jak jest (Operacje).')
  })

  it('korekta usunięta wcześniej: potwierdzenie cofa się bez błędu', async () => {
    open()
    balances.confirmBalance(BANK, zl(19800), TODAY, 'mBank')
    const undo = undoOf('mBank: rozbieżność salda')
    await data.deleteRecord('transactions', corrections()[0]!.id)
    undo()
    expect(confirmations()).toEqual([])
    expect(toasts().some((t) => t.kind === 'error')).toBe(false)
  })

  it('potwierdzenie zapisane znowu później: starszy „Cofnij” niczego nie rusza – także korekty', () => {
    open()
    balances.confirmBalance(BANK, zl(19800), TODAY, 'mBank')
    const undo = undoOf('mBank: rozbieżność salda')
    vi.setSystemTime(new Date('2026-11-04T15:00:00.000Z'))
    expect(balances.confirmShown(BANK, zl(19800), 'mBank')).toBe('done')
    undo()
    expect(confirmations()).toHaveLength(1)
    expect(corrections()).toHaveLength(1)
    expect(lastToast().text).toBe(KEPT)
    // The later one's: back to the first confirmation, its correction not its own – it stays.
    undoOf('mBank: saldo potwierdzone')()
    expect(confirmations()).toMatchObject([{ confirmedAt: NOON.toISOString(), correctionId: corrections()[0]!.id }])
    expect(corrections()).toHaveLength(1)
  })

  it('saldo otwarcia ustawione z salda w banku: „Cofnij” je usuwa; zmienione potem – zostaje', () => {
    open({ balances: [] })
    expect(balances.confirmBalance(BANK, zl(500), TODAY, 'mBank')).toMatchObject({ kind: 'opening', amount: zl(650) })
    undoOf('mBank: saldo otwarcia ustawione')()
    expect(balancesNow()).toEqual([])
    balances.confirmBalance(BANK, zl(500), TODAY, 'mBank')
    const undo = undoOf('mBank: saldo otwarcia ustawione')
    balances.setOpening(BANK, zl(700), addDays(TODAY, -3))
    undo()
    expect(balancesNow().map((b) => b.amount)).toEqual([zl(700)])
    expect(lastToast().text).toBe(KEPT)
  })

  // The review of the group (p1): the older toast's „Cofnij” left 2 000 zł in the app under 1 500 zł confirmed.
  it('saldo potwierdzone później razem z tą korektą: starszy „Cofnij” niczego nie rusza i mówi dlaczego; po cofnięciu nowszego działa', async () => {
    open({ balances: [opening(1650)] })
    expect(inApp()).toBe(zl(1500))
    // Typed by mistake, then the right balance: two corrections.
    balances.confirmBalance(BANK, zl(1000), TODAY, 'mBank')
    const older = lastToast().action!.run
    vi.setSystemTime(LATER)
    balances.confirmBalance(BANK, zl(1500), TODAY, 'mBank')
    const newer = lastToast().action!.run
    expect(corrections().map((t) => t.amount)).toEqual([zl(-500), zl(500)])
    expect(inApp()).toBe(zl(1500))
    older()
    await settle()
    expect(inApp()).toBe(zl(1500))
    expect(confirmations()).toHaveLength(2)
    expect(corrections()).toHaveLength(2)
    expect(lastToast().text).toBe('Nic nie cofnięto – saldo tego konta potwierdzono później, już z tą korektą. Popraw ją w Operacjach.')
    // The newer first, then the older one: all of it as before both.
    newer()
    await settle()
    expect(confirmations().map((b) => b.amount)).toEqual([zl(1000)])
    expect(inApp()).toBe(zl(1000))
    older()
    await settle()
    expect(confirmations()).toEqual([])
    expect(corrections()).toEqual([])
    expect(inApp()).toBe(zl(1500))
  })

  it('potwierdzone później samo saldo dnia sprzed korekty: „Cofnij” działa jak dotąd', async () => {
    open()
    balances.confirmBalance(BANK, zl(19800), TODAY, 'mBank')
    const undo = undoOf('mBank: rozbieżność salda')
    vi.setSystemTime(LATER)
    // A file of the bank to the end of the day before: its balance has no correction of today in it.
    expect(balances.confirmBalance(BANK, zl(19850), addDays(TODAY, -1), 'mBank')).toMatchObject({ kind: 'match' })
    undo()
    await settle()
    expect(corrections()).toEqual([])
    expect(confirmations().map((b) => b.amount)).toEqual([zl(19850)])
  })

  // The disk refuses a file held by another program (B9): never half of a „Cofnij”.
  it('odmowa dysku przy potwierdzeniu: jego korekta zostaje z nim; przy korekcie: potwierdzenie wraca', async () => {
    const REFUSED = 'Plik jest używany przez inny program.'
    for (const refusedFile of ['balances', 'transactions']) {
      open()
      balances.confirmBalance(BANK, zl(19800), TODAY, 'mBank')
      const [confirmed, corrected] = [confirmations()[0]!, corrections()[0]!]
      api.deleteRecord.mockImplementation(async (collection: string) => {
        if (collection === refusedFile) throw new Error(REFUSED)
      })
      undoOf('mBank: rozbieżność salda')()
      await settle()
      expect(confirmations().map((b) => b.id), refusedFile).toEqual([confirmed.id])
      expect(confirmations()[0], refusedFile).toMatchObject({ amount: zl(19800), correctionId: corrected.id })
      expect(corrections().map((t) => t.id), refusedFile).toEqual([corrected.id])
      expect(inApp(), refusedFile).toBe(zl(19800))
      expect(toasts().filter((t) => t.kind === 'error').map((t) => t.text), refusedFile).toEqual([REFUSED])
      api.deleteRecord.mockImplementation(async () => undefined)
    }
  })

  it('saldo potwierdzone znowu, zanim dysk odpowie na „Cofnij”: korekta zostaje, bo to saldo już ją ma', async () => {
    open()
    balances.confirmBalance(BANK, zl(19800), TODAY, 'mBank')
    let answer: () => void = () => undefined
    api.deleteRecord.mockImplementationOnce(() => new Promise<void>((resolve) => (answer = resolve)))
    undoOf('mBank: rozbieżność salda')()
    await settle()
    // The balance shown still has the correction in it.
    vi.setSystemTime(LATER)
    expect(balances.confirmShown(BANK, zl(19800), 'mBank')).toBe('done')
    answer()
    await settle()
    expect(confirmations().map((b) => b.amount)).toEqual([zl(19800)])
    expect(corrections().map((t) => t.amount)).toEqual([zl(-50)])
    expect(inApp()).toBe(zl(19800))
    expect(lastToast().text).toBe('Nic nie cofnięto – saldo tego konta potwierdzono później, już z tą korektą. Popraw ją w Operacjach.')
  })

  it('saldo otwarcia ustawione z salda w banku, potem saldo potwierdzone: „Cofnij” otwarcia odmawia ze słowem', async () => {
    open({ balances: [] })
    balances.confirmBalance(BANK, zl(500), TODAY, 'mBank')
    const undo = undoOf('mBank: saldo otwarcia ustawione')
    vi.setSystemTime(LATER)
    expect(balances.confirmShown(BANK, zl(500), 'mBank')).toBe('done')
    undo()
    await settle()
    expect(inApp()).toBe(zl(500))
    expect(balancesNow()).toHaveLength(2)
    expect(lastToast().text).toBe('Nic nie cofnięto – saldo tego konta potwierdzono później. Saldo otwarcia zmienisz w Ustawieniach → Konta.')
  })

  it('kwoty ukryte: komunikat bez kwoty', async () => {
    const { setAmountsHidden } = await import('../../src/renderer/components/fields')
    open()
    setAmountsHidden(true)
    try {
      balances.confirmBalance(BANK, zl(19850), TODAY, 'mBank')
      expect(lastToast().text).toBe('mBank: saldo potwierdzone (••• zł).')
    } finally {
      setAmountsHidden(false)
    }
  })

  it('id wpisów jak dotąd (B129): to samo saldo potwierdzone na dwóch komputerach to jeden wpis', () => {
    open()
    balances.confirmBalance(BANK, zl(19800), TODAY, 'mBank')
    const key = `${BANK}:${TODAY}:${zl(19800)}`
    expect(confirmations()[0]!.id).toBe(derivedId(BANK, `confirmation:${key}`))
    expect(corrections()[0]!.id).toBe(derivedId(BANK, `correction:${key}:${zl(-50)}`))
  })
})
