// The phone's `window.fi` (T307): errors cross like Electron's (the window strips the prefix), what only a computer does
// says so, the quick entry in the same window, a notification's tap kept until the window listens, this phone's
// preferences, its use and presence, the folder's changes after the window shows the folder.
import { beforeEach, describe, expect, it } from 'vitest'
import { PC_ONLY, PhoneHost, phoneTapTag, type KeyValue, type Notifications, type PhoneNotice } from '../../src/mobile/host/host'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MIRROR } from '../../src/mobile/sync/engine'
import type { ChangeSet, QuickData } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { newId } from '@shared/ids'
import { serializeRecord } from '@shared/records'
import { MBANK_ACCOUNT_ID, SCHEMA_VERSION } from '@shared/schema'

const CREATED = '2026-01-01T00:00:00.000Z'
const enc = new TextEncoder()
const dec = new TextDecoder()

function memoryKv(): KeyValue & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return { data, get: async (k) => data.get(k) ?? null, set: async (k, v) => void data.set(k, v), remove: async (k) => void data.delete(k) }
}

function fakeNotifications(): Notifications & { shown: PhoneNotice[]; tap(tag: string): void } {
  let cb: ((tag: string) => void) | null = null
  return {
    shown: [],
    show: async function (n) {
      this.shown.push(n)
    },
    onTap: (fn) => {
      cb = fn
    },
    tap: (tag) => cb?.(tag)
  }
}

let vfs: Vfs
let now = Date.parse('2026-10-21T10:00:00Z')

beforeEach(async () => {
  vfs = new Vfs(new MemoryPersistence())
  await vfs.load()
  useVfs(vfs)
  now = Date.parse('2026-10-21T10:00:00Z')
})

function host(kv = memoryKv(), notifications = fakeNotifications()) {
  const h = new PhoneHost({ version: '1.13.0', kv, notifications, openUrl: async () => undefined, now: () => now })
  return { h, kv, notifications }
}

async function seedFolder(): Promise<void> {
  await vfs.mkdir(MIRROR, { recursive: true })
  await vfs.writeFile(`${MIRROR}/fi.json`, enc.encode(serializeRecord('fi', createDefaultSettings(CREATED))))
}

describe('window.fi na telefonie', () => {
  it('błąd jak z Electrona – okno zdejmuje przedrostek; funkcja komputera mówi, że jest na komputerze', async () => {
    const { h } = host()
    const g = globalThis as unknown as { window?: unknown }
    g.window = { fi: h.api }
    const { errorMessage } = await import('../../src/renderer/lib/api')
    const e = await h.api.saveRecord('transactions', {} as never).catch((x: unknown) => x)
    expect((e as Error).message).toMatch(/^Error invoking remote method 'fi:saveRecord': Error: Folder danych nie jest jeszcze gotowy/)
    expect(errorMessage(e)).toMatch(/^Folder danych nie jest jeszcze gotowy/)
    const pc = await h.api.exportZip().catch((x: unknown) => x)
    expect(errorMessage(pc)).toBe(PC_ONLY)
    expect(await h.api.loadCurrent()).toBeNull()
    expect((await h.api.appInfo()).platform).toBe('ios')
  })

  it('szybki wpis w tym samym oknie: arkusz, prośba o dane, odświeżenie tylko przy otwartym, wpis i wynik', async () => {
    const { h } = host()
    const sheet: boolean[] = []
    const requests: number[] = []
    const updates: Array<QuickData | null> = []
    const drafts: unknown[] = []
    h.quickSheet.on((v) => sheet.push(v))
    h.api.onQuickRequest(() => requests.push(1))
    h.api.onQuickUpdate((d) => updates.push(d))
    h.api.onQuickAdd((d) => drafts.push(d))
    const results: unknown[] = []
    h.api.onQuickResult((r) => results.push(r))
    await h.api.quickUpdate(null)
    expect(updates).toEqual([])
    await h.api.quickOpen()
    expect(sheet).toEqual([true])
    expect(requests).toHaveLength(1)
    await h.api.quickUpdate(null)
    expect(updates).toEqual([null])
    await h.api.quickAdd({ amount: -1250 })
    expect(drafts).toEqual([{ amount: -1250 }])
    await h.api.quickResult({ ok: true } as never)
    expect(results).toEqual([{ ok: true }])
    // „Popraw” and „Cofnij” of the saved entry (P5) – the same window answers; the sheet has its own height.
    const acts: unknown[] = []
    h.api.onQuickAct((a) => acts.push(a))
    await h.api.quickAct({ do: 'undo', id: 'X' })
    await h.api.quickFit(300)
    expect(acts).toEqual([{ do: 'undo', id: 'X' }])
    await h.api.quickClose()
    await h.api.quickClose()
    expect(sheet).toEqual([true, false])
    await h.api.quickRefresh()
    expect(requests).toHaveLength(1)
  })

  it('dotknięcie powiadomienia przed startem okna dochodzi raz; ekrany spoza telefonu prowadzą na Mostek', async () => {
    const { h, notifications } = host()
    notifications.tap('cargo')
    const taps: string[] = []
    h.api.onNotificationClick((t) => taps.push(t))
    await Promise.resolve()
    expect(taps).toEqual(['briefing'])
    notifications.tap('radar')
    expect(taps).toEqual(['briefing', 'radar'])
    // The phone's screens (iB): Operacje (today, the evening, a sensor's operation), Plan miesiąca, Radar.
    for (const tag of ['evening', 'low', 'overrun', 'debriefing', 'anomaly:k1', 'return:t1']) expect(phoneTapTag(tag)).toBe(tag)
    // Sunday's summary (1.29.0, D167): Pulpit, with the balances to check in „Do zrobienia” – no Raporty on the phone.
    expect([phoneTapTag('balances'), phoneTapTag('reports')]).toEqual(['briefing', 'briefing'])
    // A delivery to dock (1.24.0, IP15): its docking window on Mostek – the phone docks from ICTTJ's folder on OneDrive.
    expect(phoneTapTag('dock:abc')).toBe('dock:abc')
    expect(phoneTapTag('dock')).toBe('dock')
    expect(phoneTapTag('import')).toBe('briefing')
    // A second listener gets no old tap.
    const later: string[] = []
    h.api.onNotificationClick((t) => later.push(t))
    await Promise.resolve()
    expect(later).toEqual([])
    await h.api.notify({ title: 'Odprawa poranna', body: 'x', tag: 'briefing', silent: true })
    expect(notifications.shown).toEqual([{ title: 'Odprawa poranna', body: 'x', tag: 'briefing', silent: true, key: undefined }])
  })

  it('tap czekający dla okna, które od razu przestało słuchać, dochodzi do następnego', async () => {
    const { h, notifications } = host()
    notifications.tap('briefing')
    const gone: string[] = []
    h.api.onNotificationClick((t) => gone.push(t))()
    const live: string[] = []
    h.api.onNotificationClick((t) => live.push(t))
    await Promise.resolve()
    await Promise.resolve()
    expect(gone).toEqual([])
    expect(live).toEqual(['briefing'])
  })

  it('powiadomienie pokazane w aplikacji – zapamiętane (plan dla iOS je pomija), także po ponownym starcie', async () => {
    const kv = memoryKv()
    const { h, notifications } = host(kv)
    await h.load()
    await h.api.notify({ title: 'Odprawa poranna', body: 'x', tag: 'briefing', silent: true, key: 'briefing:2026-10-21' })
    expect(notifications.shown.at(-1)?.key).toBe('briefing:2026-10-21')
    expect(h.wasShown('briefing:2026-10-21')).toBe(true)
    expect(h.wasShown('evening:2026-10-21')).toBe(false)
    await Promise.resolve()
    const again = new PhoneHost({ version: '1.13.0', kv, notifications: fakeNotifications(), openUrl: async () => undefined, now: () => now })
    await again.load()
    expect(again.wasShown('briefing:2026-10-21')).toBe(true)
    // Two days later forgotten.
    now += 3 * 86_400_000
    await again.api.notify({ title: 't', body: 'b', tag: 'evening', key: 'evening:2026-10-24' })
    expect(again.wasShown('briefing:2026-10-21')).toBe(false)
  })

  it('ustawienia telefonu: bez skrótu globalnego i plików z banku, zapamiętane; ukrycie kwot przy starcie', async () => {
    const kv = memoryKv()
    const { h } = host(kv)
    await h.load()
    const seen: boolean[] = []
    h.api.onMachinePrefs((p) => seen.push(p.hideAmounts))
    const saved = await h.api.setMachinePrefs({ quickShortcut: 'Control+Alt+Q', bankFiles: true, hideOnStart: true })
    expect(saved).toMatchObject({ quickShortcut: '', bankFiles: false, hideOnStart: true, hideAmounts: false })
    expect(seen).toEqual([false])
    const again = new PhoneHost({ version: '1.13.0', kv, notifications: fakeNotifications(), openUrl: async () => undefined })
    await again.load()
    expect(again.prefs).toMatchObject({ hideOnStart: true, hideAmounts: true })
    await h.setMachineName('  iPhone Szymona  ')
    expect(kv.data.get('fi.phone.machine')).toBe('iPhone Szymona')
  })

  it('tryb telefonu zawsze według systemu (D114, W1): wybór z ekranu komputera ani zapisany wpis go nie zmienia', async () => {
    const kv = memoryKv()
    kv.data.set('fi.phone.prefs', JSON.stringify({ theme: 'dark' }))
    const { h } = host(kv)
    await h.load()
    expect(h.prefs.theme).toBe('system')
    expect((await h.api.setMachinePrefs({ theme: 'light' })).theme).toBe('system')
  })

  it('w użyciu po dotknięciu, nie po 10 minutach ani w tle', async () => {
    const { h } = host()
    const told: boolean[] = []
    h.api.onInUse((v) => told.push(v))
    h.noteActivity()
    expect(await h.api.inUseNow()).toBe(true)
    now += 11 * 60_000
    expect(h.inUseNow()).toBe(false)
    // The minute's heartbeat tells it.
    await h.beat()
    h.noteActivity()
    h.setForeground(false)
    expect(told).toEqual([true, false, true, false])
  })

  it('folder z lustra: zmiany dochodzą po pokazaniu folderu; obecność telefonu zapisana', async () => {
    await seedFolder()
    const { h } = host()
    await h.setMachineName('iPhone')
    const changes: ChangeSet[] = []
    h.api.onChange((c) => changes.push(c))
    const res = await h.api.loadCurrent()
    expect(res?.ok).toBe(true)
    const snap = res && res.ok ? res.snapshot : null
    expect(snap?.fi?.settings.shipName).toBeTruthy()
    const t = { schemaVersion: SCHEMA_VERSION, id: newId(), createdAt: CREATED, updatedAt: CREATED, date: '2026-10-21', accountId: MBANK_ACCOUNT_ID, amount: -700, note: '' }
    const entry = await h.api.saveRecord('transactions', t as never)
    expect(entry.record.updatedBy).toBe('iPhone')
    // Not shown yet: kept for the window.
    expect(changes).toHaveLength(0)
    await h.api.folderShown(snap!.generation!)
    expect(changes.length).toBeGreaterThan(0)
    await h.beat(true)
    const presence = JSON.parse(dec.decode(await vfs.readFile(`${MIRROR}/.presence/iPhone.json`))) as { machine: string; appVersion: string }
    expect(presence).toMatchObject({ machine: 'iPhone', appVersion: '1.13.0' })
    await h.close()
  })

  it('fi.json znika z lustra (synchronizacja): okno wie od razu, zapis czeka; fi.json z powrotem – okno widzi powrót (AP-1, przegląd)', async () => {
    await seedFolder()
    const { h } = host()
    const changes: ChangeSet[] = []
    h.api.onChange((c) => changes.push(c))
    const res = await h.api.loadCurrent()
    await h.api.folderShown((res && res.ok ? res.snapshot : null)!.generation!)
    const fi = await vfs.readFile(`${MIRROR}/fi.json`)
    // Every change of the mirror comes in the data store's turn (`applyExternal`) and is read there – never behind it.
    await h.applyExternal(['fi.json'], () => vfs.rm(`${MIRROR}/fi.json`))
    expect(changes.at(-1)?.status).toMatchObject({ available: false, readOnly: true })
    const t = { schemaVersion: SCHEMA_VERSION, id: newId(), createdAt: CREATED, updatedAt: CREATED, date: '2026-10-21', accountId: MBANK_ACCOUNT_ID, amount: -700, note: '' }
    await expect(h.api.saveRecord('transactions', t as never)).rejects.toThrow(/niedostępny/)
    await h.applyExternal(['fi.json'], () => vfs.writeFile(`${MIRROR}/fi.json`, fi))
    expect(changes.at(-1)?.status).toMatchObject({ available: true, readOnly: false })
    await h.api.saveRecord('transactions', t as never)
    await h.close()
  })

  it('eksport listy (T311): plik do udostępniania iOS – CSV jako tekst, Excel jako ZIP; bez ścieżki „Zapisano …”', async () => {
    const shared: Array<{ name: string; data: Uint8Array; mime: string }> = []
    const h = new PhoneHost({
      version: '1.15.0',
      kv: memoryKv(),
      notifications: fakeNotifications(),
      openUrl: async () => undefined,
      shareFile: async (name, data, mime) => (shared.push({ name, data, mime }), true),
      now: () => now
    })
    expect(await h.api.saveTextFile('operacje.csv', 'Data;Kwota\n', { name: 'CSV', extensions: ['csv'] })).toBeNull()
    expect(await h.api.saveXlsx('operacje.xlsx', [{ name: 'Operacje', columns: [{ header: 'Kwota', kind: 'number', width: 10 }], rows: [[1.5]] }])).toBeNull()
    expect(shared.map((f) => [f.name, f.mime])).toEqual([
      ['operacje.csv', 'text/csv'],
      ['operacje.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
    ])
    expect(dec.decode(shared[0]!.data)).toBe('Data;Kwota\n')
    // A ZIP: the local header's signature „PK\x03\x04”.
    expect([...shared[1]!.data.subarray(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04])
    // Without the sharing (a phone's build without the plugin): said as a computer's.
    const { h: bare } = host()
    const e = await bare.api.saveTextFile('a.csv', 'x', { name: 'CSV', extensions: ['csv'] }).catch((x: unknown) => x)
    expect((e as Error).message).toContain(PC_ONLY)
  })
})
