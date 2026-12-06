import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FolderStatus, OpenFolderResult, Snapshot } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'
import type { ImportRule, SettingsFile } from '@shared/schema'
import { listaCsv } from '../e2e/mbank-csv'

// G2-3 (I2-1 of the review of 1.24.0, T635–T636): another folder opened while „Importuj” runs. The import holds its
// folder – `switchFolder` refuses under it, and it never starts while another folder opens (T635); after each of its
// waits it checks the folder and what the folder took – „Zaimportowano” only after the writes, the old folder's file
// session closed at a change of the folder (T636, T235 / B101).
let release: (() => void) | null = null
const resolvedSaveRecords = async (_c: string, records: Array<{ id: string }>) => records.map((record) => ({ id: record.id, entry: { record, relPath: `${record.id}.json`, readOnly: false } }))
const hangingBackup = () => new Promise<string>((r) => (release = () => r('C:\\b\\pre-import.zip')))
const api = {
  saveRecord: vi.fn(async (_c: string, record: { id: string }) => ({ record, relPath: `${record.id}.json`, readOnly: false })),
  saveRecords: vi.fn(resolvedSaveRecords),
  saveSettings: vi.fn(async (f: SettingsFile) => f),
  deleteRecord: vi.fn(async () => undefined),
  deleteRecords: vi.fn(async (_c: string, ids: readonly string[]) => ids.map((id) => ({ id }))),
  historyKeep: vi.fn(async () => undefined),
  historyDeleted: vi.fn(async (): Promise<unknown[]> => []),
  // The backup of the whole folder takes a while (a ZIP of thousands of files on OneDrive).
  importBackup: vi.fn(hangingBackup),
  folderShown: vi.fn(async () => undefined)
}
vi.stubGlobal('window', { fi: api })
const data = await import('../../src/renderer/store/data')
const state = await import('../../src/renderer/features/import/state')
const ui = await import('../../src/renderer/store/ui')

const enc = (s: string) => new TextEncoder().encode(s)
const P = { from: '2026-11-01', to: '2026-11-30' }
const FILE_A = enc(listaCsv([{ date: '2026-11-03', amount: 10, name: 'PIEKARNIA A' }, { date: '2026-11-04', amount: 20, name: 'KIOSK A' }], P))
const ruleOfB = { id: 'rule-b', match: 'zabka', mode: 'exact', direction: 'out', label: 'Żabka', kind: 'expense', categoryId: null, refundable: false, household: false, memberId: null, counterAccountId: null, learned: false, hits: 3, updatedAt: '2026-11-01T00:00:00.000Z' } as ImportRule

let folder = 0
function snapshotOf(rules: ImportRule[] = []): Snapshot {
  const fi: SettingsFile = createDefaultSettings('2026-01-01T00:00:00.000Z')
  const records = Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Snapshot['records']
  const status: FolderStatus = { dataDir: `/dane-g2-3-${++folder}`, available: true, readOnly: false, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null }
  return { fi: { ...fi, settings: { ...fi.settings, import: { ...fi.settings.import, rules } } }, records, problems: [], conflicts: [], status, loadMs: 0 }
}
const s = () => state.useImport.getState()
const d = () => data.useData.getState()
const dir = () => d().status!.dataDir
const ops = () => data.listOf(d().records.transactions)
const batches = () => data.listOf(d().records.imports)
const hasRuleB = () => d().fi!.settings.import.rules.some((r) => r.id === 'rule-b')
const toasts = () => ui.useUi.getState().toasts.map((t) => `${t.kind}: ${t.text}`)
const imported = () => toasts().some((t) => t.startsWith('success: Zaimportowano'))
async function until(ready: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !ready(); i++) await new Promise((r) => setTimeout(r, 0))
  expect(ready()).toBe(true)
}
const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0))
}

// What a test left waiting (a failed assertion before its release): let go after it, so the next one starts clean.
const leftovers: Array<() => void> = []
const later = <T extends (...a: never[]) => void>(fn: T): T => (leftovers.push(fn as () => void), fn)

afterEach(async () => {
  for (let i = 0; i < 200; i++) {
    release?.()
    for (const fn of leftovers.splice(0)) fn()
    if (!s().busy && !d().switching) break
    await new Promise((r) => setTimeout(r, 0))
  }
  data.useData.setState({ switching: false })
})

beforeEach(() => {
  vi.clearAllMocks()
  // Once-answers a failed test did not use go too.
  for (const m of [api.importBackup, api.saveRecords, api.saveSettings, api.historyDeleted]) m.mockReset()
  api.importBackup.mockImplementation(hangingBackup)
  api.saveRecords.mockImplementation(resolvedSaveRecords)
  api.saveSettings.mockImplementation(async (f: SettingsFile) => f)
  api.historyDeleted.mockImplementation(async () => [])
  release = null
  state.closeImport()
  ui.useUi.setState({ toasts: [] })
})

async function fileOpen(): Promise<string> {
  data.applySnapshot(snapshotOf())
  await state.loadImportFile('A.csv', FILE_A, 'ref-A')
  expect(s().plan!.rows.every((p) => p.status === 'new')).toBe(true)
  return dir()
}

describe('G2-3 (T635): import i zmiana folderu wykluczają się', () => {
  it('zmiana folderu w trakcie importu – odmowa „Trwa import”, okno wyboru się nie otwiera, import kończy się w swoim folderze', async () => {
    const dirA = await fileOpen()
    const run = state.runImport()
    await until(() => !!release)
    const open = vi.fn(async (): Promise<OpenFolderResult> => ({ ok: true, snapshot: snapshotOf([ruleOfB]) }))
    const res = await data.switchFolder(open)
    expect(res).toEqual({ unsaved: 'Trwa import – poczekaj, aż się skończy.' })
    expect(open).not.toHaveBeenCalled()
    expect(d().switching).toBe(false)
    expect(dir()).toBe(dirA)
    release!()
    await run
    expect(dir()).toBe(dirA)
    expect(ops().map((t) => t.counterparty).sort()).toEqual(['KIOSK A', 'PIEKARNIA A'])
    expect(batches()).toHaveLength(1)
    expect(imported()).toBe(true)
    // The import over: the folder changes as before.
    const again = await data.switchFolder(open)
    expect('unsaved' in again).toBe(false)
    expect(open).toHaveBeenCalledTimes(1)
    expect(hasRuleB()).toBe(true)
    expect(ops()).toHaveLength(0)
  })

  it('„Importuj” w trakcie otwierania innego folderu – nic się nie zaczyna, po otwarciu plik starego folderu zamknięty', async () => {
    await fileOpen()
    let finishOpen: ((r: OpenFolderResult) => void) | null = null
    const switching = data.switchFolder(
      () =>
        new Promise<OpenFolderResult>((r) => {
          finishOpen = r
          later(() => r({ ok: true, snapshot: snapshotOf() }))
        })
    )
    await until(() => !!finishOpen)
    expect(d().switching).toBe(true)
    const run = state.runImport()
    await settle()
    expect(api.importBackup).not.toHaveBeenCalled()
    expect(s().busy).toBe(false)
    expect(toasts()).toContain(`error: ${data.SWITCHING_MESSAGE}`)
    await run
    finishOpen!({ ok: true, snapshot: snapshotOf([ruleOfB]) })
    await switching
    expect(ops()).toHaveLength(0)
    expect(hasRuleB()).toBe(true)
    expect(s().fileName).toBeNull()
    expect(s().plan).toBeNull()
    expect(imported()).toBe(false)
  })

  it('„Importuj”, gdy zmiana folderu zapisuje jeszcze zmiany starego – nic się nie zaczyna', async () => {
    await fileOpen()
    let releaseSave: (() => void) | null = null
    api.saveSettings.mockImplementationOnce((f: SettingsFile) => new Promise<SettingsFile>((r) => (releaseSave = later(() => r(f)))))
    data.updateSettings((f) => ({ ...f, settings: { ...f.settings, sync: { ...f.settings.sync, remoteChanges: 'ask' } } }))
    const open = vi.fn(async (): Promise<OpenFolderResult> => ({ ok: true, snapshot: snapshotOf() }))
    const switching = data.switchFolder(open)
    await until(() => !!releaseSave)
    expect(d().switching).toBe(false)
    const run = state.runImport()
    await settle()
    expect(toasts()).toContain(`error: ${data.SWITCHING_MESSAGE}`)
    expect(api.importBackup).not.toHaveBeenCalled()
    releaseSave!()
    await switching
    await run
    expect(open).toHaveBeenCalledTimes(1)
    expect(api.importBackup).not.toHaveBeenCalled()
    expect(ops()).toHaveLength(0)
    expect(s().fileName).toBeNull()
    expect(imported()).toBe(false)
  })
})

describe('G2-3 (T636): import sprawdza folder po każdym czekaniu i wyniki zapisów', () => {
  it('inny folder otwarty w trakcie kopii (poza switchFolder) – w nowym folderze nic, komunikat, sesja pliku zamknięta', async () => {
    await fileOpen()
    const run = state.runImport()
    await until(() => !!release)
    data.applySnapshot(snapshotOf([ruleOfB]))
    release!()
    await run
    await settle()
    expect(ops()).toHaveLength(0)
    expect(batches()).toHaveLength(0)
    expect(hasRuleB()).toBe(true)
    expect(api.saveRecords).not.toHaveBeenCalled()
    expect(api.saveSettings).not.toHaveBeenCalled()
    expect(toasts()).toContain('error: Import przerwany: w trakcie zmienił się folder danych – nic nie zaimportowano.')
    expect(imported()).toBe(false)
    // T235: the old folder's file never stays open in the new one.
    expect(s().fileName).toBeNull()
    expect(s().file).toBeNull()
    expect(s().plan).toBeNull()
    expect(s().done).toBeNull()
  })

  it('inny folder otwarty przed sprawdzeniem planu – sesja pliku starego folderu nie zostaje w nowym (T235, B101)', async () => {
    await fileOpen()
    let releaseHistory: (() => void) | null = null
    api.historyDeleted.mockImplementationOnce(() => new Promise<unknown[]>((r) => (releaseHistory = later(() => r([])))))
    api.importBackup.mockImplementation(async () => 'C:\\b\\pre-import.zip')
    const run = state.runImport()
    await until(() => !!releaseHistory)
    data.applySnapshot(snapshotOf([ruleOfB]))
    releaseHistory!()
    await run
    await settle()
    expect(api.importBackup).not.toHaveBeenCalled()
    expect(ops()).toHaveLength(0)
    expect(toasts()).toContain('error: Import przerwany: w trakcie zmienił się folder danych – nic nie zaimportowano.')
    expect(s().fileName).toBeNull()
    expect(s().plan).toBeNull()
    expect(s().deletedRows).toEqual([])
  })

  it('otwieranie innego folderu zaczęte w trakcie kopii – nic nie zapisane, bez „Zaimportowano”, plik zostaje otwarty', async () => {
    const dirA = await fileOpen()
    const run = state.runImport()
    await until(() => !!release)
    data.useData.setState({ switching: true })
    release!()
    await run
    data.useData.setState({ switching: false })
    expect(dir()).toBe(dirA)
    expect(ops()).toHaveLength(0)
    expect(batches()).toHaveLength(0)
    expect(toasts()).toContain('error: Import przerwany: w trakcie zmienił się folder danych – nic nie zaimportowano.')
    expect(imported()).toBe(false)
    expect(s().done).toBeNull()
    expect(s().fileName).toBe('A.csv')
    expect(s().file).not.toBeNull()
  })

  it('folder tylko do odczytu od chwili kopii (np. niedostępny) – nic nie zapisane, powód, plik zostaje otwarty', async () => {
    await fileOpen()
    const run = state.runImport()
    await until(() => !!release)
    data.useData.setState((st) => ({ status: { ...st.status!, readOnly: true, readOnlyReason: 'folder niedostępny' } }))
    release!()
    await run
    expect(ops()).toHaveLength(0)
    expect(batches()).toHaveLength(0)
    expect(toasts()).toContain('error: Folder jest tylko do odczytu (folder niedostępny) – import niemożliwy.')
    expect(imported()).toBe(false)
    expect(s().done).toBeNull()
    expect(s().file).not.toBeNull()
  })

  it('folder przestaje przyjmować zmiany w trakcie zapisu operacji – bez „Zaimportowano”, komunikat, czego nie zapisano', async () => {
    await fileOpen()
    let releaseSave: (() => void) | null = null
    api.saveRecords.mockImplementationOnce((c: string, records: Array<{ id: string }>) => new Promise((r) => (releaseSave = later(() => void resolvedSaveRecords(c, records).then(r)))))
    const run = state.runImport()
    await until(() => !!release)
    release!()
    await until(() => !!releaseSave)
    data.useData.setState((st) => ({ status: { ...st.status!, readOnly: true, readOnlyReason: 'folder niedostępny' } }))
    releaseSave!()
    await run
    // The operations are in (B95 – the file closed with its result); the batch the folder did not take is not offered.
    expect(ops().map((t) => t.counterparty).sort()).toEqual(['KIOSK A', 'PIEKARNIA A'])
    expect(batches()).toHaveLength(0)
    expect(s().done?.batchId).toBeNull()
    expect(imported()).toBe(false)
    expect(toasts()).toContain('error: Import niepełny: folder przestał przyjmować zmiany w trakcie – operacje z pliku są zaimportowane, ale nie zapisano paczki „Cofnij import”.')
  })

  it('inny folder otwarty w trakcie zapisu – reszta importu nie trafia do nowego folderu, komunikat, sesja zamknięta', async () => {
    await fileOpen()
    let releaseSave: (() => void) | null = null
    api.saveRecords.mockImplementationOnce((c: string, records: Array<{ id: string }>) => new Promise((r) => (releaseSave = later(() => void resolvedSaveRecords(c, records).then(r)))))
    const run = state.runImport()
    await until(() => !!release)
    release!()
    await until(() => !!releaseSave)
    data.applySnapshot(snapshotOf([ruleOfB]))
    releaseSave!()
    await run
    await settle()
    expect(ops()).toHaveLength(0)
    expect(batches()).toHaveLength(0)
    expect(hasRuleB()).toBe(true)
    expect(imported()).toBe(false)
    expect(toasts()).toContain(
      'error: Import przerwany: w trakcie zapisu zmienił się folder danych – część importu mogła zostać w poprzednim folderze; otwórz go i sprawdź operacje.'
    )
    expect(s().fileName).toBeNull()
    expect(s().done).toBeNull()
  })
})
