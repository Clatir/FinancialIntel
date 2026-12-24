// adapted from ICTTJ src/main/config.ts @ 84a8339
import { promises as fs } from 'node:fs'
import { join, resolve } from 'node:path'
import type { MachineConfig, TrayPrefs } from '@shared/api'
import { DEFAULT_UPDATE_PREFS, type PendingUpdate } from '@shared/update'
import { DEFAULT_MACHINE_PREFS, altGrConflict, machinePrefsFrom } from '@shared/machine'
import { stripBom } from '@shared/json'
import { withRetry, writeFileAtomic } from './datastore/atomic'

/** Per-machine settings (never synced): stored in %APPDATA%/Financial Intel/config.json. */
const DEFAULTS: MachineConfig = {
  dataDir: null,
  recentDirs: [],
  backupDirOverride: null,
  window: null,
  updates: { prefs: { ...DEFAULT_UPDATE_PREFS }, pending: null, lastRunVersion: null, token: null, tokenEncrypted: false, quietTried: null, quietReturn: false },
  // Closing hides to the tray (decision D64: notifications work in the background); start with Windows off until the
  // start wizard (E3) asks.
  tray: { closeToTray: true, launchAtLogin: false, notified: false },
  prefs: DEFAULT_MACHINE_PREFS,
  ictj: { dir: null, exe: null },
  importDir: null,
  exportDir: null
}

// adapted from ICTTJ src/main/config.ts @ 08f5ae5 (CONFIG_TEMP, parseConfig; BOM – f014105, 09aa5a3)
/** Temp files of `writeFileAtomic` (`tempPathFor`) left by an exit in the middle of a write of config.json. */
const CONFIG_TEMP = /^\.config\.json\.tmp-[0-9a-f]+$/

/**
 * The stored object, or null for text that is not a JSON object (cut off, edited by hand). A byte order mark (the file
 * saved in Notepad as „UTF-8 with BOM”) is no reason to call the file broken (`stripBom`).
 */
function parseConfig(text: string): Partial<MachineConfig> | null {
  try {
    const raw = JSON.parse(stripBom(text)) as unknown
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Partial<MachineConfig>) : null
  } catch {
    return null
  }
}

/** What the renderer may see: everything but the GitHub token (encrypted, or plain text without safeStorage). */
export function publicConfig(c: MachineConfig): MachineConfig {
  return { ...c, updates: { ...c.updates, token: null } }
}

function loadTray(raw: unknown): MachineConfig['tray'] {
  const t = (raw && typeof raw === 'object' ? raw : {}) as Partial<MachineConfig['tray']>
  return {
    closeToTray: typeof t.closeToTray === 'boolean' ? t.closeToTray : DEFAULTS.tray.closeToTray,
    launchAtLogin: typeof t.launchAtLogin === 'boolean' ? t.launchAtLogin : false,
    notified: typeof t.notified === 'boolean' ? t.notified : false,
    autostartAsked: t.autostartAsked === true
  }
}

/** The folders of backups used before (AP-28, T434): a few, newest first, each with its data folder. */
export const BACKUP_DIRS_KEPT = 8
export type BackupDirBefore = { dataDir: string; dir: string }
function loadBackupDirsBefore(raw: unknown): BackupDirBefore[] {
  if (!Array.isArray(raw)) return []
  const ok = (v: unknown) => typeof v === 'string' && v.length > 0 && v.length < 1000
  return raw.filter((x) => x && typeof x === 'object' && ok((x as { dataDir?: unknown }).dataDir) && ok((x as { dir?: unknown }).dir)).slice(0, BACKUP_DIRS_KEPT) as BackupDirBefore[]
}

/**
 * The folders of backups used before after the data folder `dataDir` moved its backups from `before` to `after` (AP-28,
 * DA.14): `before` first (its backups stay on the list), `after` never among them (it is the current one again).
 */
export function backupDirsAfter(list: readonly BackupDirBefore[], dataDir: string, before: string, after: string, same: (a: string, b: string) => boolean): BackupDirBefore[] {
  const kept = list.filter((e) => !(same(e.dataDir, dataDir) && (same(e.dir, before) || same(e.dir, after))))
  return (same(before, after) ? kept : [{ dataDir, dir: before }, ...kept]).slice(0, BACKUP_DIRS_KEPT)
}

/** The folders of backups `dataDir` used before, except the current one (AP-28). */
export function earlierBackupDirsOf(list: readonly BackupDirBefore[], dataDir: string, current: string, same: (a: string, b: string) => boolean): string[] {
  const out: string[] = []
  for (const e of list) if (same(e.dataDir, dataDir) && !same(e.dir, current) && !out.some((d) => same(d, e.dir))) out.push(e.dir)
  return out
}

function loadIctj(raw: unknown): MachineConfig['ictj'] {
  const t = (raw && typeof raw === 'object' ? raw : {}) as Partial<MachineConfig['ictj']>
  const path = (v: unknown) => (typeof v === 'string' && v.length > 0 && v.length < 1000 ? v : null)
  return { dir: path(t.dir), exe: path(t.exe) }
}

function loadUpdates(raw: unknown): MachineConfig['updates'] {
  const u = (raw && typeof raw === 'object' ? raw : {}) as Partial<MachineConfig['updates']>
  const prefs = (u.prefs && typeof u.prefs === 'object' ? u.prefs : {}) as Partial<MachineConfig['updates']['prefs']>
  const p = u.pending as Partial<PendingUpdate> | null | undefined
  const pendingOk = !!p && typeof p.version === 'string' && typeof p.file === 'string' && typeof p.sha256 === 'string' && (p.mode === 'portable' || p.mode === 'installer')
  return {
    prefs: {
      autoCheck: typeof prefs.autoCheck === 'boolean' ? prefs.autoCheck : DEFAULT_UPDATE_PREFS.autoCheck,
      autoDownload: typeof prefs.autoDownload === 'boolean' ? prefs.autoDownload : DEFAULT_UPDATE_PREFS.autoDownload
    },
    pending: pendingOk ? ({ notes: '', ...p } as PendingUpdate) : null,
    lastRunVersion: typeof u.lastRunVersion === 'string' ? u.lastRunVersion : null,
    token: typeof u.token === 'string' && u.token ? u.token : null,
    tokenEncrypted: u.tokenEncrypted === true,
    quietTried: typeof u.quietTried === 'string' ? u.quietTried : null,
    quietReturn: u.quietReturn === true
  }
}

/** The last backup seen of each folder of backups (D149): a few, the latest written first. */
export type LastBackup = { dir: string; mtimeMs: number }
function loadLastBackups(raw: unknown): LastBackup[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const ok = (b: Partial<LastBackup> | null) => !!b && typeof b.dir === 'string' && b.dir.length > 0 && b.dir.length < 1000 && typeof b.mtimeMs === 'number' && Number.isFinite(b.mtimeMs)
  return (raw as Array<Partial<LastBackup> | null>).filter(ok).slice(0, BACKUP_DIRS_KEPT) as LastBackup[]
}

/**
 * `list` with a backup of `mtimeMs` seen in `dir`; null = nothing to write: one as new or newer is there already (several
 * lists are read at once – an older one finishing later never takes the newer time back).
 */
export function lastBackupsAfter(list: readonly LastBackup[], dir: string, mtimeMs: number, same: (a: string, b: string) => boolean): LastBackup[] | null {
  const seen = list.find((b) => same(b.dir, dir))
  if (seen && seen.mtimeMs >= mtimeMs) return null
  return [{ dir, mtimeMs }, ...list.filter((b) => !same(b.dir, dir))].slice(0, BACKUP_DIRS_KEPT)
}

/**
 * The settings that count only once written (AP-28, T434): chosen in a dialog or a field and confirmed – the folder of
 * backups, ICT Trade Journal's folder and program, the GitHub token, the update checks. A refused write of config.json
 * takes them back in memory and says so (`ConfigNotSavedError`): the screen, the memory and the next start agree, the
 * user tries again. The note of an install at the start with Windows too (T1027): not noted, not tried. Every other
 * setting works at once and is written later (US.33 – the tray and the start with Windows, the preferences, the window,
 * the folder of data and of mBank's files, a downloaded update).
 */
const ONLY_ONCE_SAVED: ReadonlyArray<readonly string[]> = [['backupDirOverride'], ['backupDirsBefore'], ['ictj'], ['updates', 'token'], ['updates', 'tokenEncrypted'], ['updates', 'prefs'], ['updates', 'quietTried'], ['updates', 'quietReturn']]

/** A change of `ONLY_ONCE_SAVED` refused by config.json and taken back: the window says it was not saved. */
export class ConfigNotSavedError extends Error {
  constructor(cause: unknown) {
    super(`Nie udało się zapisać ustawień tego komputera – config.json jest zajęty (np. przez antywirus albo program kopii), więc zmiana nie została zapamiętana. Spróbuj ponownie za chwilę. (${cause instanceof Error ? cause.message : String(cause)})`, { cause })
    this.name = 'ConfigNotSavedError'
  }
}

export class ConfigStore {
  private config: MachineConfig = { ...DEFAULTS }
  /** The settings as config.json has them (read or last written): what a change refused for good goes back to. */
  private saved: MachineConfig = { ...DEFAULTS }
  /** The quick entry's shortcut config.json had, replaced by the default: it took a Polish letter (B29); null = none. */
  replacedShortcut: string | null = null
  /**
   * config.json there but not readable now (B114: held by an antivirus or a backup tool at the start with Windows): the
   * defaults are used in memory, nothing is written over the file and the autostart is left alone – until it is read.
   */
  loadFailed: string | null = null
  /** A broken config.json moved aside at the load (its new name); the defaults are used – or `restoredFrom`. */
  setAside: string | null = null
  /**
   * config.json missing or broken at the load: the settings of the newest whole temp file a write cut off by an exit left
   * (its name) – written as config.json; null = none taken.
   */
  restoredFrom: string | null = null
  /**
   * The changes made while config.json could not be read (B114), field by field: put onto the file's settings once it is
   * read – a choice made meanwhile (an update downloaded, the tray, a folder) is kept, never the defaults beside it.
   * Kept till a write of them lands (AP-28): a write refused after the read loses none of them.
   */
  private held: Held[] = []
  /** Writes are queued and always write the latest state, so an older snapshot never lands last. */
  private writing: Promise<void> = Promise.resolve()
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  /**
   * `writeDelayMs` – a slow disk in test runs (`FI_CONFIG_WRITE_DELAY_MS`): each write waits this long first;
   * `writeRetryMs` – a failed write is tried again this often (US.33).
   */
  constructor(
    private readonly userDataDir: string,
    private readonly writeDelayMs = 0,
    private readonly writeRetryMs = 5000
  ) {}

  get file(): string {
    return join(this.userDataDir, 'config.json')
  }

  /**
   * Reads config.json – only in the primary instance (called after `requestSingleInstanceLock`): the temp files of
   * config.json left there are orphans and go once it is read (a write cut off by an exit), right only while no other
   * instance on this userData can be writing.
   */
  async load(): Promise<MachineConfig> {
    const base = await this.read()
    this.saved = base
    // The changes held from while config.json could not be read (B114) on top: on the file's settings once read – and
    // on the defaults while it is still not readable (each retry of the read), gone or set aside – what the user set in
    // this session is what the app does and shows, never the defaults beside it (przegląd 2 N5).
    let next = base
    for (const h of this.held) next = applyHeld(next, h)
    this.config = next
    // Not readable (B114): nothing written, nothing removed – the temp files may be all there is besides the file.
    if (this.loadFailed) return this.config
    // Read (or gone, or set aside), but refused for writing (an antivirus holds it – AP-28): the changes work and stay
    // held till a write takes them – the retry writes them, a read again puts them on the file's settings once more.
    // Settings taken from a temp file (`restoredFrom`) are written as config.json the same way.
    if (this.held.length || this.restoredFrom) {
      const written = await this.queueWrite().then(
        () => true,
        () => {
          this.retryLater()
          return false
        }
      )
      // Restored, not written yet: its temp file is the only copy of these settings – kept for the next start.
      if (!written && this.restoredFrom) return this.config
    }
    await this.removeTemps()
    return this.config
  }

  /**
   * config.json's settings; the defaults when it is missing (the first start), not readable now (`loadFailed`) or broken
   * – missing or broken, those of the newest whole temp file of a write cut off by an exit, if there is one (`restoredFrom`).
   */
  private async read(): Promise<MachineConfig> {
    this.restoredFrom = null
    let text: string | null = null
    try {
      text = await withRetry(() => fs.readFile(this.file, 'utf8'), 10)
    } catch (e) {
      // No file: the first start on this computer. Any other error: the file is there – never replaced by defaults.
      this.loadFailed = (e as NodeJS.ErrnoException).code === 'ENOENT' ? null : e instanceof Error ? e.message : String(e)
      if (this.loadFailed) return { ...DEFAULTS }
    }
    this.loadFailed = null
    let raw = text == null ? null : parseConfig(text)
    if (text != null && !raw) {
      // Broken (a power cut while it was written): kept aside for a look, the defaults from here on – or a temp file's.
      const aside = `config.uszkodzony-${new Date().toISOString().replace(/[-:.]/g, '')}.json`
      await fs.rename(this.file, join(this.userDataDir, aside)).catch(() => undefined)
      this.setAside = aside
    }
    if (!raw) {
      const temp = await this.newestTemp()
      if (!temp) return { ...DEFAULTS }
      raw = temp.raw
      this.restoredFrom = temp.name
    }
    const shortcut = (raw.prefs as { quickShortcut?: unknown } | undefined)?.quickShortcut
    this.replacedShortcut = typeof shortcut === 'string' && altGrConflict(shortcut) ? shortcut : null
    return {
      ...DEFAULTS,
      ...raw,
      recentDirs: Array.isArray(raw.recentDirs) ? raw.recentDirs.filter((d) => typeof d === 'string').slice(0, 8) : [],
      updates: loadUpdates(raw.updates),
      tray: loadTray(raw.tray),
      prefs: machinePrefsFrom(raw.prefs),
      ictj: loadIctj(raw.ictj),
      importDir: typeof raw.importDir === 'string' && raw.importDir.length > 0 && raw.importDir.length < 1000 ? raw.importDir : null,
      exportDir: typeof raw.exportDir === 'string' && raw.exportDir.length > 0 && raw.exportDir.length < 1000 ? raw.exportDir : null,
      backupDirsBefore: loadBackupDirsBefore(raw.backupDirsBefore),
      lastBackups: loadLastBackups(raw.lastBackups)
    }
  }

  get(): MachineConfig {
    return this.config
  }

  async update(patch: Partial<MachineConfig>): Promise<MachineConfig> {
    const before = this.config
    this.config = { ...this.config, ...patch }
    // Not read yet (B114): the change lives in memory – the file on the disk keeps this computer's settings – and waits,
    // field by field, for the file to be read.
    if (this.loadFailed) {
      this.held.push(...heldChanges(before, this.config))
      return this.config
    }
    // Changes held from before the read and not written yet (AP-28): this one joins them, in order.
    if (this.held.length) this.held.push(...heldChanges(before, this.config))
    try {
      await this.queueWrite()
    } catch (e) {
      // config.json held for a while (an antivirus, a backup tool – US.33): the settings work, and are written later –
      // but for those that count only once saved, taken back.
      this.retryLater()
      const changes = leafChanges(before, { ...before, ...patch })
      // Taken along by a write queued before this one (each writes the latest state): on the disk – saved, nothing to
      // say or take back (przegląd 2 N5).
      if (changes.every(([path, value]) => same(valueAt(this.saved, path), value))) return this.config
      if (this.undo(changes)) throw new ConfigNotSavedError(e)
      throw e
    }
    return this.config
  }

  /**
   * The changes of a refused write that count only once written (`ONLY_ONCE_SAVED`) taken back in memory (AP-28, T434):
   * the window says the change was not saved, so the retried write never brings it back after a restart. Back to what
   * config.json has (or a change held for it from while it was not readable) – never to an earlier change refused too;
   * a field changed again meanwhile keeps the newer value. True = something was taken back.
   */
  private undo(changes: ReadonlyArray<[string[], unknown]>): boolean {
    let undone = false
    for (const [path, value] of changes) {
      if (!ONLY_ONCE_SAVED.some((p) => p.every((k, i) => path[i] === k)) || !same(valueAt(this.config, path), value)) continue
      this.held = this.held.filter(([p, v]) => !(same(p, path) && same(v, value)))
      const held = this.held.filter(([p]) => same(p, path)).at(-1)
      this.config = withValueAt(this.config, path, held ? held[1] : valueAt(this.saved, path)) as MachineConfig
      undone = true
    }
    return undone
  }

  /**
   * The writes queued done – and one waiting for its retry (US.33) tried now – before the process ends
   * (`window-all-closed`): a write cut off by the exit lost the window's bounds and the tray's flag and left a
   * `.config.json.tmp-*` behind. Never rejects; at once when nothing is to write – also while config.json is not readable
   * (B114: nothing is written over it).
   */
  flush(): Promise<void> {
    if (this.retryTimer && !this.loadFailed) {
      clearTimeout(this.retryTimer)
      this.retryTimer = null
      void this.queueWrite().catch(() => this.retryLater())
    }
    return this.writing
  }

  // adapted from ICTTJ src/main/config.ts @ 08f5ae5 (temps, newestTemp, removeTemps)
  private async temps(): Promise<string[]> {
    const names = await fs.readdir(this.userDataDir).catch(() => [] as string[])
    return names.filter((n) => CONFIG_TEMP.test(n))
  }

  /** The newest temp file that holds a whole config object (one cut off by the exit does not parse). */
  private async newestTemp(): Promise<{ name: string; raw: Partial<MachineConfig> } | null> {
    let best: { name: string; raw: Partial<MachineConfig>; mtimeMs: number } | null = null
    for (const name of await this.temps()) {
      try {
        const path = join(this.userDataDir, name)
        const st = await fs.stat(path)
        if (best && st.mtimeMs <= best.mtimeMs) continue
        const raw = parseConfig(await fs.readFile(path, 'utf8'))
        if (raw) best = { name, raw, mtimeMs: st.mtimeMs }
      } catch {
        /* removed meanwhile or unreadable: not a candidate */
      }
    }
    return best && { name: best.name, raw: best.raw }
  }

  /** The orphaned temp files removed – in the queue of writes, so never the temp file of a write of ours under way. */
  private removeTemps(): Promise<void> {
    const run = this.writing.then(async () => {
      for (const name of await this.temps()) await fs.rm(join(this.userDataDir, name), { force: true }).catch(() => undefined)
    })
    this.writing = run.catch(() => undefined)
    return run
  }

  /** The latest settings written, after the writes queued before. */
  private queueWrite(): Promise<void> {
    const write = this.writing.then(async () => {
      if (this.writeDelayMs) await new Promise((r) => setTimeout(r, this.writeDelayMs))
      await fs.mkdir(this.userDataDir, { recursive: true })
      // The held changes in this state; those made after it wait for their own write.
      const held = this.held.length
      const state = this.config
      // This computer's settings (userData): no data folder's file.
      await writeFileAtomic(this.file, `${JSON.stringify(state, null, 2)}\n`, null)
      this.saved = state
      this.held.splice(0, held)
      if (this.retryTimer) clearTimeout(this.retryTimer)
      this.retryTimer = null
    })
    this.writing = write.catch(() => undefined)
    return write
  }

  /**
   * A write that failed is tried again (AP-28, US.33): before, a change made while config.json was held was lost at the
   * next start unless another change wrote the file. Every `writeRetryMs` until a write goes (always the latest state).
   */
  private retryLater(): void {
    if (this.retryTimer) return
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null
      this.queueWrite().catch(() => this.retryLater())
    }, this.writeRetryMs)
    this.retryTimer.unref?.()
  }

  /** Change only the update section (prefs, pending update, last run version). */
  updateUpdates(patch: Partial<MachineConfig['updates']>): Promise<MachineConfig> {
    return this.update({ updates: { ...this.config.updates, ...patch } })
  }

  async rememberDir(dir: string): Promise<void> {
    const recentDirs = [dir, ...this.config.recentDirs.filter((d) => d !== dir)].slice(0, 8)
    await this.update({ dataDir: dir, recentDirs })
  }
}

export type TrayPatch = Partial<Pick<TrayPrefs, 'closeToTray' | 'launchAtLogin' | 'autostartAsked'>>

/**
 * The tray's settings changed here (AP-28, T433): in effect at once – the start with the system and the icon, `apply` –
 * whether config.json takes them now or later. Before, a refused write (US.33) threw before the system's entry was
 * changed, while the setting in memory and the retried write said otherwise: switched off, the app kept starting with
 * Windows. `login` = the start with the system chosen here (only that writes its entry); a failed write is thrown after
 * `apply`.
 */
export async function changeTray(config: ConfigStore, patch: TrayPatch | undefined, apply: (tray: TrayPrefs, login: boolean) => void): Promise<TrayPrefs> {
  const next: TrayPrefs = {
    ...config.get().tray,
    ...(typeof patch?.closeToTray === 'boolean' ? { closeToTray: patch.closeToTray } : {}),
    // The start with Windows set or answered here: chosen on this computer, never asked again (N100).
    ...(typeof patch?.launchAtLogin === 'boolean' ? { launchAtLogin: patch.launchAtLogin, autostartAsked: true } : {}),
    ...(patch?.autostartAsked === true ? { autostartAsked: true } : {})
  }
  const saved = config.update({ tray: next })
  saved.catch(() => undefined)
  apply(next, typeof patch?.launchAtLogin === 'boolean')
  await saved
  return next
}

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

/**
 * A change held for config.json (B114): the field and its new value – for a list of this computer's folders (recent
 * data folders, earlier folders of backups) also what was put at its front and taken out (`list`, przegląd 3 N5), so
 * on the file's list it adds and removes, never replaces the whole list built on the defaults (a folder opened while
 * config.json was not readable kept only itself of the 8 recent ones).
 */
type Held = [string[], unknown, ListChange?]
interface ListChange {
  front: unknown[]
  out: unknown[]
}
/** The lists held as changes of their elements, with their length kept as `load` keeps it. */
const HELD_LISTS: Readonly<Record<string, number>> = { recentDirs: 8, backupDirsBefore: BACKUP_DIRS_KEPT, lastBackups: BACKUP_DIRS_KEPT }

/** The changes of `after` against `before` to hold (`Held`). */
function heldChanges(before: MachineConfig, after: MachineConfig): Held[] {
  return leafChanges(before, after).map(([path, value]): Held => {
    const was = valueAt(before, path)
    return path.length === 1 && path[0]! in HELD_LISTS && Array.isArray(value) ? [path, value, listChange(Array.isArray(was) ? was : [], value)] : [path, value]
  })
}

/**
 * A newest-first list's change (`before` → `after`): the shortest front of `after` whose rest is `before` in its order
 * without what went to the front and without what was taken out.
 */
function listChange(before: readonly unknown[], after: readonly unknown[]): ListChange {
  const key = (v: unknown) => JSON.stringify(v)
  const kept = new Set(after.map(key))
  const out = before.filter((v) => !kept.has(key(v)))
  for (let i = 0; ; i++) {
    const front = new Set(after.slice(0, i).map(key))
    if (same(before.filter((v) => kept.has(key(v)) && !front.has(key(v))), after.slice(i))) return { front: after.slice(0, i), out }
  }
}

/** One folder of backups by two spellings – like `sameDir` in the main process (case and a trailing slash on Windows). */
export const sameBackupDir = (a: string, b: string): boolean => {
  const n = (p: string) => resolve(p).replace(/[\\/]+$/, '')
  return process.platform === 'linux' ? n(a) === n(b) : n(a).toLowerCase() === n(b).toLowerCase()
}

/** The last backups seen, one for each folder of backups: the newer time wins, `first` before the others (D149). */
export function newestPerDir(first: readonly LastBackup[], rest: readonly LastBackup[], same: (a: string, b: string) => boolean = sameBackupDir): LastBackup[] {
  const out: LastBackup[] = []
  for (const b of [...first, ...rest]) {
    const at = out.findIndex((x) => same(x.dir, b.dir))
    if (at < 0) out.push(b)
    else if (b.mtimeMs > out[at]!.mtimeMs) out[at] = b
  }
  return out
}

/** A held change put on `config`: a list's elements on the list there, any other value as it is. */
function applyHeld(config: MachineConfig, [path, value, list]: Held): MachineConfig {
  if (!list) return withValueAt(config, path, value) as MachineConfig
  // The last backups are matched by their folder, not as whole elements: an older time never replaces the file's newer.
  if (path[0] === 'lastBackups') {
    const there = valueAt(config, path)
    const next = newestPerDir(list.front as LastBackup[], Array.isArray(there) ? (there as LastBackup[]) : [])
    return withValueAt(config, path, next.slice(0, HELD_LISTS.lastBackups)) as MachineConfig
  }
  const key = (v: unknown) => JSON.stringify(v)
  const drop = new Set([...list.front, ...list.out].map(key))
  const base = valueAt(config, path)
  const rest = (Array.isArray(base) ? base : []).filter((v) => !drop.has(key(v)))
  return withValueAt(config, path, [...list.front, ...rest].slice(0, HELD_LISTS[path[0]!])) as MachineConfig
}

/** The fields `after` changed against `before`, each with its new value (a list or a value as a whole). */
function leafChanges(before: unknown, after: unknown, path: string[] = [], out: Array<[string[], unknown]> = []): Array<[string[], unknown]> {
  if (isPlain(before) && isPlain(after)) {
    for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) leafChanges(before[k], after[k], [...path, k], out)
  } else if (JSON.stringify(before) !== JSON.stringify(after)) out.push([path, after])
  return out
}

/** The value at `path` of `obj` (undefined when not there). */
function valueAt(obj: unknown, path: readonly string[]): unknown {
  let v = obj
  for (const k of path) v = isPlain(v) ? v[k] : undefined
  return v
}

/** `obj` with `value` at `path` (objects made on the way, the rest kept). */
function withValueAt(obj: unknown, path: readonly string[], value: unknown): unknown {
  if (!path.length) return value
  const base = isPlain(obj) ? obj : {}
  const [k, ...rest] = path
  return { ...base, [k!]: withValueAt(base[k!], rest, value) }
}

