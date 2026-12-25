/**
 * The phone's `window.fi` (T307): what the main process of the computers does, in the app's web view – the data store of
 * the computers over the mirror of OneDrive, the sync, this phone's presence, the quick entry in the same window and the
 * notifications. The screens of the computers' renderer run over it unchanged; what only a computer can do (import,
 * backups, ICTTJ's program, updates, files) says so. ICTTJ's folder (1.24.0, IP15 – T604): the snapshot of the phone's copy
 * of it on OneDrive (`ictj/phoneIctj.ts` – `setIctj`), as the computers' main process sends theirs.
 */
import type {
  AppInfo,
  ChangeSet,
  FiApi,
  FlushResult,
  MachineConfig,
  OpenFolderResult,
  QuickData,
  QuickAction,
  QuickResult,
  Snapshot,
  TrayPrefs
} from '@shared/api'
import { EMPTY_ICTJ, ictjNewerRead, type IctjSnapshot } from '@shared/ictj'
import { DEFAULT_MACHINE_PREFS, machinePrefsFrom, patchMachinePrefs, zoomByKey, type MachinePrefs, type ZoomKey } from '@shared/machine'
import { DEFAULT_UPDATE_PREFS, NO_UPDATE_TOKEN, type UpdateState } from '@shared/update'
import type { Collection } from '@shared/paths'
import { ConflictCopyError, DataStore, RemovedOutsideError, SettingsFileError } from '../../main/datastore/store'
import { plainError } from '@shared/plainError'
import { eveningTagDay } from '@shared/notify'
import { IN_USE_MS, readOtherMachines, writePresence } from '../../main/datastore/presence'
import { MIRROR } from '../sync/engine'
import { xlsxParts, type XlsxSheet } from '@shared/export/xlsx'
import { storedZip } from './zip'

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/** What only a computer does. */
export const PC_ONLY = 'To zrobisz na komputerze – na telefonie tej funkcji nie ma.'

/** This phone's small values (Capacitor Preferences; localStorage in the browser). */
export interface KeyValue {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
}

export interface PhoneNotice {
  title: string
  body: string
  /** Where its tap leads (the notifier's tag). */
  tag: string
  /** Shown once per key (a planned one and the same one due later are one). */
  key?: string
  silent?: boolean
}

export interface Notifications {
  /** At once. */
  show(n: PhoneNotice): Promise<void>
  onTap(cb: (tag: string) => void): void
}

export interface HostDeps {
  version: string
  kv: KeyValue
  notifications: Notifications
  openUrl: (url: string) => Promise<void>
  /** A file given to iOS's sharing (Pliki, AirDrop, poczta – T311); false = the sharing cancelled. */
  shareFile?: (name: string, data: Uint8Array, mime: string) => Promise<boolean>
  /** The time (tests). */
  now?: () => number
}

/** The Electron way an error crosses to the window (`lib/api.ts` `errorMessage` takes the prefix off). */
function remote(channel: string, e: unknown): Error {
  const inner = e instanceof Error ? `${e.name}: ${e.message}` : String(e)
  return new Error(`Error invoking remote method 'fi:${channel}': ${inner}`)
}

type Listener<A extends unknown[]> = (...args: A) => void

class Emitter<A extends unknown[]> {
  private readonly set = new Set<Listener<A>>()
  get size(): number {
    return this.set.size
  }
  on(cb: Listener<A>): () => void {
    this.set.add(cb)
    return () => this.set.delete(cb)
  }
  emit(...args: A): void {
    for (const cb of [...this.set]) {
      try {
        cb(...args)
      } catch (e) {
        console.error(e)
      }
    }
  }
}

/**
 * The notifications' screens the phone has (iB: Pulpit, Operacje – a sensor's operation –, Plan miesiąca, Nadchodzące;
 * 1.24.0: a delivery's docking window on Pulpit – IP15; 1.29.0: the evening's – the quick entry on its day); a tap on any
 * other – the balances to check, the week – leads to Pulpit, whose briefing lists it.
 */
const PHONE_TAGS: ReadonlySet<string> = new Set(['briefing', 'evening', 'low', 'overrun', 'debriefing', 'radar', 'dock'])
const PHONE_TAG_PREFIXES = ['anomaly:', 'return:', 'dock:']

export function phoneTapTag(tag: string): string {
  return PHONE_TAGS.has(tag) || eveningTagDay(tag) || PHONE_TAG_PREFIXES.some((p) => tag.startsWith(p)) ? tag : 'briefing'
}

/** What opens the quick entry (T2): the address – the notifier's `openTag('quick')` – and the evening reminder. */
const ENTRY_TAG = 'quick'
const opensEntry = (tag: string): boolean => tag === ENTRY_TAG || tag === 'evening' || eveningTagDay(tag) != null
/** One asked for before the window listens waits this long: after a sign-in or a choice of the folder it would come out of nowhere. */
const ENTRY_WAIT_MS = 60_000

/** The notifier's notices shown in the app (key → day): the plan for iOS leaves them out. */
const SHOWN_KEY = 'fi.phone.shown'
const SHOWN_KEEP_MS = 2 * 86_400_000

const MACHINE_KEY = 'fi.phone.machine'
const PREFS_KEY = 'fi.phone.prefs'
/** In use on the phone: the app in front and touched within 10 minutes (D86). */
const HEARTBEAT_MS = 60_000

/** What a window needs to know changed of an ICTTJ snapshot (the time of the reading counts only newer enough – as the computers', ICT-1). */
const ictjSignature = (s: IctjSnapshot) => JSON.stringify([s.dir, s.status, s.message, s.entries, s.forecasts, s.warnings, s.unread ?? null, s.complete ?? null])

/** The phone's ICTTJ folder as the window may change it (`ictjSetDir` – `ictj/phoneIctj.ts`). */
export interface IctjControl {
  setDir(dir: string | null): Promise<IctjSnapshot>
}

/** An open the folder's closing overtook (another folder, signed out). */
const CLOSED_TEXT = 'Folder danych został zamknięty w trakcie wczytywania.'

/** A failed open of the mirror waits for the next file from OneDrive (TEL-3): the window tries again then. */
const OPEN_AGAIN = 'Telefon wczyta folder sam, gdy poprawiony plik przyjdzie z OneDrive.'

/**
 * The mirror the phone cannot open (TEL-3), said as the computers' open says it (`openFolder` in main: a fi.json not
 * readable now, broken, of a newer version) – an answer the window shows, never a rejection that leaves it at „Wczytywanie
 * folderu…”. The repair from the history is a computer's (`repairSettings` – a computer only).
 */
export function openFailure(e: unknown): Extract<OpenFolderResult, { ok: false }> {
  if (e instanceof SettingsFileError) {
    if (e.kind === 'unreadable') return { ok: false, reason: 'not-data', problem: 'settings-unreadable', message: `Plik fi.json jest teraz niedostępny na telefonie. ${OPEN_AGAIN}` }
    if (e.kind === 'broken')
      return {
        ok: false,
        reason: 'not-data',
        problem: 'settings-broken',
        message: `Plik fi.json jest uszkodzony (${e.message.replace(/^Nie można wczytać fi\.json: /, '')}). Napraw go na komputerze – ostatnią dobrą wersję ustawień można tam wziąć z historii zmian. ${OPEN_AGAIN}`
      }
    return { ok: false, reason: 'error', message: e.message }
  }
  return { ok: false, reason: 'error', message: `Nie udało się wczytać folderu danych (${plainError(e instanceof Error ? e.message : String(e))}).` }
}

export class PhoneHost {
  store: DataStore | null = null
  machineName = 'iPhone'
  prefs: MachinePrefs = DEFAULT_MACHINE_PREFS
  /** The app in front (iOS: not paused). */
  foreground = true
  private activeAt = 0
  private toldInUse: boolean | null = null
  private generation = 0
  private shownGeneration = 0
  private unshown: ChangeSet[] = []
  private heartbeat: ReturnType<typeof setInterval> | null = null
  private revealTimer: ReturnType<typeof setTimeout> | null = null
  private flusher: (() => Promise<FlushResult>) | null = null
  private quickVisible = false
  /** A notification tapped (or the entry's address opened) before the window listened – the app started by it. */
  private pendingTap: { tag: string; at: number } | null = null
  private shown: Record<string, number> = {}
  /** Signed out (H-4, T681 – review R2 of G5): the window's notifier shows nothing more before the reload. */
  private silenced = false
  private readonly now: () => number
  /** The data store being opened (TEL-2): the sync's changes wait for it, a second open too. */
  private opening: Promise<DataStore | null> | null = null
  /** The last open failed (TEL-3): a change the sync brings (a fi.json fixed on a computer) asks the window to try again. */
  private openFailed = false
  /** Files came from OneDrive since that failure (TEL-3): `pulled` asks the window then. */
  private filesSinceFailure = false
  /** Closes so far: an open begun before one keeps nothing. */
  private closes = 0
  /** The sync's writes going straight into the mirror (no data store): an open waits for them. */
  private readonly bare = new Set<Promise<void>>()

  readonly changes = new Emitter<[ChangeSet]>()
  /** The folder may open now (TEL-3, the window's `onConfigReady`): a run brought files after a failed open (`pulled`). */
  readonly folderAgain = new Emitter<[]>()
  readonly prefsChanged = new Emitter<[MachinePrefs]>()
  readonly inUse = new Emitter<[boolean]>()
  readonly taps = new Emitter<[string]>()
  readonly quickRequest = new Emitter<[]>()
  readonly quickVisibility = new Emitter<[boolean]>()
  readonly quickDataOut = new Emitter<[QuickData | null]>()
  readonly quickUpdateOut = new Emitter<[QuickData | null]>()
  readonly quickAddIn = new Emitter<[unknown]>()
  readonly quickResultOut = new Emitter<[QuickResult]>()
  readonly quickActIn = new Emitter<[QuickAction]>()
  /** The shell: the quick entry's sheet shown or hidden. */
  readonly quickSheet = new Emitter<[boolean]>()
  /** The phone's ICTTJ snapshot changed (`onIctj`). */
  readonly ictjChanged = new Emitter<[IctjSnapshot]>()
  private ictjSnap: IctjSnapshot = EMPTY_ICTJ
  private ictjSig = ictjSignature(EMPTY_ICTJ)
  /** The snapshot the window has (the last one given – ICT-1). */
  private ictjShown: IctjSnapshot = EMPTY_ICTJ
  /** The phone's ICTTJ folder (set at the start – `phone.ts`); none – no folder can be chosen from a window. */
  ictjControl: IctjControl | null = null

  constructor(private readonly d: HostDeps) {
    this.now = d.now ?? Date.now
    d.notifications.onTap((tag) => this.tapped(phoneTapTag(tag)))
    this.api = this.buildApi()
  }

  /** This phone's name and preferences, kept between runs. */
  async load(): Promise<void> {
    this.machineName = (await this.d.kv.get(MACHINE_KEY)) || 'iPhone'
    const raw = await this.d.kv.get(PREFS_KEY)
    let parsed: unknown = null
    try {
      parsed = raw ? JSON.parse(raw) : null
    } catch {
      parsed = null
    }
    // The phone has no global shortcut and no file watching (the prefs keep their place for the computers' code); its
    // mode is always the system's (D114).
    this.prefs = { ...machinePrefsFrom(parsed), quickShortcut: '', bankFiles: false, theme: 'system' }
    if (this.prefs.hideOnStart) this.prefs = { ...this.prefs, hideAmounts: true }
    try {
      const kept = JSON.parse((await this.d.kv.get(SHOWN_KEY)) ?? '{}') as Record<string, unknown>
      this.shown = Object.fromEntries(Object.entries(kept).filter((e): e is [string, number] => typeof e[1] === 'number'))
    } catch {
      this.shown = {}
    }
  }

  /** Signed out (H-4, T681 – review R2 of G5): no notification of the window is shown from now (the names and amounts of the account gone). */
  silence(): void {
    this.silenced = true
  }

  /** The notifier showed it in the app (the morning briefing at an early opening): not planned for later. */
  wasShown(key: string): boolean {
    return key in this.shown
  }

  private noteShown(key: string): void {
    const now = this.now()
    this.shown = Object.fromEntries(Object.entries({ ...this.shown, [key]: now }).filter(([, at]) => at >= now - SHOWN_KEEP_MS))
    void this.d.kv.set(SHOWN_KEY, JSON.stringify(this.shown)).catch(() => undefined)
  }

  async setMachineName(name: string): Promise<void> {
    this.machineName = name.trim().slice(0, 40) || 'iPhone'
    await this.d.kv.set(MACHINE_KEY, this.machineName)
  }

  // ------------------------------------------------------------------ the folder

  /** The mirror holds a data folder (fi.json came with the first copy). */
  async hasFolder(): Promise<boolean> {
    return (await DataStore.inspect(MIRROR)) === 'data'
  }

  /** The data store opened over the mirror (once; again after `close`). */
  async open(): Promise<Snapshot> {
    const closes = this.closes
    // An open on its way (TEL-2): one data store – this one waits for it, and for the next one after a failed one; the sync's
    // files going straight into the mirror (no store yet) are in before it lists the folder.
    for (;;) {
      while (!this.store && this.opening) await this.opening
      if (this.store || !this.bare.size) break
      await Promise.allSettled([...this.bare])
    }
    // Closed meanwhile (another folder, signed out): nothing opened over the folder gone.
    if (this.closes !== closes) throw new Error(CLOSED_TEXT)
    if (!this.store) {
      const store = new DataStore(MIRROR, { machineName: this.machineName, log: (level, message, detail) => console[level === 'info' ? 'log' : level](message, detail ?? '') })
      let opened!: (s: DataStore | null) => void
      const mine = new Promise<DataStore | null>((resolve) => (opened = resolve))
      this.opening = mine
      try {
        const snap = await store.open()
        store.otherMachines = await readOtherMachines(MIRROR, this.machineName).catch(() => [])
        // Closed while it read (`close` waits for it): no data store, no heartbeat of the folder gone.
        if (this.closes !== closes) throw new Error(CLOSED_TEXT)
        this.store = store
        this.openFailed = false
        this.generation++
        this.unshown = []
        snap.status = store.status()
        snap.generation = this.generation
        this.startHeartbeat()
        return snap
      } catch (e) {
        if (this.closes === closes) {
          this.openFailed = true
          this.filesSinceFailure = false
        }
        throw e
      } finally {
        if (this.opening === mine) this.opening = null
        opened(this.store === store ? store : null)
      }
    }
    const snap = await this.store.snapshot()
    this.generation++
    this.unshown = []
    snap.generation = this.generation
    snap.status = this.store.status()
    return snap
  }

  /** Signed out, another folder: nothing of this one any more – an open on its way ends first and keeps nothing. */
  async close(): Promise<void> {
    this.closes++
    // A failed open of this folder asks nothing of the next one (its first copy opens it only once copied – T576).
    this.openFailed = false
    this.filesSinceFailure = false
    const s = this.store
    this.store = null
    this.stopHeartbeat()
    while (this.opening) await this.opening
    if (s) await s.idle()
  }

  /**
   * A run of the sync went through (`startSync` – never the first copy, T576): files came since a failed open (TEL-3) – the
   * window opens the folder again (`onConfigReady`).
   */
  pulled(): void {
    if (!this.openFailed || !this.filesSinceFailure) return
    this.filesSinceFailure = false
    this.folderAgain.emit()
  }

  /** The sync's changes in the data store's turn (`SyncEngine` `apply`). */
  applyExternal = async (rels: string[], write: () => Promise<void>): Promise<void> => {
    // The store being opened (TEL-2): its listing and reads may be past these files – the change waits for it and goes
    // through its queue (T306), never into the mirror behind its back.
    while (!this.store && this.opening) await this.opening
    const s = this.store
    if (!s) {
      // No data store: into the mirror – an open waits for it (`bare`).
      const done = write()
      this.bare.add(done)
      try {
        await done
      } finally {
        this.bare.delete(done)
      }
      // The folder could not be opened (TEL-3): what came now may be the fix – the window tries again after the run (`pulled`).
      if (this.openFailed) this.filesSinceFailure = true
      return
    }
    this.send(await s.applyExternal(rels, write))
  }

  private send(change: ChangeSet | null): void {
    if (!change) return
    if (this.shownGeneration !== this.generation) {
      this.unshown.push(change)
      return
    }
    this.changes.emit(change)
  }

  private requireStore(): DataStore {
    if (!this.store) throw new Error('Folder danych nie jest jeszcze gotowy – trwa pierwsza synchronizacja z OneDrive.')
    return this.store
  }

  /** The window's unsaved changes saved, then everything written to IndexedDB (the app going to the background). */
  async flush(): Promise<FlushResult | null> {
    const f = this.flusher
    const res = f ? await f().catch(() => null) : null
    await this.store?.idle()
    return res
  }

  // ------------------------------------------------------------------ presence and use

  private startHeartbeat(): void {
    this.stopHeartbeat()
    void this.beat(true)
    this.heartbeat = setInterval(() => void this.beat(), HEARTBEAT_MS)
  }

  private stopHeartbeat(): void {
    if (this.heartbeat) clearInterval(this.heartbeat)
    this.heartbeat = null
  }

  inUseNow(): boolean {
    return this.foreground && this.activeAt > 0 && this.now() - this.activeAt < IN_USE_MS
  }

  private tellInUse(): void {
    const v = this.inUseNow()
    if (v === this.toldInUse) return
    this.toldInUse = v
    this.inUse.emit(v)
  }

  noteActivity(): void {
    const was = this.inUseNow()
    this.activeAt = this.now()
    if (!was) {
      this.tellInUse()
      void this.beat(true)
    }
  }

  /** The app back in front / to the background (iOS). */
  setForeground(on: boolean): void {
    this.foreground = on
    if (on) this.noteActivity()
    else {
      this.tellInUse()
      // The computers see the phone not in use at once (its presence written now, sent with the last sync).
      void this.beat(true)
    }
  }

  /** This phone's presence in `.presence/` (in use: every minute) and the other computers' read again. */
  async beat(force = false): Promise<void> {
    this.tellInUse()
    const s = this.store
    if (!s || s.status().readOnly) return
    try {
      if (force || this.inUseNow()) {
        await writePresence(MIRROR, this.machineName, this.d.version, this.inUseNow() ? new Date(this.activeAt).toISOString() : null)
      }
      const others = await readOtherMachines(MIRROR, this.machineName, this.now())
      if (s !== this.store) return
      if (JSON.stringify(others) !== JSON.stringify(s.otherMachines)) {
        s.otherMachines = others
        this.send(await s.refresh([]))
      }
    } catch (e) {
      console.warn('heartbeat', e)
    }
  }

  // ------------------------------------------------------------------ ICTTJ (IP15)

  /** The phone's ICTTJ snapshot now (`ictjState`). */
  get ictjSnapshot(): IctjSnapshot {
    return this.ictjSnap
  }

  /** The phone's copy of the ICTTJ folder read (or chosen anew): the windows hear of it when it changed (as the computers'). */
  setIctj(snap: IctjSnapshot): void {
    this.ictjSnap = snap
    const sig = ictjSignature(snap)
    // The same content goes again once its read is newer enough (ICT-1 – as the computers' source, `ictjNewerRead`): the
    // window tells a docking synced since the folder last changed from one of a deleted entry by the time of the read.
    if (sig === this.ictjSig && !ictjNewerRead(this.ictjShown, snap)) return
    this.ictjSig = sig
    this.ictjShown = snap
    this.ictjChanged.emit(snap)
  }

  // ------------------------------------------------------------------ this phone's preferences

  private async savePrefs(next: MachinePrefs): Promise<MachinePrefs> {
    this.prefs = next
    this.prefsChanged.emit(next)
    await this.d.kv.set(PREFS_KEY, JSON.stringify(next))
    return next
  }

  private reveal(minutes: number | null): Promise<MachinePrefs> {
    if (this.revealTimer) clearTimeout(this.revealTimer)
    this.revealTimer = null
    if (minutes != null)
      this.revealTimer = setTimeout(() => {
        this.revealTimer = null
        void this.savePrefs({ ...this.prefs, hideAmounts: true })
      }, minutes * 60_000)
    return this.savePrefs({ ...this.prefs, hideAmounts: false })
  }

  /** To the window – or kept for it while it does not listen yet. */
  private tapped(tag: string): void {
    if (this.taps.size) this.taps.emit(tag)
    else this.pendingTap = { tag, at: this.now() }
  }

  /** The app opened by the quick entry's address (`openUrl.ts`): the entry over whatever is on screen – nothing else, nothing saved. */
  openEntry(): void {
    this.tapped(ENTRY_TAG)
  }

  // ------------------------------------------------------------------ the quick entry (one window: a sheet)

  openQuick(): void {
    this.quickVisible = true
    this.quickSheet.emit(true)
    this.quickVisibility.emit(true)
    this.quickRequest.emit()
  }

  closeQuick(): void {
    if (!this.quickVisible) return
    this.quickVisible = false
    this.quickSheet.emit(false)
    this.quickVisibility.emit(false)
  }

  // ------------------------------------------------------------------ window.fi

  private config(): MachineConfig {
    return {
      dataDir: MIRROR,
      recentDirs: [],
      backupDirOverride: null,
      window: null,
      updates: { prefs: DEFAULT_UPDATE_PREFS, pending: null, lastRunVersion: this.d.version, token: null, tokenEncrypted: false, quietTried: null, quietReturn: false },
      tray: this.tray(),
      prefs: this.prefs,
      ictj: { dir: null, exe: null },
      importDir: null
    }
  }

  private tray(): TrayPrefs & { loginSupported: boolean } {
    return { closeToTray: false, launchAtLogin: false, notified: true, autostartAsked: true, loginSupported: false }
  }

  private updates(): UpdateState {
    return {
      phase: 'idle',
      currentVersion: this.d.version,
      mode: 'manual',
      modeNote: 'Na telefonie nowe wersje instaluje AltStore (źródło Financial Intel).',
      release: null,
      progress: null,
      error: null,
      lastCheckAt: null,
      justUpdated: null,
      prefs: DEFAULT_UPDATE_PREFS,
      token: NO_UPDATE_TOKEN
    }
  }

  readonly api: FiApi

  private share(name: string, data: Uint8Array, mime: string): Promise<boolean> {
    if (!this.d.shareFile) throw new Error(PC_ONLY)
    return this.d.shareFile(name, data, mime)
  }

  private buildApi(): FiApi {
    const call =
      <A extends unknown[], R>(channel: string, fn: (...args: A) => Promise<R> | R) =>
      async (...args: A): Promise<R> => {
        try {
          return await fn(...args)
        } catch (e) {
          throw remote(channel, e)
        }
      }
    const pcOnly = (channel: string) => call(channel, () => Promise.reject(new Error(PC_ONLY)))
    const store = () => this.requireStore()
    const self = this
    const api: FiApi = {
      appInfo: call(
        'appInfo',
        (): AppInfo => ({ version: this.d.version, machineName: this.machineName, platform: 'ios', userDataDir: '', freeze: { afterOpenMs: 3 * 60_000, quietMs: 60_000 } })
      ),
      getConfig: call('getConfig', () => this.config()),
      loadCurrent: call('loadCurrent', async (): Promise<OpenFolderResult | null> => {
        if (!this.store && !(await this.hasFolder())) return null
        try {
          return { ok: true, snapshot: await this.open() }
        } catch (e) {
          console.warn('open failed', e)
          return openFailure(e)
        }
      }),
      repairSettings: pcOnly('repairSettings'),
      defaultDataDir: call('defaultDataDir', () => ({ dir: MIRROR, oneDrive: true, exists: false })),
      pickDataDir: pcOnly('pickDataDir'),
      openDataDir: pcOnly('openDataDir'),
      cancelOpen: call('cancelOpen', () => undefined),
      onOpenProgress: () => () => undefined,
      rendererStep: (name, ms) => {
        if (ms != null && ms >= 500) console.log(`krok okna: ${name} ${ms} ms`)
      },
      saveRecord: call('saveRecord', async (collection: Collection, record: never) => {
        const s = store()
        try {
          const { entry, change } = await s.saveRecord(collection, record)
          this.send(change)
          return entry
        } catch (e) {
          if (e instanceof RemovedOutsideError || e instanceof ConflictCopyError) this.send(e.change)
          throw e
        }
      }) as FiApi['saveRecord'],
      saveRecords: call('saveRecords', async (collection: Collection, records: never[]) => {
        const s = store()
        const { results, changes } = await s.saveRecords(collection, records)
        for (const c of changes) this.send(c)
        return results
      }) as FiApi['saveRecords'],
      deleteRecords: call('deleteRecords', async (collection: Collection, ids: readonly string[], reason?: 'delete' | 'undo' | 'drop' | 'import') => {
        const s = store()
        const { results, change } = await s.deleteRecords(collection, ids, reason === 'undo' ? 'undo' : reason === 'import' && collection === 'transactions' ? 'import' : reason === 'drop' && collection === 'imports' ? 'drop' : 'delete')
        this.send(change)
        return results
      }),
      deleteRecord: call('deleteRecord', async (collection: Collection, id: string) => {
        this.send(await store().deleteRecord(collection, id))
      }),
      historyList: call('historyList', (kind, id) => store().historyList(kind, id)),
      historyRead: call('historyRead', (kind, id, file) => store().historyRead(kind, id, file)),
      historyDeleted: call('historyDeleted', (collection) => store().historyDeleted(collection)),
      historyRecentDeleted: call('historyRecentDeleted', (limit) => store().historyRecentDeleted(limit)),
      historyKeep: call('historyKeep', async (kind, record, reason) => {
        await store().historyKeep(kind, record, reason)
      }),
      historyRestore: call('historyRestore', async (kind, id, file) => {
        const { change, fi } = await store().historyRestore(kind, id, file)
        this.send(change)
        return fi
      }),
      saveSettings: call('saveSettings', async (fi: never) => {
        const { fi: saved, change } = await store().writeSettings(fi)
        this.send(change)
        return saved
      }),
      folderShown: call('folderShown', (generation: number) => {
        if (generation !== this.generation || generation === this.shownGeneration) return
        this.shownGeneration = generation
        const waiting = this.unshown
        this.unshown = []
        for (const c of waiting) this.changes.emit(c)
      }),
      resolveConflict: pcOnly('resolveConflict'),
      mergeConflict: pcOnly('mergeConflict'),
      resolveConflicts: pcOnly('resolveConflicts'),
      discardConflictCopy: pcOnly('discardConflictCopy'),
      discardSameCopies: pcOnly('discardSameCopies'),
      trashProblemFile: pcOnly('trashProblemFile'),
      showInFolder: call('showInFolder', () => undefined),
      // The phone keeps one folder, the mirror of OneDrive's: no other folders to look at.
      ghostFolders: call('ghostFolders', () => []),
      showGhostFolder: call('showGhostFolder', () => undefined),
      openExternal: call('openExternal', (url: string) => this.d.openUrl(url)),
      openLogs: call('openLogs', () => undefined),
      quitApp: pcOnly('quitApp'),
      trayPrefs: call('trayPrefs', () => this.tray()),
      setTrayPrefs: call('setTrayPrefs', () => this.tray()),
      // The phone keeps no status to answer with (D148 – only the computer's folder switch asks): „unknown”.
      rescan: call('rescan', () => null),
      unlockReadOnlyFiles: call('unlockReadOnlyFiles', () => 0),
      exportZip: pcOnly('exportZip'),
      // A list's export (T311): the file given to iOS's sharing. Nothing saved where the user chose a place (the computer's
      // „Zapisano …: <path>”), so no path – the share sheet is the answer.
      saveTextFile: call('saveTextFile', async (name: string, content: string, filter: { extensions: string[] }) => {
        const mime = filter.extensions.includes('csv') ? 'text/csv' : 'text/plain'
        await this.share(name, new TextEncoder().encode(content), mime)
        return null
      }),
      saveXlsx: call('saveXlsx', async (name: string, sheets: XlsxSheet[]) => {
        const enc = new TextEncoder()
        await this.share(name, storedZip(xlsxParts(sheets).map((p) => ({ path: p.path, data: enc.encode(p.content) }))), XLSX_MIME)
        return null
      }),
      savePdf: pcOnly('savePdf'),
      openSaved: pcOnly('openSaved'),
      listBackups: pcOnly('listBackups'),
      backupNow: pcOnly('backupNow'),
      importBackup: pcOnly('importBackup'),
      backupPreview: pcOnly('backupPreview'),
      backupRecover: pcOnly('backupRecover'),
      backupToFolder: pcOnly('backupToFolder'),
      putVersions: pcOnly('putVersions'),
      pickImportFile: pcOnly('pickImportFile'),
      bankFiles: call('bankFiles', () => []),
      onBankFiles: () => () => undefined,
      readBankFile: call('readBankFile', () => null),
      trashBankFile: call('trashBankFile', () => false),
      setBackupDir: pcOnly('setBackupDir'),
      showPath: call('showPath', () => undefined),
      updateState: call('updateState', () => this.updates()),
      checkForUpdates: call('checkForUpdates', () => this.updates()),
      downloadUpdate: call('downloadUpdate', () => this.updates()),
      installUpdateNow: pcOnly('installUpdateNow'),
      setUpdatePrefs: call('setUpdatePrefs', () => this.updates()),
      setUpdateToken: call('setUpdateToken', () => this.updates()),
      dismissUpdateNotice: call('dismissUpdateNotice', () => this.updates()),
      onUpdateState: () => () => undefined,
      onChange: (cb) => this.changes.on(cb),
      onFlushRequest: (cb) => {
        this.flusher = cb
        return () => {
          if (this.flusher === cb) this.flusher = null
        }
      },
      detachOpen: call('detachOpen', () => undefined),
      detachSend: call('detachSend', () => undefined),
      detachClose: call('detachClose', () => undefined),
      detachFocus: call('detachFocus', () => undefined),
      onDetachClosed: () => () => undefined,
      onDetachEvent: () => () => undefined,
      detachReady: call('detachReady', () => null),
      onDetachProps: () => () => undefined,
      detachEmit: call('detachEmit', () => undefined),
      detachFullscreen: call('detachFullscreen', () => false),
      setMachinePrefs: call('setMachinePrefs', (patch: Partial<MachinePrefs>) => {
        // The phone has no global shortcut, no file watching and no mode of its own, whatever a screen of the computers sets.
        const next = { ...patchMachinePrefs(this.prefs, patch), quickShortcut: '', bankFiles: false, theme: 'system' as const }
        return this.savePrefs(next)
      }),
      zoomBy: call('zoomBy', (key: ZoomKey) => this.savePrefs({ ...this.prefs, zoom: zoomByKey(this.prefs.zoom, key) })),
      onMachinePrefs: (cb) => this.prefsChanged.on(cb),
      revealAmounts: call('revealAmounts', (minutes: number | null) => this.reveal(minutes)),
      reportActivity: call('reportActivity', () => this.noteActivity()),
      inUseNow: call('inUseNow', () => this.inUseNow()),
      onInUse: (cb) => this.inUse.on(cb),
      // The window opens its folder again when it could not (TEL-3): files came from OneDrive since.
      onConfigReady: (cb) => this.folderAgain.on(cb),
      quickShortcutState: call('quickShortcutState', () => ({ accelerator: '', registered: false, replaced: null })),
      quickOpen: call('quickOpen', () => this.openQuick()),
      onQuickRequest: (cb) => this.quickRequest.on(cb),
      quickData: call('quickData', (data: QuickData | null) => this.quickDataOut.emit(data)),
      onQuickVisible: (cb) => this.quickVisibility.on(cb),
      quickUpdate: call('quickUpdate', (data: QuickData | null) => {
        if (self.quickVisible) this.quickUpdateOut.emit(data)
      }),
      onQuickAdd: (cb) => this.quickAddIn.on(cb),
      quickResult: call('quickResult', (r: QuickResult) => this.quickResultOut.emit(r)),
      onQuickAct: (cb) => this.quickActIn.on(cb),
      onQuickData: (cb) => this.quickDataOut.on(cb),
      onQuickUpdate: (cb) => this.quickUpdateOut.on(cb),
      quickAdd: call('quickAdd', (draft: unknown) => this.quickAddIn.emit(draft)),
      quickRefresh: call('quickRefresh', () => {
        if (self.quickVisible) this.quickRequest.emit()
      }),
      onQuickResult: (cb) => this.quickResultOut.on(cb),
      quickAct: call('quickAct', (action: QuickAction) => this.quickActIn.emit(action)),
      // The phone's sheet is as high as its screen.
      quickFit: call('quickFit', () => undefined),
      quickClose: call('quickClose', () => this.closeQuick()),
      setTrayStatus: call('setTrayStatus', () => undefined),
      notify: call('notify', async (n: { title: string; body: string; tag: string; silent?: boolean; key?: string }) => {
        if (this.silenced) return
        if (n.key) this.noteShown(n.key)
        return this.d.notifications.show({ title: n.title, body: n.body, tag: n.tag, silent: n.silent, key: n.key })
      }),
      onNotificationClick: (cb) => {
        let listening = true
        const off = this.taps.on(cb)
        const kept = this.pendingTap
        this.pendingTap = null
        if (kept && !(opensEntry(kept.tag) && this.now() - kept.at > ENTRY_WAIT_MS))
          queueMicrotask(() => {
            if (listening) cb(kept.tag)
            else if (this.taps.size) this.taps.emit(kept.tag)
            else this.pendingTap = kept
          })
        return () => {
          listening = false
          off()
        }
      },
      ictjState: call('ictjState', () => this.ictjSnap),
      ictjSuggest: call('ictjSuggest', () => null),
      ictjPickDir: call('ictjPickDir', () => null),
      // A folder typed (its OneDrive path) or none: the phone's choice (Telefon → Folder ICT Trade Journal).
      ictjSetDir: call('ictjSetDir', (dir: string | null) => (this.ictjControl ? this.ictjControl.setDir(dir) : EMPTY_ICTJ)),
      ictjOpen: call('ictjOpen', () => ({ ok: false, message: 'ICT Trade Journal działa na komputerze.' })),
      ictjProgram: call('ictjProgram', () => ({ exe: null, source: null })),
      ictjPickExe: call('ictjPickExe', () => ({ exe: null, source: null })),
      onIctj: (cb) => this.ictjChanged.on(cb)
    }
    return api
  }
}
