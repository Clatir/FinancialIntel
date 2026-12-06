// R2-1 (przegląd 1.24.0, T633): the budget started on another computer while this window's wizard is open. A running
// budget is never started again (T51): the wizard closes with a word, its draft goes, and „Uruchom budżet” – from the
// wizard or straight on the disk (`writeStart`) – refuses, the other computer's start, split and openings kept.
// Probes: docs/przeglad-1.24.0/proby/R2/_proba-R2-wizard-remote-start, proby/W2/_proba-W2-wizard2.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RecordEntry, Snapshot } from '@shared/api'
import { warsawNow } from '@shared/calc/dates'
import { createDefaultSettings } from '@shared/defaults'
import { DEFAULT_MACHINE_PREFS } from '@shared/machine'
import { COLLECTIONS } from '@shared/paths'
import { balanceSchema, MBANK_ACCOUNT_ID, SCHEMA_VERSION, XTB_WALLET_ACCOUNT_ID, type SettingsFile } from '@shared/schema'

const saved = <T,>(r: T): RecordEntry<T> => ({ record: r, relPath: 'x.json', readOnly: false })
const tray = { closeToTray: true, launchAtLogin: false, autostartAsked: true, notified: false, loginSupported: false }
const api = {
  saveRecord: vi.fn(async (_c: string, r: unknown) => saved(r)),
  saveRecords: vi.fn(async (_c: string, rs: Array<{ id: string }>) => rs.map((r) => ({ id: r.id, entry: saved(r) }))),
  saveSettings: vi.fn(async (f: unknown) => f),
  deleteRecord: vi.fn(),
  deleteRecords: vi.fn(),
  historyKeep: vi.fn(),
  folderShown: vi.fn(async () => undefined),
  trayPrefs: vi.fn(async () => tray),
  setTrayPrefs: vi.fn(async () => tray),
  setMachinePrefs: vi.fn(async () => DEFAULT_MACHINE_PREFS)
}
const storage = new Map<string, string>()
/** Every key written to the storage (the start's memo never kept for a start refused before `writeStart`). */
const written: string[] = []
/** Called once when a key starting with it is written (the start's memo – the moment `writeStart` is on its way). */
let onSet: { prefix: string; run: () => void } | null = null
vi.stubGlobal('localStorage', {
  getItem: (k: string) => storage.get(k) ?? null,
  setItem: (k: string, v: string) => {
    storage.set(k, v)
    written.push(k)
    if (onSet && k.startsWith(onSet.prefix)) {
      const run = onSet.run
      onSet = null
      run()
    }
  },
  removeItem: (k: string) => void storage.delete(k)
})
vi.stubGlobal('window', { fi: api })
const data = await import('../../src/renderer/store/data')
const { useUi } = await import('../../src/renderer/store/ui')
const wizard = await import('../../src/renderer/features/wizard/state')

const status = { dataDir: '/dane', available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null }
const AT = '2026-11-20T09:00:00.000Z'
const openingB = balanceSchema.parse({ schemaVersion: SCHEMA_VERSION, id: '01KB0000000000000000000001', createdAt: AT, updatedAt: AT, updatedBy: 'DESKTOP', date: '2026-11-20', accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: 1_234_500 })
const toasts = () => useUi.getState().toasts.map((t) => t.text)
const draftKeys = () => [...storage.keys()].filter((k) => k.startsWith('fi.wizard.draft:'))
const finish = () => wizard.finishWizard({ salary: 500_000, hull: 0, goals: {}, tanks: {}, envelopes: {} })

/** fi.json as the other computer wrote it with its start (20.11.2026, hull 3 000 zł). */
function startedOnB(start: string): SettingsFile {
  const fi = data.useData.getState().fi!
  return { ...fi, updatedAt: '2026-12-01T10:00:00.000Z', updatedBy: 'DESKTOP', settings: { ...fi.settings, budget: { start, initial: { shields: 0, hull: 300_000, goals: {} } } } }
}

/** The other computer's start reaching this window (the folder's watcher), its opening balance with it. */
function arriveFromB(start = '2026-11-20'): void {
  data.applyChange({
    upserts: [{ collection: 'balances', entry: { record: openingB, relPath: 'balances/2026/2026-11-20_x.json', readOnly: false } }],
    removals: [],
    fi: startedOnB(start),
    problems: [],
    conflicts: [],
    status: data.useData.getState().status!,
    origin: 'external'
  })
}

beforeEach(() => {
  for (const f of Object.values(api)) f.mockClear()
  onSet = null
  storage.clear()
  written.length = 0
  useUi.setState({ toasts: [] })
  data.useData.setState({ appInfo: null })
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  data.applySnapshot({ fi: createDefaultSettings('2026-01-01T00:00:00.000Z'), records, problems: [], conflicts: [], status, loadMs: 0 })
  wizard.startWizard()
  // Typed on this computer days ago: mBank 10 000 zł.
  wizard.patchWizard({ balances: { [MBANK_ACCOUNT_ID]: 1_000_000, [XTB_WALLET_ACCOUNT_ID]: 0 }, salary: 500_000, step: 6 })
})

describe('R2-1: start budżetu z drugiego komputera w trakcie kreatora (T51, T633)', () => {
  it('kreator zamyka się z komunikatem, szkic znika; „Uruchom budżet” odmawia – start, podział i saldo otwarcia z drugiego komputera zostają', async () => {
    expect(draftKeys()).toHaveLength(1)
    arriveFromB()
    expect(data.useData.getState().fi?.settings.budget.start).toBe('2026-11-20')
    // The wizard is over in this window: WizardPage shows „Budżet działa od…”, not the steps.
    expect(wizard.useWizard.getState().active).toBe(false)
    expect(toasts()).toContain('Budżet uruchomiono na komputerze DESKTOP (działa od 20.11.2026) – kreator tutaj zamknięty, jego odpowiedzi nie zostały użyte.')
    // The draft gone – and not written again by a later change of the wizard's state.
    expect(draftKeys()).toEqual([])
    wizard.patchWizard({ step: 2 })
    expect(draftKeys()).toEqual([])
    // „Uruchom budżet” all the same (a click on its way): refused, nothing written – and nothing said again.
    const said = toasts().length
    expect(await finish()).toBe(false)
    expect(toasts()).toHaveLength(said)
    const fi = data.useData.getState().fi!
    expect({ start: fi.settings.budget.start, hull: fi.settings.budget.initial?.hull }).toEqual({ start: '2026-11-20', hull: 300_000 })
    expect(data.useData.getState().records.balances[openingB.id]?.record).toMatchObject({ amount: 1_234_500, date: '2026-11-20' })
    expect(api.saveSettings).not.toHaveBeenCalled()
    expect(api.saveRecord).not.toHaveBeenCalled()
    expect(api.saveRecords).not.toHaveBeenCalled()
    expect(data.useData.getState().startLeft).toBeNull()
    expect(toasts().some((t) => t.startsWith('Okręt wypłynął') || t.startsWith('Budżet uruchomiony'))).toBe(false)
  })

  it('komunikat mówi, co kreator zostawił w folderze', () => {
    wizard.noteTrace('domownik „Ola”')
    arriveFromB()
    expect(toasts()).toContain('Budżet uruchomiono na komputerze DESKTOP (działa od 20.11.2026) – kreator tutaj zamknięty, jego odpowiedzi nie zostały użyte. Zostaje w folderze: domownik „Ola”.')
  })

  it('start przychodzi, gdy „Uruchom budżet” jest już w drodze: zapis na dysku odmawia, kreator zamyka się, nic do „Dokończ”', async () => {
    // The start's memo is kept just before fi.json's write: the other computer's start arrives at that moment.
    onSet = { prefix: 'fi.start.left:', run: () => arriveFromB() }
    expect(await finish()).toBe(false)
    expect(onSet).toBeNull()
    const fi = data.useData.getState().fi!
    expect({ start: fi.settings.budget.start, hull: fi.settings.budget.initial?.hull }).toEqual({ start: '2026-11-20', hull: 300_000 })
    expect(data.useData.getState().records.balances[openingB.id]?.record).toMatchObject({ amount: 1_234_500, date: '2026-11-20' })
    expect(api.saveSettings).not.toHaveBeenCalled()
    expect(api.saveRecords).not.toHaveBeenCalled()
    // Nothing of this computer's start kept for „Dokończ” – neither in the window nor on this computer.
    expect(data.useData.getState().startLeft).toBeNull()
    expect([...storage.keys()].filter((k) => k.startsWith('fi.start.left:'))).toEqual([])
    expect(wizard.useWizard.getState().active).toBe(false)
    expect(draftKeys()).toEqual([])
    expect(toasts().filter((t) => t.startsWith('Budżet uruchomiono na komputerze DESKTOP'))).toHaveLength(1)
    expect(toasts().some((t) => t.startsWith('Budżet nie wystartował'))).toBe(false)
  })

  it('start przychodzi w trakcie zapisu zmian sprzed startu: start odmawia, zanim cokolwiek z niego zostanie na tym komputerze', async () => {
    // A change from before „Uruchom budżet” (the ship's name), written first – the other computer's start comes meanwhile.
    data.updateSettings((f) => ({ ...f, settings: { ...f.settings, shipName: 'Sokół' } }))
    api.saveSettings.mockImplementationOnce(async (f: unknown) => {
      arriveFromB()
      return f
    })
    expect(await finish()).toBe(false)
    const fi = data.useData.getState().fi!
    expect({ start: fi.settings.budget.start, hull: fi.settings.budget.initial?.hull, ship: fi.settings.shipName }).toEqual({ start: '2026-11-20', hull: 300_000, ship: 'Sokół' })
    expect(api.saveSettings.mock.calls.every(([f]) => (f as SettingsFile).settings.budget.start !== warsawNow().date)).toBe(true)
    expect(written.filter((k) => k.startsWith('fi.start.left:'))).toEqual([])
    expect(wizard.useWizard.getState().active).toBe(false)
    expect(toasts().filter((t) => t.startsWith('Budżet uruchomiono na komputerze DESKTOP'))).toHaveLength(1)
  })

  it('zapis startu na dysku (`writeStart`) odmawia przy działającym budżecie – niezależnie od ekranu, też przy starcie z tego samego dnia', async () => {
    const today = warsawNow().date
    // Started on the other computer today: the memo of this start (the same day) must not stay for „Dokończ”.
    arriveFromB(today)
    const apply = vi.fn()
    // This computer's start would add an opening of the XTB wallet – one the folder does not have.
    const openingA = balanceSchema.parse({ ...openingB, id: '01KB0000000000000000000002', updatedBy: 'LAPTOP', date: today, accountId: XTB_WALLET_ACCOUNT_ID, amount: 50_000 })
    const records = [{ collection: 'balances' as const, record: openingA }]
    const r = await data.writeStart({ update: (f) => ({ ...f, settings: { ...f.settings, budget: { start: today, initial: { shields: 0, hull: 0, goals: {} } } } }), start: today, records, apply, limitMs: 15_000, slow: () => undefined })
    expect(r).toEqual({ kind: 'running', start: today, by: 'DESKTOP' })
    expect(apply).not.toHaveBeenCalled()
    expect(api.saveSettings).not.toHaveBeenCalled()
    expect(data.useData.getState().fi?.settings.budget.initial?.hull).toBe(300_000)
    expect(data.useData.getState().startLeft).toBeNull()
    expect([...storage.keys()].filter((k) => k.startsWith('fi.start.left:'))).toEqual([])
  })

  it('start w ustawieniach podpisanych przez ten komputer (historia fi.json, odzyskanie z kopii): kreator zamknięty neutralnym słowem, nie „na drugim komputerze”', async () => {
    data.useData.setState({ appInfo: { machineName: 'LAPTOP' } as never })
    wizard.noteTrace('domownik „Ola”')
    // fi.json brought back by this computer's main process (`historyRestore`, `backupRecover`): stamped with its name.
    const fi = data.useData.getState().fi!
    data.adoptSettings({ ...fi, updatedAt: '2026-12-01T10:00:00.000Z', updatedBy: 'LAPTOP', settings: { ...fi.settings, budget: { start: '2026-11-20', initial: { shields: 0, hull: 300_000, goals: {} } } } })
    expect(wizard.useWizard.getState().active).toBe(false)
    expect(draftKeys()).toEqual([])
    expect(toasts()).toEqual(['Budżet ma już start (działa od 20.11.2026) – kreator zamknięty, jego odpowiedzi nie zostały użyte. Zostaje w folderze: domownik „Ola”.'])
    // „Uruchom budżet” all the same: refused, nothing written, nothing said again.
    expect(await finish()).toBe(false)
    expect(toasts()).toHaveLength(1)
    expect(api.saveSettings).not.toHaveBeenCalled()
  })

  it('start z drugiego komputera zachowany albo scalony w Synchronizacji (kopia fi.json, podpis tego komputera): ani „przywrócone ustawienia”, ani „na komputerze LAPTOP”', () => {
    data.useData.setState({ appInfo: { machineName: 'LAPTOP' } as never })
    // The conflict's copy of fi.json (the start DESKTOP wrote) kept here: the main process stamps it with this computer.
    data.applyChange({ upserts: [], removals: [], fi: { ...startedOnB('2026-11-20'), updatedBy: 'LAPTOP' }, problems: [], conflicts: [], status: data.useData.getState().status!, origin: 'local' })
    expect(wizard.useWizard.getState().active).toBe(false)
    expect(draftKeys()).toEqual([])
    expect(toasts()).toEqual(['Budżet ma już start (działa od 20.11.2026) – kreator zamknięty, jego odpowiedzi nie zostały użyte.'])
  })

  it('start z drugiego komputera, gdy ten komputer zna swoją nazwę: nadal „na komputerze DESKTOP”', () => {
    data.useData.setState({ appInfo: { machineName: 'LAPTOP' } as never })
    arriveFromB()
    expect(wizard.useWizard.getState().active).toBe(false)
    expect(toasts()).toEqual(['Budżet uruchomiono na komputerze DESKTOP (działa od 20.11.2026) – kreator tutaj zamknięty, jego odpowiedzi nie zostały użyte.'])
  })

  it('własny start tego komputera: bez komunikatu o drugim komputerze', async () => {
    expect(await finish()).toBe(true)
    expect(data.useData.getState().fi?.settings.budget.start).toBe(warsawNow().date)
    expect(toasts().some((t) => t.startsWith('Budżet uruchomiono na'))).toBe(false)
    expect(toasts().some((t) => t.startsWith('Okręt wypłynął') || t.startsWith('Budżet uruchomiony'))).toBe(true)
  })
})
