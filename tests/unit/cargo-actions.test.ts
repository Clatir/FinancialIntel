import { describe, expect, it, vi } from 'vitest'
import type { RecordEntry, Snapshot } from '@shared/api'
import { warsawNow, addMonths } from '@shared/calc/dates'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'
import { containerSchema, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type Container, type Transaction } from '@shared/schema'

// The renderer's stores talk to the main process through window.fi (preload); here a mock that takes every write.
const saved = <T,>(r: T): RecordEntry<T> => ({ record: r, relPath: 'x.json', readOnly: false })
const api = {
  saveRecord: vi.fn(async (_c: string, r: unknown) => saved(r)),
  // As the main process answers a batch: each record by its id.
  saveRecords: vi.fn(async (_c: string, rs: Array<{ id: string }>) => rs.map((r) => ({ id: r.id, entry: saved(r) }))),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(),
  deleteRecords: vi.fn(),
  historyKeep: vi.fn()
}
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })
vi.stubGlobal('window', { fi: api })
const data = await import('../../src/renderer/store/data')
const ui = await import('../../src/renderer/store/ui')
const cargo = await import('../../src/renderer/features/cargo/actions')

const ID = '01K7S000000000000000000D01'
const STAMP = '2025-01-01T10:00:00.000Z'
const tax = containerSchema.parse({ schemaVersion: SCHEMA_VERSION, createdAt: STAMP, updatedAt: STAMP, id: ID, name: 'Podatek od nieruchomości', amount: 40_000, cycleMonths: 12, dueMonth: '2026-03', amountAt: STAMP })

function load(containers: Container[]): void {
  const fi = createDefaultSettings('2026-01-01T00:00:00.000Z')
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  records.containers = containers.map((c) => ({ record: c, relPath: `containers/${c.id}.json`, readOnly: false }))
  data.applySnapshot({
    fi,
    records,
    problems: [],
    conflicts: [],
    status: { dataDir: '/dane', available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null },
    loadMs: 0
  })
}
const current = () => data.useData.getState().records.containers[ID]!.record

describe('zmiana masy kontenera zapisuje swoją chwilę (1.9.0, przegląd grupy U)', () => {
  it('harmonogram miesięcy i historia kwot zmieniają masę – nowa chwila zmiany; notatka i ta sama lista – nie', () => {
    load([tax])
    cargo.patchContainer(ID, { note: 'płatne w gminie' })
    expect(current().amountAt).toBe(STAMP)
    cargo.patchContainer(ID, { schedule: [] })
    expect(current().amountAt).toBe(STAMP)
    cargo.patchContainer(ID, { schedule: [3, 5, 9, 11] })
    const scheduled = current().amountAt
    expect(scheduled).not.toBe(STAMP)
    expect(current().schedule).toEqual([3, 5, 9, 11])
    // A new amount: the months before keep the old one – the change stamped.
    cargo.patchContainer(ID, { amount: 45_000 })
    expect(current().past).toEqual([{ until: addMonths(warsawNow().month, -1), amount: 40_000 }])
    // „Jedna kwota we wszystkich miesiącach”: the history gone – the mass of months before changed, stamped.
    load([{ ...current(), amountAt: STAMP }])
    cargo.clearPast(current())
    expect(current().past).toEqual([])
    expect(current().amountAt).not.toBe(STAMP)
  })
})

/**
 * E2-5 (1.24.3, T660): „Połącz płatności … z tym kontenerem” changes many operations at once – its toast has „Cofnij”
 * (CLAUDE.md, `ui.md`: changes of many with „Cofnij”), by the rule of T418 (`store/undo.ts`): it takes back the payments
 * still as the link left them, those changed since stay as they are – said.
 */
describe('E2-5: „Połącz płatności” z „Cofnij” (T660)', () => {
  const PLAY = '01K9G3E5C00000000000000001'
  const OTHER = '01K9G3E5C00000000000000002'
  /** A container deleted (B58) – its payment is free to link. */
  const GONE = '01K9G3E5C00000000000000009'
  const phone = containerSchema.parse({ schemaVersion: SCHEMA_VERSION, createdAt: STAMP, updatedAt: STAMP, id: PLAY, name: 'Telefon Play', amount: 5000, dueMonth: '2026-10', dueDay: 20, counterparty: 'PLAY' })
  const other = containerSchema.parse({ schemaVersion: SCHEMA_VERSION, createdAt: STAMP, updatedAt: STAMP, id: OTHER, name: 'Telefon firmowy', amount: 6000, dueMonth: '2026-10', dueDay: 5 })
  const pay = (n: number, date: string, over: Partial<Transaction> = {}): Transaction =>
    transactionSchema.parse({ schemaVersion: SCHEMA_VERSION, createdAt: STAMP, updatedAt: STAMP, id: `01K9G3E5T0000000000000000${n}`, date, accountId: MBANK_ACCOUNT_ID, amount: -5000, kind: 'expense', counterparty: 'PLAY', ...over })
  // The budget from 01.10.2026: the payee's payments link from 01.09 (T379).
  const september = pay(1, '2026-09-20')
  const october = pay(2, '2026-10-20')
  const november = pay(3, '2026-11-20')

  function open(transactions: Transaction[]): void {
    const fi = createDefaultSettings('2026-01-01T00:00:00.000Z')
    fi.settings.budget.start = '2026-10-01'
    const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
    records.containers = [phone, other].map((c) => ({ record: c, relPath: `containers/${c.id}.json`, readOnly: false }))
    records.transactions = transactions.map((t) => ({ record: t, relPath: `transactions/2026/${t.date}_${t.id}.json`, readOnly: false }))
    data.applySnapshot({
      fi,
      records,
      problems: [],
      conflicts: [],
      status: { dataDir: '/dane', available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null },
      loadMs: 0
    })
    ui.useUi.setState({ toasts: [] })
  }
  const linkedTo = (t: Transaction) => data.useData.getState().records.transactions[t.id]!.record.containerId
  const tx = (t: Transaction) => data.useData.getState().records.transactions[t.id]!.record
  const toastOf = (start: string) => ui.useUi.getState().toasts.find((t) => t.text.startsWith(start))
  const texts = () => ui.useUi.getState().toasts.map((t) => t.text)

  it('próba z przeglądu: „Cofnij” rozłącza płatności połączone tym kliknięciem – są znowu zwykłymi wydatkami', () => {
    open([september, october, november])
    expect(cargo.linkPayments(PLAY, 'PLAY')).toBe(3)
    expect([september, october, november].map(linkedTo)).toEqual([PLAY, PLAY, PLAY])
    const shown = toastOf('Połączono ze stałą opłatą: 3 płatności od 01.09.2026.')
    expect(shown?.action?.label).toBe('Cofnij')
    shown!.action!.run()
    expect([september, october, november].map(linkedTo)).toEqual([null, null, null])
    // Nothing changed since: nothing more said.
    expect(texts().some((t) => t.includes('od tego czasu'))).toBe(false)
  })

  it('płatności zmienione po połączeniu (notatka, inny kontener) zostają, jak są – ze słowem; reszta wraca', () => {
    open([september, october, november])
    cargo.linkPayments(PLAY, 'PLAY')
    data.updateRecord('transactions', september.id, (t) => ({ ...t, note: 'rata za telefon' }))
    data.updateRecord('transactions', october.id, (t) => ({ ...t, containerId: OTHER }))
    toastOf('Połączono ze stałą opłatą')!.action!.run()
    expect(tx(september)).toMatchObject({ containerId: PLAY, note: 'rata za telefon' })
    expect(linkedTo(october)).toBe(OTHER)
    expect(linkedTo(november)).toBeNull()
    expect(texts()).toContain('Cofnięte płatności: 1; zmienione od tego czasu zostają, jak są: 2.')
  })

  it('płatność usuniętego kontenera (B58) wraca, jak była – z jego id, nie z pustym polem', () => {
    const stale = pay(4, '2026-10-21', { containerId: GONE })
    open([stale, november])
    expect(cargo.linkPayments(PLAY, 'PLAY')).toBe(2)
    expect([linkedTo(stale), linkedTo(november)]).toEqual([PLAY, PLAY])
    toastOf('Połączono ze stałą opłatą: 2 płatności')!.action!.run()
    expect([linkedTo(stale), linkedTo(november)]).toEqual([GONE, null])
  })

  it('dodanie jednej opłaty łączy jej płatności – jeden komunikat, „Cofnij” usuwa opłatę i rozłącza je (D167)', async () => {
    open([september, october])
    const draft = { ...cargo.emptyDraft(), name: 'Nowy Play', amount: 5000, counterparty: 'PLAY' }
    const id = cargo.addContainer(draft)!
    expect([september, october].map(linkedTo)).toEqual([id, id])
    expect(texts()).toEqual([expect.stringMatching(/^Dodano stałą opłatę: Nowy Play 50,00 zł\. Połączone płatności: 2\.$/)])
    const shown = toastOf('Dodano stałą opłatę')
    expect(shown?.action?.label).toBe('Cofnij')
    shown!.action!.run()
    await new Promise((done) => setTimeout(done, 0))
    expect([september, october].map(linkedTo)).toEqual([null, null])
    expect(data.useData.getState().records.containers[id]).toBeUndefined()
    expect(texts().some((t) => t.includes('od tego czasu'))).toBe(false)
  })

  it('ciche łączenie (kreator startu) i brak płatności – bez „Cofnij”', () => {
    open([september])
    expect(cargo.linkPayments(PLAY, 'PLAY', true)).toBe(1)
    expect(toastOf('Połączono ze stałą opłatą: 1 płatność od 01.09.2026.')?.action).toBeUndefined()
    open([])
    // With a container added and nothing to link: nothing said.
    expect(cargo.linkPayments(PLAY, 'PLAY', true)).toBe(0)
    expect(texts()).toEqual([])
    expect(cargo.linkPayments(PLAY, 'PLAY')).toBe(0)
    expect(toastOf('Brak płatności do połączenia.')?.action).toBeUndefined()
  })
})
