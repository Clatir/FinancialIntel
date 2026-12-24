// adapted from ICTTJ src/main/datastore/store.ts @ 84a8339
import { constants as fsConstants, promises as fs } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { CONFLICT_COPY_MESSAGE, FOLDER_UNAVAILABLE_MESSAGE, SLOW_FILE_MS, type BackupDiffItem, type BackupPreview, type ChangeSet, type ConflictEntry, type ConflictSide, type FolderStatus, type HistoryEntry, type HistoryKind, type HistoryReason, type Problem, type ProblemKind, type RecentDeleted, type RecordEntry, type RecordLists, type SameCopy, type Snapshot } from '@shared/api'
import { createDefaultSettings } from '@shared/defaults'
import { plainError } from '@shared/plainError'
import {
  BACKUPS_DIR,
  COLLECTIONS,
  LAYOUTS,
  PHONE_COPY_SOURCE,
  PHONE_MOVED_SOURCE,
  PHONE_REMOVED_SOURCE,
  SETTINGS_FILE,
  classifyCanonical,
  detectConflictName,
  idFromPath,
  isIgnoredPath,
  kindOfDir,
  recordRelPath,
  sanitizeRelPath,
  type Collection,
  type ConflictName,
  type FileKind
} from '@shared/paths'
import { sameContentAs } from '@shared/merge'
import { CONFLICT_CHANGED_TEXT, copyKeptText, keepOriginalRefusal } from '@shared/conflicts'
import { SCHEMAS, parseRecordObject, parseRecordText, serializeRecord, type AnyRecord, type RecordTypes } from '@shared/records'
import { SchemaTooNewError, migrateRaw } from '@shared/migrations'
import { SCHEMA_VERSION, type SettingsFile } from '@shared/schema'
import { READ_RETRYABLE, atomicFailure, dataRootOf, mkdirWithin, pathExists, readFileRetry, removeFile, sha1, withRetry, writeFileAtomic } from './atomic'
import { mapLimit, walkFiles } from './fsutil'
import { ReadTracker, type LoadProgress, type LoadStats } from './progress'
import { HISTORY_DIR, historyCollectionOf, historyIdOf, historyKindOf, historyReasonOf, RecordHistory } from './history'
import { TrashRefusedError } from './trash'
import { isDataFile } from './backup'
import type { BackupData } from './restore'
import { diskSource, writeZipFile, zipFolder, type ZipResult, type ZipSource } from './zip'
import { ictjJournalState } from '../ictj/boundary'

interface FileState {
  relPath: string
  kind: FileKind
  mtimeMs: number
  size: number
  hash: string
  status: 'record' | 'copy' | 'problem'
  record: AnyRecord | SettingsFile | null
  readOnly: boolean
  error: string | null
  problemKind: ProblemKind | null
  conflict: ConflictName | null
  migrated: boolean
  fromVersion: number
  text: string | null
  /** The file could not be read (OneDrive still bringing it, B42): read again next time, never kept as its content. */
  readError?: boolean
  /** The file on disk has the OS read-only attribute (`(mode & 0o200) === 0`, T500). */
  osReadOnly?: boolean
}

export class ReadOnlyError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ReadOnlyError'
  }
}

/** A folder that takes no writes (AF-14): the attribute „tylko do odczytu” or no right to write – found by a write probe. */
export const FOLDER_NOT_WRITABLE_MESSAGE =
  'Folder danych jest tylko do odczytu (atrybut „tylko do odczytu” albo brak prawa zapisu) – zmiany nie są zapisywane. Zdejmij atrybut albo nadaj prawo zapisu; aplikacja sprawdza to sama co kilka sekund.'

/** A write refused because the data folder is not there (AP-1): read-only for a while, tried again once it is back. */
export class FolderUnavailableError extends ReadOnlyError {
  constructor(message = FOLDER_UNAVAILABLE_MESSAGE) {
    super(message)
    this.name = 'FolderUnavailableError'
  }
}

export const NEWER_FILE_MESSAGE = 'Ten wpis zapisała nowsza wersja aplikacji (na drugim komputerze) – ta wersja go nie zmieni. Zaktualizuj aplikację (Ustawienia → Aktualizacje).'

/** A version of the history a newer version of the app kept (FOL-4): read-only – never made current by this one. */
export const NEWER_VERSION_MESSAGE = 'Tę wersję zapisała nowsza wersja aplikacji (na drugim komputerze) – ta wersja jej nie przywróci. Zaktualizuj aplikację (Ustawienia → Aktualizacje).'

/**
 * The version about to be replaced not kept in the history (B112, FOL-1: the history folder not writable for a moment):
 * a decision that would let it go without a trace is refused – `what` says what was left as it was.
 */
const notKeptText = (what: string): string => `Nie udało się odłożyć wersji do historii (folder .history niedostępny?) – ${what}. Spróbuj ponownie za chwilę.`

/**
 * A record's file a newer version of the app wrote (B67): never written over nor deleted by this one – unlike a folder
 * read-only for a while (gone, a pendrive), trying again changes nothing until the app is updated.
 */
export class NewerFileError extends ReadOnlyError {
  constructor(message = NEWER_FILE_MESSAGE) {
    super(message)
    this.name = 'NewerFileError'
  }
}

/**
 * A month's record written as a sync copy beside the month's file of another record (B46): the user picks in
 * Synchronizacja. `change` – the copy, for the window at once.
 */
export class ConflictCopyError extends Error {
  constructor(
    readonly relPath: string,
    readonly change: ChangeSet | null = null
  ) {
    super(`${CONFLICT_COPY_MESSAGE} – Twoja wersja czeka w Synchronizacji jako kopia do wyboru.`)
    this.name = 'ConflictCopyError'
  }
}

/**
 * A conflict's file changed on the disk since the window showed it (AP-27, T431 – OneDrive brought a newer copy, a save
 * of the record): the merge or the choice is refused, nothing is written or moved. `change` – the versions as they are
 * now, for the window at once („Scal od nowa” on them).
 */
export class ConflictChangedError extends Error {
  constructor(
    readonly change: ChangeSet | null = null,
    /** For the log: which side, the version shown and the one on the disk. */
    readonly detail = ''
  ) {
    super(CONFLICT_CHANGED_TEXT)
    this.name = 'ConflictChangedError'
  }
}

/**
 * A conflict decided and its kept version written, but a file of the pair the bin would not take (review M-7 – R1 of G6,
 * T706): the file stays in the folder, the decision stands. `change` – the write's change for the window (set by the
 * decision's call before it leaves the queue); `settingsWritten` – fi.json was the version written. The bin's own word
 * after a sentence saying the choice is saved.
 */
export class ConflictBinError extends Error {
  change: ChangeSet | null = null
  constructor(
    readonly settingsWritten: boolean,
    cause: unknown
  ) {
    super(`Wybrana wersja została zapisana. ${cause instanceof Error ? cause.message : String(cause)}`, { cause })
    this.name = 'ConflictBinError'
  }
}

/**
 * A record's file holds another record now (another computer's plan of the month – B46, not read yet): a write over it
 * is refused, as a deletion or a restore is (`keptVersion`).
 */
class OtherRecordError extends Error {
  constructor(relPath: string) {
    super(`Plik ${relPath} zmienił się właśnie na innym urządzeniu – zapis wstrzymany, spróbuj za chwilę.`)
    this.name = 'OtherRecordError'
  }
}

/**
 * The record's file was removed from outside a moment before its write (B49): the write is refused, the window asks.
 * `change` – the removal as a change from outside, for the window at once (a later write's change would carry it as
 * this computer's own).
 */
/**
 * fi.json did not read at the open (B109): 'unreadable' – not now (OneDrive not started yet, a file only online),
 * 'broken' – its content, 'too-new' – a newer version's.
 */
export class SettingsFileError extends Error {
  constructor(
    readonly kind: 'unreadable' | 'broken' | 'too-new',
    message: string
  ) {
    super(message)
  }
}

export class RemovedOutsideError extends Error {
  constructor(
    readonly relPath: string,
    readonly change: ChangeSet | null = null
  ) {
    super('Ten wpis został właśnie usunięty na innym komputerze – zdecyduj, czy go zachować.')
    this.name = 'RemovedOutsideError'
  }
}

type FileStat = { mtimeMs: number; size: number; mode?: number }
const isOsReadOnly = (st: { mode?: number }): boolean => st.mode != null && (st.mode & 0o200) === 0

/** The versions of a conflict's two files the window showed (their `mtimeMs`). */
export interface ConflictVersions {
  canonical: number
  copy: number
}

/** One conflict of `resolveConflicts`: resolved, failed (why) or left as it is (`skipped`). */
export type ConflictResult = { id: string; error?: string; skipped?: boolean }

/** One record of `saveRecords`: written (the entry as on the disk) or why not. */
export type SaveResult<C extends Collection> = { id: string; entry?: RecordEntry<RecordTypes[C]>; error?: string; newer?: boolean }

export interface DataStoreOptions {
  machineName: string
  /** Move a file to the recycle bin (Electron shell.trashItem); defaults to deleting it. */
  trash?: (absPath: string) => Promise<void>
  /**
   * Delete a record's file whose version the history keeps (deleting, „Cofnij import”, duplicates): defaults to removing
   * it – the bin of Windows takes a fraction of a second a file, hundreds of files took minutes (1.5.2).
   */
  remove?: (absPath: string) => Promise<void>
  now?: () => string
  /** Per-machine override of the backups folder (absolute). */
  backupDir?: string | null
  /** The main process's log: what the folder could not do quietly (a version not kept in the history – B112). */
  log?: (level: 'info' | 'warn' | 'error', message: string, detail?: unknown) => void
  /**
   * The folder found gone by a write (AP-1): its change set (the status „niedostępny”) for the window at once – the
   * write's own answer is only its error.
   */
  onStatus?: (change: ChangeSet) => void
  /**
   * This computer's presence written in the folder (the main process's heartbeat write by `writeFileAtomic` – T316),
   * each step tried `attempts` times: the write probe's check that new files can be made (temp + rename in `.presence/`),
   * at the open and while the folder takes no writes – no file of the probe's own; the step that failed (`AtomicWriteError`)
   * says whether the folder refused a new file. Without it (the phone's mirror, tests) only fi.json is tried.
   */
  presence?: (attempts: number) => Promise<void>
}

/** The write probe's tries of each step at the open and at the folder's return (T316): a lock for a moment; idle – one. */
const PROBE_ATTEMPTS = 4

/** A write refused (the write probe, T316): no right to write, the attribute „tylko do odczytu”, a drive read-only. */
const refusedWrite = (e: unknown): boolean => ['EPERM', 'EACCES', 'EROFS'].includes((e as NodeJS.ErrnoException).code ?? '')

/**
 * 'partial' = FI's folders without fi.json (OneDrive has not synced it yet – never initialize over it);
 * 'ictj' = the data folder of ICT Trade Journal (FI never writes there).
 */
export interface OpenOptions {
  /** Stop opening: no more files are read and nothing is written (no migration, no clean-up). */
  signal?: AbortSignal
  /** A read at least this long counts as slow (default `SLOW_FILE_MS`). */
  slowMs?: number
  /** Test hook (E2E of the progress screen): every file read waits this long first. */
  readDelayMs?: number
  /** Called once the folder is read, right before the migration: from here on the open no longer stops. */
  onCommit?: () => void
}

/** Files read at once (open, rescan): fewer than the thread pool (`main/threadpool.ts`), so other work still runs. */
export const READ_CONCURRENCY = 24

export type FolderKind = 'data' | 'partial' | 'ictj' | 'empty' | 'other' | 'missing' | 'unavailable'

type ViewKey = string

interface Views {
  records: Record<Collection, Map<string, FileState>>
  conflicts: ConflictEntry[]
  problems: Problem[]
}

const emptyRecords = (): Record<Collection, Map<string, FileState>> => Object.fromEntries(COLLECTIONS.map((c) => [c, new Map()])) as Record<Collection, Map<string, FileState>>

/**
 * The files read, by path – with what keeps a write cheap at any size of the folder (W8): the paths of each record
 * (`kind:id`), of the problems and of the conflict copies, and what changed since the views were last built.
 */
class FileMap extends Map<string, FileState> {
  readonly ids = new Map<string, Set<string>>()
  readonly problemPaths = new Set<string>()
  readonly copyPaths = new Set<string>()
  /** The files directly in each directory ('' = the folder's root) – a directory's event compares its entries (W22). */
  readonly dirs = new Map<string, Set<string>>()
  /** Records read in an older format and not rewritten yet. */
  readonly migratedPaths = new Set<string>()
  /** Files whose OS read-only attribute is set (`(mode & 0o200) === 0`, T500). */
  readonly osReadOnlyPaths = new Set<string>()
  /** Copies by the path of their original (a change of an original changes its conflict). */
  private readonly canonicals = new Map<string, number>()
  /** Copies by their record (`kind:id`): a record of theirs added or gone elsewhere changes their conflict (`moved`). */
  private readonly copyIds = new Map<string, number>()
  /** Records (`kind:id`) changed since the views were built. */
  readonly dirty = new Set<string>()
  /** Problems or conflicts changed since the views were built. */
  metaDirty = true

  static keyOf(s: FileState): string | null {
    return s.status === 'record' && s.kind !== 'fi' && s.record ? `${s.kind}:${(s.record as AnyRecord).id}` : null
  }

  override set(rel: string, s: FileState): this {
    const prev = super.get(rel)
    if (prev) this.track(rel, prev, -1)
    else this.inDir(rel, 1)
    super.set(rel, s)
    this.track(rel, s, 1)
    return this
  }

  override delete(rel: string): boolean {
    const prev = super.get(rel)
    if (!prev) return false
    this.track(rel, prev, -1)
    this.inDir(rel, -1)
    return super.delete(rel)
  }

  /** Whether any file under `dir` (in it or deeper) is known. */
  hasUnder(dir: string): boolean {
    for (const d of this.dirs.keys()) if (d === dir || d.startsWith(`${dir}/`)) return true
    return false
  }

  private inDir(rel: string, sign: 1 | -1): void {
    const dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : ''
    let files = this.dirs.get(dir)
    if (sign > 0) {
      if (!files) this.dirs.set(dir, (files = new Set()))
      files.add(rel)
    } else if (files) {
      files.delete(rel)
      if (!files.size) this.dirs.delete(dir)
    }
  }

  private track(rel: string, s: FileState, sign: 1 | -1): void {
    const key = FileMap.keyOf(s)
    if (key) {
      let paths = this.ids.get(key)
      if (sign > 0) {
        if (!paths) this.ids.set(key, (paths = new Set()))
        paths.add(rel)
      } else if (paths) {
        paths.delete(rel)
        if (!paths.size) this.ids.delete(key)
      }
      this.dirty.add(key)
      if (this.copyIds.has(key)) this.metaDirty = true
    }
    if (s.status === 'record' && s.migrated && !s.readOnly) {
      if (sign > 0) this.migratedPaths.add(rel)
      else this.migratedPaths.delete(rel)
    }
    if (s.status === 'problem') {
      if (sign > 0) this.problemPaths.add(rel)
      else this.problemPaths.delete(rel)
      this.metaDirty = true
    }
    if (s.status === 'copy') {
      if (sign > 0) this.copyPaths.add(rel)
      else this.copyPaths.delete(rel)
      const canonical = s.conflict?.canonicalPath
      if (canonical) {
        const n = (this.canonicals.get(canonical) ?? 0) + sign
        if (n > 0) this.canonicals.set(canonical, n)
        else this.canonicals.delete(canonical)
      }
      const id = (s.record as AnyRecord | null)?.id
      if (s.kind !== 'fi' && typeof id === 'string') {
        const copyKey = `${s.kind}:${id}`
        const n = (this.copyIds.get(copyKey) ?? 0) + sign
        if (n > 0) this.copyIds.set(copyKey, n)
        else this.copyIds.delete(copyKey)
      }
      this.metaDirty = true
    }
    if (this.canonicals.has(rel)) this.metaDirty = true
    if (s.osReadOnly) {
      if (sign > 0) this.osReadOnlyPaths.add(rel)
      else this.osReadOnlyPaths.delete(rel)
      this.metaDirty = true
    }
  }
}

/** A record's files, the one that counts first: the newest `updatedAt`, then the path. */
const byNewest = (a: FileState, b: FileState): number => {
  const ua = (a.record as AnyRecord).updatedAt
  const ub = (b.record as AnyRecord).updatedAt
  if (ua !== ub) return ua < ub ? 1 : -1
  return a.relPath < b.relPath ? -1 : 1
}

/**
 * The subfolder of a data folder in a folder of backups set on this computer (B115): its name and a short hash of its
 * path – the same folder always the same subfolder, another folder of the same name another one.
 */
export function backupFolderName(root: string): string {
  const path = resolve(root).replace(/[\\/]+$/, '')
  const name = basename(path).replace(/[^\p{L}\p{N} _.-]/gu, '_').slice(0, 40) || 'FinancialIntel'
  return `${name}-${sha1(process.platform === 'linux' ? path : path.toLowerCase()).slice(0, 8)}`
}

function stamp(iso: string): string {
  return iso.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
}

/**
 * A file's stat and content through one open (W24); null = not a file. The open and the read retried together – a failed
 * read never goes on from where the handle stopped – on `retryable` (none given: the errors of a lock; `READ_RETRYABLE`:
 * also those of a cloud file not downloaded yet, OneDrive answering with UNKNOWN or EIO).
 */
async function readWithStat(abs: string, retryable?: ReadonlySet<string>, tries = 8): Promise<{ st: { mtimeMs: number; size: number; mode?: number }; buf: Buffer } | null> {
  return withRetry(
    async () => {
      const fh = await fs.open(abs, 'r')
      try {
        const st = await fh.stat()
        if (!st.isFile()) return null
        return { st, buf: await fh.readFile() }
      } finally {
        await fh.close()
      }
    },
    tries,
    retryable
  )
}

/**
 * A write or a deletion waiting for the file it would replace or delete, which cannot be read now (B42, D-1): held by
 * OneDrive longer than the retries, a file only online with no network. `waits` – what waits ('zapis wstrzymany').
 */
function unavailableText(rel: string, waits: string): string {
  return `Plik ${rel} jest teraz niedostępny (OneDrive może go jeszcze pobierać) – ${waits}, spróbuj za chwilę.`
}

/** The file is not there (any more): nothing of it to keep. */
const gone = (e: unknown) => ['ENOENT', 'ENOTDIR'].includes((e as NodeJS.ErrnoException).code ?? '')

// adapted from ICTTJ src/main/datastore/store.ts @ 41900ac
/**
 * A file this store reads: a JSON file of a collection's directory or of the folder's root (a record, its conflict copy,
 * an unknown JSON file). Any other – desktop.ini that OneDrive and Explorer put in folders, Thumbs.db, a note – is never
 * read: a read would make OneDrive download it, and one that cannot be read (only online, held) would be a problem
 * nobody could clear.
 */
const isStoreFile = (rel: string): boolean => rel.toLowerCase().endsWith('.json') && kindOfDir(rel) !== null

/**
 * A file time another version of the file may share (review R2 of G2-1, T630): whole hundredths of a second – FAT and
 * exFAT, a time OneDrive set from the cloud (whole seconds). The same time and size say nothing then: the content counts.
 */
const coarseTime = (ms: number): boolean => ms % 10 === 0

/**
 * How recent a coarse file time a full check reads again with the same stat (review R3 of G2-1): two versions sharing it
 * are written within the same second and come within minutes – every file OneDrive brought (whole seconds) read again at
 * each check (every 5 minutes, a focus) would undo W21. A file the watcher reports is read again whatever its time.
 */
const COARSE_RECHECK_MS = 60 * 60_000

/** Collections whose file name ends with `_<id>.json` under a dated path (a date change moves the file). */
const ID_NAMED = new Set<Collection>(COLLECTIONS.filter((c) => LAYOUTS[c] === 'dated'))

/** Fields of the file that are not the record's content: the save stamps. */
const STAMP_FIELDS = new Set(['schemaVersion', 'updatedAt', 'updatedBy'])

function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`
  if (v && typeof v === 'object') {
    const keys = Object.keys(v as Record<string, unknown>).filter((k) => (v as Record<string, unknown>)[k] !== undefined).sort()
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson((v as Record<string, unknown>)[k])}`).join(',')}}`
  }
  return JSON.stringify(v) ?? 'null'
}

/** The same record content (key order and the save stamps aside). */
export function sameContent(a: unknown, b: unknown): boolean {
  const strip = (r: unknown) =>
    r && typeof r === 'object' ? Object.fromEntries(Object.entries(r as Record<string, unknown>).filter(([k]) => !STAMP_FIELDS.has(k))) : r
  return canonicalJson(strip(a)) === canonicalJson(strip(b))
}

/** Serializes async operations so scans and writes never interleave. */
class Mutex {
  private tail: Promise<unknown> = Promise.resolve()
  run<T>(fn: () => Promise<T>): Promise<T> {
    const result = this.tail.then(fn, fn)
    this.tail = result.catch(() => undefined)
    return result
  }
  /** Everything queued so far is done. */
  idle(): Promise<void> {
    return this.tail.then(() => undefined)
  }
}

export class DataStore {
  readonly root: string
  private files = new FileMap()
  /** The views built last (W8): rebuilt where the files changed – never walked whole at every write. */
  private views: Views | null = null
  /** The duplicate-id conflicts of each record (`kind:id`), kept with the views. */
  private dupConflicts = new Map<string, ConflictEntry[]>()
  /** Records (`kind:id`) whose view may have changed since the last change set; null = any (a full build since). */
  private uncommitted: Set<string> | null = null
  /**
   * Records seen removed from outside (`kind:id`): another computer may have moved one by a date change and its
   * new file come later – a save of such a record looks for it first.
   */
  private removedOutside = new Set<string>()
  /** Paths whose last read failed (B42) – a write's check of them costs nothing when there are none. */
  private unreadable = new Set<string>()
  /** Known files whose last stat failed (not gone) – kept as they were read; the next look tries once (`loadFile`). */
  private statFailed = new Set<string>()
  /** Known records whose changed content could not be read at the last look: within a scan one try next time (review R3). */
  private readFailed = new Set<string>()
  /**
   * Old files of records moved by a date change whose removal failed (D-6) – by path: the state the write started from
   * and the hash of the file's content as it was on the disk then (a version from outside kept – a copy, the history).
   */
  private leftovers = new Map<string, { state: FileState; hash: string }>()
  private prevKeys: Record<Collection, Map<string, ViewKey>> = Object.fromEntries(COLLECTIONS.map((c) => [c, new Map()])) as Record<Collection, Map<string, ViewKey>>
  private prevMeta = ''
  private readonly mutex = new Mutex()
  /** The open in progress (1.4.1): what `progress()` reports. */
  private tracker: ReadTracker | null = null
  /** How the last open went (logged by the main process). */
  loadStats: LoadStats | null = null
  private readonly opts: Required<Omit<DataStoreOptions, 'backupDir' | 'log' | 'onStatus' | 'presence'>> & { backupDir: string | null }
  private readonly onStatus?: (change: ChangeSet) => void
  private readonly presence?: (attempts: number) => Promise<void>
  private readonly log?: DataStoreOptions['log']
  fi!: SettingsFile
  private folderReadOnlyReason: string | null = null
  /** The folder takes no writes (AF-14 – the write probe at the open, tried again while so): why; null = it does. */
  private writeBlocked: string | null = null
  private folderSchemaVersion = SCHEMA_VERSION
  private available = true
  /**
   * How many times a refresh found the folder back after it was gone (AP-1): whichever refresh reads it first, the main
   * process watches the folder anew (a watcher may have followed the folder renamed away, or failed with the drive).
   */
  regained = 0
  migratedFrom: number | null = null
  backupPath: string | null = null
  otherMachines: FolderStatus['otherMachines'] = []
  readonly history: RecordHistory

  constructor(root: string, opts: DataStoreOptions) {
    this.root = root
    this.opts = {
      machineName: opts.machineName,
      trash: opts.trash ?? ((p) => fs.rm(p, { force: true })),
      remove: opts.remove ?? removeFile,
      now: opts.now ?? (() => new Date().toISOString()),
      backupDir: opts.backupDir ?? null
    }
    this.onStatus = opts.onStatus
    this.presence = opts.presence
    this.log = opts.log
    this.history = new RecordHistory(root, this.opts.machineName, this.opts.now, (e) => opts.log?.('warn', 'history snapshot failed', e))
  }

  // ---------------------------------------------------------------- folder lifecycle

  static async inspect(root: string): Promise<FolderKind> {
    try {
      const st = await fs.stat(root)
      if (!st.isDirectory()) return 'other'
    } catch (e) {
      // Only „no such folder” is missing; any other error (a drive not ready, no access) is a folder there but unread (B53).
      const code = (e as NodeJS.ErrnoException).code
      return code === 'ENOENT' || code === 'ENOTDIR' ? 'missing' : 'unavailable'
    }
    if (await pathExists(join(root, SETTINGS_FILE))) return 'data'
    // ICT Trade Journal's folder by its journal – another app's `journal.json` makes none (T628). FI's data beside ICTTJ's journal
    // stays 'data' here (the phone's copy is told by it); opening refuses such a folder (`ictjJournalOver` – T627). Its journal's
    // stat failing otherwise than „no such file” (EBUSY, UNKNOWN): a folder there but unread – never one to write in, the setup
    // screen tries it again (B53, B109).
    const journal = await ictjJournalState(root)
    if (typeof journal === 'string') return 'ictj'
    if (journal) return 'unavailable'
    let names: string[]
    try {
      names = await fs.readdir(root)
    } catch {
      // A folder one may pass through but not list (a network share – B120): there, but unread.
      return 'unavailable'
    }
    const entries = names.filter((n) => !n.startsWith('.') && n !== 'desktop.ini' && n !== 'Thumbs.db')
    if (entries.length === 0) return 'empty'
    return entries.some((n) => (COLLECTIONS as readonly string[]).includes(n)) ? 'partial' : 'other'
  }

  /**
   * A folder of FI's records without fi.json (`inspect` 'partial'): how many records' files its collections hold – a
   * „folder-widmo” (AP-1) has some, a folder OneDrive only began to bring may have none yet.
   */
  static async recordFiles(root: string): Promise<number> {
    let n = 0
    for (const c of COLLECTIONS) for (const rel of await walkFiles(root, join(root, c), isIgnoredPath).catch(() => [] as string[])) if (rel.toLowerCase().endsWith('.json')) n++
    return n
  }

  /**
   * A broken fi.json (B109) made good from its history: the newest version in `.history/fi/` that reads (an older format
   * migrated, a newer one skipped) becomes fi.json; the broken file is moved aside as `fi-uszkodzona-<czas>.json` – a
   * copy in Synchronizacja. Returns when that version was kept; null = no version to take.
   */
  static async repairSettings(root: string, machineName: string, now = new Date().toISOString()): Promise<string | null> {
    const base = join(root, HISTORY_DIR, 'fi')
    const versions: Array<{ file: string; name: string }> = []
    for (const id of await fs.readdir(base).catch(() => [] as string[])) {
      for (const name of await fs.readdir(join(base, id)).catch(() => [] as string[])) if (name.endsWith('.json') && !name.startsWith('.')) versions.push({ file: join(base, id, name), name })
    }
    // The names begin with the time they were kept: the newest first.
    versions.sort((a, b) => (a.name < b.name ? 1 : -1))
    for (const v of versions) {
      let kept: { record?: unknown; savedAt?: unknown }
      try {
        kept = JSON.parse(await fs.readFile(v.file, 'utf8')) as typeof kept
      } catch {
        continue
      }
      const parsed = parseRecordObject('fi', kept.record)
      if (!parsed.ok) continue
      const fi = SCHEMAS.fi.parse({ ...parsed.value, schemaVersion: SCHEMA_VERSION, updatedAt: now, updatedBy: machineName })
      const target = join(root, SETTINGS_FILE)
      try {
        await withRetry(() => fs.rename(target, join(root, SETTINGS_FILE.replace(/\.json$/, `-uszkodzona-${stamp(now)}.json`))))
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
      }
      await writeFileAtomic(target, serializeRecord('fi', fi), root)
      return typeof kept.savedAt === 'string' ? kept.savedAt : now
    }
    return null
  }

  /** Create the folder layout and a default fi.json in an empty folder. */
  static async initialize(root: string, fi: SettingsFile = createDefaultSettings()): Promise<void> {
    await fs.mkdir(root, { recursive: true })
    if (await pathExists(join(root, SETTINGS_FILE))) throw new Error('Ten folder zawiera już dane Financial Intel (fi.json).')
    for (const dir of [...COLLECTIONS, BACKUPS_DIR]) await mkdirWithin(root, join(root, dir))
    await writeFileAtomic(join(root, SETTINGS_FILE), serializeRecord('fi', fi), root)
  }

  /**
   * Where the backups go: `backups/` of the folder, or – with a folder of backups set on this computer – its subfolder
   * of this data folder (B115): two data folders of one computer never share their daily backups and their rotation.
   */
  get backupsDir(): string {
    return this.opts.backupDir ? join(this.opts.backupDir, backupFolderName(this.root)) : join(this.root, BACKUPS_DIR)
  }

  /** Per-machine backup location (null = backups/ inside the data folder). */
  setBackupDir(dir: string | null): void {
    this.opts.backupDir = dir
  }

  /**
   * The data folder when `path` lies in it (AP-1): writes there never make the folder itself; a folder of backups set
   * on this computer elsewhere is made as before (null).
   */
  private within(path: string): string | null {
    return dataRootOf(this.root, path)
  }

  abs(rel: string): string {
    const clean = sanitizeRelPath(rel)
    if (!clean) throw new Error(`Niedozwolona ścieżka: ${rel}`)
    return join(this.root, ...clean.split('/'))
  }

  open(opts: OpenOptions = {}): Promise<Snapshot> {
    return this.mutex.run(async () => {
      const t0 = performance.now()
      const tracker = new ReadTracker(opts.slowMs ?? SLOW_FILE_MS)
      this.tracker = tracker
      try {
        const kind = await DataStore.inspect(this.root)
        if (kind !== 'data') throw new Error('W tym folderze nie ma pliku fi.json.')
        const temps: string[] = []
        const times = await this.scanAll(tracker, opts, temps)
        // Stopped: an open nobody waits for any more never migrates or cleans up the folder. Past this point it is
        // not stopped any more – the caller is told (no „nothing changed” while the migration rewrites files).
        opts.signal?.throwIfAborted()
        opts.onCommit?.()
        this.applySettingsState()
        // A folder that takes no writes (the attribute „tylko do odczytu”, no right to write – AF-14) is read-only from
        // the start: no half-written step (the wizard's start) and no migration that cannot be finished.
        this.writeBlocked = this.folderReadOnlyReason ? null : await this.writeProbe(PROBE_ATTEMPTS)
        tracker.step = 'migrate'
        const tm = performance.now()
        if (!this.folderReadOnlyReason && !this.writeBlocked) await this.migrateIfNeeded()
        const migrateMs = Math.round(performance.now() - tm)
        await this.cleanupTempFiles(temps)
        tracker.step = 'prepare'
        const views = this.buildViews()
        this.commit(views)
        this.loadStats = { files: tracker.total, ...times, migrateMs, slow: tracker.slow, slowest: tracker.slowest() }
        return { ...this.snapshotFrom(views), loadMs: Math.round(performance.now() - t0) }
      } finally {
        this.tracker = null
      }
    })
  }

  /** Where the open in progress is (null when none). */
  progress(): LoadProgress | null {
    return this.tracker?.progress() ?? null
  }

  status(): FolderStatus {
    return {
      dataDir: this.root,
      available: this.available,
      readOnly: !!this.folderReadOnlyReason || !!this.writeBlocked || !this.available,
      readOnlyReason: !this.available ? FOLDER_UNAVAILABLE_MESSAGE : (this.folderReadOnlyReason ?? this.writeBlocked),
      readOnlyFiles: this.files.osReadOnlyPaths.size,
      folderSchemaVersion: this.folderSchemaVersion,
      appSchemaVersion: SCHEMA_VERSION,
      otherMachines: this.otherMachines,
      migratedFrom: this.migratedFrom,
      backupPath: this.backupPath
    }
  }

  /**
   * The folder is there (AP-1): its fi.json, by one stat – before every batch of writes and every few seconds while
   * idle. A folder renamed, moved or unplugged has none; so has an empty folder made in its old place.
   */
  async rootPresent(): Promise<boolean> {
    try {
      return (await withRetry(() => fs.stat(join(this.root, SETTINGS_FILE)))).isFile()
    } catch {
      return false
    }
  }

  /**
   * Whether the folder takes writes (AF-14, T316): fi.json without the attribute „tylko do odczytu” (on Windows that
   * attribute lets new files be made beside it, but not a file replaced – one look, never retried), then fi.json opened
   * for writing and closed, nothing written: no right to write (permissions, a share or a drive read-only) refuses it.
   * Then new files (every write is temp + rename): this computer's presence written – a write the open makes anyway, so
   * the probe makes no file of its own (on OneDrive each would go to its online recycle bin) and none can be left behind.
   * Every step is tried `attempts` times – at the open and the return a few (an antivirus or OneDrive holding a file a
   * moment is no read-only folder, ~0.1 s), idle once, no waiting (a folder read-only for real, every few seconds – T335).
   * Of the presence only a new file refused is the folder's (`.presence/` or the temp file not made – a name nobody holds;
   * told by the step of our write that failed, `AtomicWriteError`, never by the error's `syscall`); its one file not replaced
   * (a lock held long – the attribute „tylko do odczytu” the presence write clears itself, T337) or any other failure is
   * logged, never read-only – the heartbeat writes it again. Null = it takes writes; else why not. Any other failure (the
   * folder gone, a file held for long) is no read-only folder – the write itself says it.
   */
  private async writeProbe(attempts = 1): Promise<string | null> {
    const fi = join(this.root, SETTINGS_FILE)
    try {
      await fs.access(fi, fsConstants.W_OK)
      const handle = await withRetry(() => fs.open(fi, 'r+'), attempts)
      // Its close says nothing about the folder.
      await handle.close().catch(() => undefined)
    } catch (e) {
      return refusedWrite(e) ? FOLDER_NOT_WRITABLE_MESSAGE : null
    }
    try {
      await this.presence?.(attempts)
    } catch (e) {
      // Its own failure, also wrapped by the caller (`cause`): its step and its code (przegląd N1 5).
      const failed = atomicFailure(e)
      if (failed && refusedWrite(failed) && (failed.step === 'dir' || failed.step === 'create')) return FOLDER_NOT_WRITABLE_MESSAGE
      this.log?.('warn', `write probe: presence not written (step: ${failed?.step ?? 'unknown'})`, e)
    }
    return null
  }

  /**
   * The folder now differs from what the window was told (AP-1, the check every few seconds): fi.json gone or back,
   * or a folder that took no writes takes them again. True = a full check is due (it finds out and says it).
   */
  async stale(): Promise<boolean> {
    const present = await this.rootPresent()
    if (present !== this.available) return true
    return present && !!this.writeBlocked && (await this.writeProbe()) == null
  }

  /**
   * Found gone by a write (AP-1): read-only until it is back, the window told at once (`onStatus`); the error the
   * write answers with. Nothing in memory changes – the folder may come back as it was.
   */
  private lost(announce = true): FolderUnavailableError {
    if (this.available) {
      this.available = false
      // A batch with records written before it went (`saveRecords`) says it in its own change set instead.
      const change = announce ? this.diff(this.buildViews(), false, 'external') : null
      if (change) this.onStatus?.(change)
    }
    return new FolderUnavailableError()
  }

  /**
   * Before a batch of writes (AP-1): the folder must be writable and there – a write never lands in an empty folder
   * made in its old place, nor makes one.
   */
  private async ensureWritable(): Promise<void> {
    this.assertWritable()
    if (!(await this.rootPresent())) throw this.lost()
  }

  /** A write in its turn of the queue: the folder checked first, a failure because it went said as such (AP-1). */
  private writing<T>(fn: () => Promise<T>): Promise<T> {
    return this.mutex.run(async () => {
      await this.ensureWritable()
      try {
        return await fn()
      } catch (e) {
        throw await this.failure(e)
      }
    })
  }

  /** A write that failed: the folder gone meanwhile is said as such (AP-1), never as the record's own failure. */
  private async failure(e: unknown): Promise<unknown> {
    if (e instanceof FolderUnavailableError) return this.lost()
    if (e instanceof ReadOnlyError || (await this.rootPresent())) return e
    return this.lost()
  }

  /** A write's failure that means the folder is gone (AP-1): said so by the write, or the folder not there now. */
  private async folderGone(e: unknown): Promise<boolean> {
    return e instanceof FolderUnavailableError || (!(e instanceof ReadOnlyError) && !(await this.rootPresent()))
  }

  // ---------------------------------------------------------------- reading

  /** The data files of the folder; the temp files of interrupted writes met on the way go to `temps` (W24). */
  private async listDataFiles(tracker?: ReadTracker, signal?: AbortSignal, temps?: string[]): Promise<string[]> {
    const rels: string[] = []
    const onFile = tracker ? () => void tracker.total++ : undefined
    const skip = (rel: string) => {
      if (!isIgnoredPath(rel)) return false
      if (temps && rel.includes('.tmp-')) temps.push(rel)
      return true
    }
    // One by one: spreading a list of 125k+ names into `push` overflows the call stack (B50). Only the files this store
    // reads (`isStoreFile`): desktop.ini or a note is never stat-ed, read nor counted.
    for (const c of COLLECTIONS) for (const rel of await walkFiles(this.root, join(this.root, c), skip, { signal, onFile })) if (isStoreFile(rel)) rels.push(rel)
    const rootEntries = await fs.readdir(this.root, { withFileTypes: true })
    for (const e of rootEntries) if (e.isFile() && !skip(e.name) && isStoreFile(e.name)) rels.push(e.name)
    return rels
  }

  private async scanAll(tracker = new ReadTracker(SLOW_FILE_MS), opts: OpenOptions = {}, temps?: string[]): Promise<{ listMs: number; readMs: number }> {
    const t0 = performance.now()
    tracker.step = 'list'
    const rels = await this.listDataFiles(tracker, opts.signal, temps)
    tracker.total = rels.length
    tracker.step = 'read'
    const t1 = performance.now()
    const delay = opts.readDelayMs ?? 0
    const states = await mapLimit(
      rels,
      READ_CONCURRENCY,
      async (rel) => {
        tracker.start(rel)
        try {
          if (delay) await new Promise((r) => setTimeout(r, delay))
          return await this.loadFile(rel, true)
        } finally {
          tracker.end(rel)
        }
      },
      opts.signal
    )
    const next = new FileMap()
    states.forEach((s) => s && next.set(s.relPath, s))
    this.files = next
    this.views = null
    return { listMs: Math.round(t1 - t0), readMs: Math.round(performance.now() - t1) }
  }

  /**
   * A file read into its state. `scan` – a read of the folder (an open, a refresh: `scanAll`, `rescanAll`, `rescanPaths`):
   * a lock retried as ever, a cloud file's error (UNKNOWN, EIO…) tried once – offline, thousands of files only online must
   * not each hold up an open or every refresh (review R1, R2 – T870); the next refresh reads such a file again. Any other
   * caller (one file a write or a decision needs) retries those errors too (`READ_RETRYABLE`). Within a scan fi.json is
   * still read with them (one cloud error on it would fail the whole open – review R3), and a file whose last look failed
   * (`statFailed`, `readError`) gets one try (a file stuck on a lock never holds up every scan – review R3, as ICTTJ).
   */
  private async loadFile(rel: string, scan = false): Promise<FileState | null> {
    // Only a file of the data (`isStoreFile`, from any caller – a watcher's path too): any other is nothing to this store.
    if (!isStoreFile(rel)) return null
    const abs = join(this.root, ...rel.split('/'))
    const prev = this.files.get(rel)
    const codes = scan && rel !== SETTINGS_FILE ? undefined : READ_RETRYABLE
    let st: { mtimeMs: number; size: number; mode?: number }
    let buf: Buffer
    if (prev && !prev.readError) {
      // Known: read again only when its stat says it changed.
      let now
      try {
        // adapted from ICTTJ src/main/datastore/store.ts @ ad7c282 / 41900ac (failed before: one try – many such files
        // must not hold up every refresh)
        now = await withRetry(() => fs.stat(abs), scan && this.statFailed.has(rel) ? 1 : 8, codes)
        this.statFailed.delete(rel)
      } catch (e) {
        // Gone (ENOENT, ENOTDIR): no file. Any other error – OneDrive replacing it with another computer's version, a file
        // „delete pending”, an antivirus, a cloud file's error (UNKNOWN) – is a file there that cannot be looked at now:
        // it stays as it was (its record in the lists and the budget), looked at again next time – never taken for removed.
        if (gone(e)) {
          this.statFailed.delete(rel)
          return null
        }
        this.statFailed.add(rel)
        return prev
      }
      if (!now.isFile()) return null
      const ro = isOsReadOnly(now)
      const sameStat = prev.mtimeMs === now.mtimeMs && prev.size === now.size
      // A coarse time (review R3 of G2-1, T630) – another version may share it: the content is compared.
      if (sameStat && !coarseTime(now.mtimeMs)) return Boolean(prev.osReadOnly) === ro ? prev : { ...prev, osReadOnly: ro }
      st = now
      try {
        buf = await withRetry(() => fs.readFile(abs), scan && this.readFailed.has(rel) ? 1 : 8, codes)
        this.readFailed.delete(rel)
      } catch (e) {
        if (!gone(e)) this.readFailed.add(rel)
        // A record read before stays as it was (read again next time – its stamps differ); else a problem read again later.
        // The same stat read again only for its coarse time: nothing known changed – it stays as it was too.
        if (prev.status === 'record' || sameStat) return Boolean(prev.osReadOnly) === ro ? prev : { ...prev, osReadOnly: ro }
        return this.unreadableState(rel, st, e)
      }
    } else {
      // Nothing to compare with (an open, a new file): one open for the stat and the content (W24).
      try {
        const read = await readWithStat(abs, codes, scan && prev?.readError ? 1 : 8)
        if (!read) return null
        ;({ st, buf } = read)
      } catch (e) {
        const code = (e as NodeJS.ErrnoException).code
        if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'EISDIR') return null
        return this.unreadableState(rel, (await fs.stat(abs).catch(() => null)) ?? { mtimeMs: 0, size: 0 }, e)
      }
    }
    const hash = sha1(buf)
    const osReadOnly = isOsReadOnly(st)
    if (prev && prev.hash === hash) {
      // The same content at the same stat (a coarse time read again): the same state – the views left alone.
      if (prev.mtimeMs === st.mtimeMs && prev.size === st.size && Boolean(prev.osReadOnly) === osReadOnly) return prev
      return { ...prev, mtimeMs: st.mtimeMs, size: st.size, osReadOnly }
    }
    const text = buf.toString('utf8')

    const canonical = classifyCanonical(rel)
    if (canonical) return this.parseState(rel, canonical, text, hash, st)
    const conflict = detectConflictName(rel)
    if (conflict) {
      const parsed = this.parseState(rel, conflict.kind, text, hash, st)
      // A copy a newer version wrote that this one cannot read keeps 'too-new' (no record, `readOnly`): nothing is decided
      // on it here (B45) – unlike a broken copy, never binned by „Zachowaj” of its original (`resolveOne`).
      return { ...parsed, status: 'copy', conflict, problemKind: parsed.problemKind === 'too-new' ? 'too-new' : null }
    }
    // A JSON file of the data (`isStoreFile`) that is neither a record nor a copy of one.
    return this.problemState(rel, st, hash, 'unknown-file', 'Nieznany plik JSON (nazwa nie pasuje do układu folderu danych).')
  }

  /** A file that could not be read (B42): a problem read again next time. */
  private unreadableState(rel: string, st: { mtimeMs: number; size: number; mode?: number }, e: unknown): FileState {
    this.unreadable.add(rel)
    return { ...this.problemState(rel, st, '', 'corrupt', `Nie można odczytać pliku (OneDrive może go jeszcze pobierać): ${plainError((e as Error).message)}`), readError: true }
  }

  private problemState(
    rel: string,
    st: { mtimeMs: number; size: number; mode?: number },
    hash: string,
    kind: ProblemKind,
    message: string
  ): FileState {
    return {
      relPath: rel,
      kind: kindOfDir(rel) ?? 'fi',
      mtimeMs: st.mtimeMs,
      size: st.size,
      hash,
      status: 'problem',
      record: null,
      readOnly: true,
      osReadOnly: isOsReadOnly(st),
      error: message,
      problemKind: kind,
      conflict: null,
      migrated: false,
      fromVersion: SCHEMA_VERSION,
      text: null
    }
  }

  private parseState(rel: string, kind: FileKind, text: string, hash: string, st: { mtimeMs: number; size: number; mode?: number }): FileState {
    const outcome = parseRecordText(kind, text, idFromPath(rel))
    const base = {
      relPath: rel,
      kind,
      mtimeMs: st.mtimeMs,
      size: st.size,
      hash,
      osReadOnly: isOsReadOnly(st),
      conflict: null,
      // The text only of what a migration rewrites (its original kept first – `backupOriginals`); else half the
      // store's memory for nothing (W26).
      text: outcome.ok && outcome.migrated ? text : null
    }
    if (outcome.ok) {
      return {
        ...base,
        status: 'record',
        record: outcome.value,
        readOnly: false,
        error: null,
        problemKind: null,
        migrated: outcome.migrated,
        fromVersion: outcome.fromVersion
      }
    }
    if (outcome.tooNewVersion != null) {
      // Newer format: show it read-only if it still fits the current schema, never overwrite it.
      try {
        const raw = JSON.parse(text) as Record<string, unknown>
        const parsed = SCHEMAS[kind].safeParse(raw)
        if (parsed.success) {
          return {
            ...base,
            status: 'record',
            record: parsed.data,
            readOnly: true,
            error: outcome.error,
            problemKind: null,
            migrated: false,
            fromVersion: outcome.tooNewVersion
          }
        }
      } catch {
        /* fall through */
      }
      return this.problemState(rel, st, hash, 'too-new', outcome.error)
    }
    const problemKind: ProblemKind = outcome.error.startsWith('Uszkodzony JSON') ? 'corrupt' : 'invalid'
    return { ...this.problemState(rel, st, hash, problemKind, outcome.error), kind }
  }

  private applySettingsState(): void {
    const state = this.files.get(SETTINGS_FILE)
    if (!state || state.status !== 'record' || !state.record) {
      const msg = state?.error ?? 'Brak pliku fi.json'
      throw new SettingsFileError(state?.readError ? 'unreadable' : state?.problemKind === 'too-new' ? 'too-new' : 'broken', `Nie można wczytać fi.json: ${msg}`)
    }
    this.fi = state.record as SettingsFile
    this.folderSchemaVersion = state.readOnly ? state.fromVersion : SCHEMA_VERSION
    this.folderReadOnlyReason = state.readOnly
      ? `Folder danych ma format v${state.fromVersion}, a ta wersja aplikacji obsługuje v${SCHEMA_VERSION}. ` +
        'Zaktualizuj aplikację – do tego czasu dane są tylko do odczytu.'
      : null
  }

  /**
   * fi.json changed on disk while the folder is open. A broken file (e.g. half-synced) must not
   * take the folder down: the last good settings stay in memory and the file shows up as a problem.
   * Returns true when new settings were loaded.
   */
  private refreshSettingsState(): boolean {
    const state = this.files.get(SETTINGS_FILE)
    if (state?.status === 'record' && state.record) {
      this.applySettingsState()
      return true
    }
    if (state?.problemKind === 'too-new') {
      this.folderReadOnlyReason =
        'fi.json zapisała nowsza wersja aplikacji (nowszy format danych). Zaktualizuj aplikację – do tego czasu dane są tylko do odczytu.'
    }
    return false
  }

  // ---------------------------------------------------------------- migrations

  private async migrateIfNeeded(): Promise<void> {
    const pending = [...this.files.migratedPaths].map((rel) => this.files.get(rel)!)
    if (pending.length === 0) return
    const settingsState = this.files.get(SETTINGS_FILE)
    const from = pending.reduce((m, s) => Math.min(m, s.fromVersion), SCHEMA_VERSION)
    if (settingsState?.migrated) {
      // Folder-level migration: full ZIP backup first.
      const out = join(this.backupsDir, 'pre-migration', `${stamp(this.opts.now())}_v${from}-v${SCHEMA_VERSION}.zip`)
      await zipFolder(this.root, out, (rel) => !isIgnoredPath(rel))
      this.backupPath = out
      this.migratedFrom = settingsState.fromVersion
    } else {
      await this.backupOriginals(pending)
    }
    for (const s of pending) await this.rewrite(s)
  }

  /** Keep the original text of single migrated files (e.g. synced from an older app version). */
  private async backupOriginals(states: FileState[]): Promise<void> {
    const dir = join(this.backupsDir, 'pre-migration', stamp(this.opts.now()))
    for (const s of states) {
      if (s.text == null) continue
      await writeFileAtomic(join(dir, ...s.relPath.split('/')), s.text, this.within(dir))
    }
    this.backupPath = dir
  }

  private async rewrite(s: FileState): Promise<void> {
    const text = serializeRecord(s.kind, s.record as AnyRecord)
    await this.writeState(s.relPath, s.kind, s.record as AnyRecord, text)
  }

  private async writeState(rel: string, kind: FileKind, record: AnyRecord | SettingsFile, text: string): Promise<FileState> {
    const abs = this.abs(rel)
    try {
      await writeFileAtomic(abs, text, this.root)
    } catch (e) {
      if (atomicFailure(e)?.readOnlyTarget) {
        const prev = this.files.get(rel)
        if (prev && !prev.osReadOnly) this.files.set(rel, { ...prev, osReadOnly: true })
      }
      throw e
    }
    const st = await fs.stat(abs)
    const state: FileState = {
      relPath: rel,
      kind,
      mtimeMs: st.mtimeMs,
      size: st.size,
      hash: sha1(text),
      status: 'record',
      record,
      readOnly: false,
      osReadOnly: isOsReadOnly(st),
      error: null,
      problemKind: null,
      conflict: null,
      migrated: false,
      fromVersion: SCHEMA_VERSION,
      text: null
    }
    this.files.set(rel, state)
    return state
  }

  /** Temp files of writes interrupted over an hour ago (met by the open's listing – W24) are removed. */
  private async cleanupTempFiles(temps: readonly string[]): Promise<void> {
    const cutoff = Date.now() - 60 * 60 * 1000
    for (const rel of temps) {
      try {
        const abs = join(this.root, ...rel.split('/'))
        const st = await fs.stat(abs)
        if (st.isFile() && st.mtimeMs < cutoff) await removeFile(abs)
      } catch {
        /* ignore */
      }
    }
  }

  // ---------------------------------------------------------------- views & diffs

  /** The views: built whole the first time, then updated where the files changed (W8). */
  private buildViews(): Views {
    const views = this.views ? this.updateViews(this.views) : this.fullViews()
    if (process.env.FI_VERIFY_VIEWS) this.verifyViews(views)
    return views
  }

  /** The views from all the files, the caches set from them. */
  private fullViews(): Views {
    const { views, dups } = this.computeViews()
    this.views = views
    this.dupConflicts = dups
    this.files.dirty.clear()
    this.files.metaDirty = false
    this.uncommitted = null
    return views
  }

  private computeViews(): { views: Views; dups: Map<string, ConflictEntry[]> } {
    const records = emptyRecords()
    const dups = new Map<string, ConflictEntry[]>()
    for (const [key, paths] of this.files.ids) {
      const kind = key.slice(0, key.indexOf(':')) as Collection
      const sorted = [...paths].map((rel) => this.files.get(rel)!).sort(byNewest)
      const primary = sorted[0]!
      records[kind].set((primary.record as AnyRecord).id, primary)
      if (sorted.length > 1) dups.set(key, sorted.slice(1).map((dup) => this.duplicateConflict(kind, primary, dup)))
    }
    return { views: { records, problems: this.problemList(), conflicts: this.conflictList(dups) }, dups }
  }

  /** The views where the files changed since they were built: the records touched, problems and conflicts when changed. */
  private updateViews(views: Views): Views {
    const files = this.files
    for (const key of files.dirty) {
      const i = key.indexOf(':')
      const kind = key.slice(0, i) as Collection
      const id = key.slice(i + 1)
      const sorted = [...(files.ids.get(key) ?? [])].map((rel) => files.get(rel)!).sort(byNewest)
      const primary = sorted[0]
      if (primary) views.records[kind].set(id, primary)
      else views.records[kind].delete(id)
      if (sorted.length > 1) {
        this.dupConflicts.set(key, sorted.slice(1).map((dup) => this.duplicateConflict(kind, primary!, dup)))
        files.metaDirty = true
      } else if (this.dupConflicts.delete(key)) files.metaDirty = true
      this.uncommitted?.add(key)
    }
    files.dirty.clear()
    if (files.metaDirty) {
      views.problems = this.problemList()
      views.conflicts = this.conflictList(this.dupConflicts)
      files.metaDirty = false
    }
    return views
  }

  /** Test aid (`FI_VERIFY_VIEWS`): the views updated in place are the views built whole. */
  private verifyViews(views: Views): void {
    const full = this.computeViews().views
    for (const c of COLLECTIONS) {
      const a = views.records[c]
      const b = full.records[c]
      if (a.size !== b.size || [...b].some(([id, st]) => a.get(id) !== st)) throw new Error(`views out of step: ${c}`)
    }
    const json = (v: Views) => JSON.stringify([v.problems, v.conflicts])
    if (json(views) !== json(full)) throw new Error('views out of step: problems / conflicts')
  }

  private duplicateConflict(kind: Collection, primary: FileState, dup: FileState): ConflictEntry {
    return { id: dup.relPath, kind, type: 'duplicate', source: 'ten sam identyfikator w dwóch plikach', canonical: this.side(primary), copy: this.side(dup) }
  }

  private problemList(): Problem[] {
    return [...this.files.problemPaths]
      .map((rel) => {
        const s = this.files.get(rel)!
        return { relPath: s.relPath, kind: s.problemKind ?? 'invalid', message: s.error ?? '', ...(s.readError ? { unreadable: true } : {}) }
      })
      .sort((a, b) => a.relPath.localeCompare(b.relPath))
  }

  private conflictList(dups: Map<string, ConflictEntry[]>): ConflictEntry[] {
    const conflicts = [...dups.values()].flat()
    for (const rel of this.files.copyPaths) {
      const s = this.files.get(rel)!
      if (!s.conflict) continue
      const canonicalState = this.files.get(s.conflict.canonicalPath)
      // No original, but the record is in the folder at another path (its date changed – review R2 of G2-1): no removal.
      const id = (s.record as AnyRecord | null)?.id
      const moved = !canonicalState && s.kind !== 'fi' && typeof id === 'string' && this.files.ids.has(`${s.kind}:${id}`)
      conflicts.push({
        id: s.relPath,
        kind: s.kind,
        type: 'copy',
        // The phone's copy without its original (D112 Q1, T640): not „at the same time” – removed here (or moved), changed there.
        source: !canonicalState && s.conflict.source === PHONE_COPY_SOURCE ? (moved ? PHONE_MOVED_SOURCE : PHONE_REMOVED_SOURCE) : s.conflict.source,
        canonical: canonicalState
          ? this.side(canonicalState)
          : { relPath: s.conflict.canonicalPath, record: null, error: 'Brak pliku oryginalnego', updatedAt: null, mtimeMs: 0, missing: true, ...(moved ? { moved: true } : {}) },
        copy: this.side(s)
      })
    }
    return conflicts.sort((a, b) => a.id.localeCompare(b.id))
  }

  private side(s: FileState): ConflictSide {
    return {
      relPath: s.relPath,
      record: s.record,
      error: s.error,
      updatedAt: (s.record as { updatedAt?: string } | null)?.updatedAt ?? null,
      mtimeMs: s.mtimeMs,
      // Written by a newer version (B45): a record read in a newer format, or a copy that does not fit this version's
      // schema at all ('too-new' – a broken file is `readOnly` too, but no newer one): the card decides nothing on it.
      ...((s.readOnly && s.record != null) || s.problemKind === 'too-new' ? { readOnly: true } : {})
    }
  }

  private entry<C extends Collection>(s: FileState): RecordEntry<RecordTypes[C]> {
    return { record: s.record as RecordTypes[C], relPath: s.relPath, readOnly: s.readOnly }
  }

  private snapshotFrom(views: Views): Omit<Snapshot, 'loadMs'> {
    const list = <C extends Collection>(c: C) => [...views.records[c].values()].map((s) => this.entry<C>(s))
    return {
      fi: this.fi,
      records: Object.fromEntries(COLLECTIONS.map((c) => [c, list(c)])) as RecordLists,
      problems: views.problems,
      conflicts: views.conflicts,
      status: this.status()
    }
  }

  private viewKey(s: FileState): ViewKey {
    return `${s.relPath}|${s.hash}|${s.readOnly ? 1 : 0}`
  }

  private metaKey(views: Views): string {
    return JSON.stringify([views.problems, views.conflicts.map((c) => [c.id, c.canonical.mtimeMs, c.copy.mtimeMs]), this.status(), this.fi.updatedAt])
  }

  private commit(views: Views): void {
    const keys = this.uncommitted
    if (keys == null)
      for (const c of COLLECTIONS) {
        const map = new Map<string, ViewKey>()
        for (const [id, s] of views.records[c]) map.set(id, this.viewKey(s))
        this.prevKeys[c] = map
      }
    else
      for (const key of keys) {
        const i = key.indexOf(':')
        const c = key.slice(0, i) as Collection
        const id = key.slice(i + 1)
        const s = views.records[c].get(id)
        if (s) this.prevKeys[c].set(id, this.viewKey(s))
        else this.prevKeys[c].delete(id)
      }
    this.uncommitted = new Set()
    this.prevMeta = this.metaKey(views)
  }

  private diff(views: Views, settingsChanged: boolean, origin: 'external' | 'local' = 'local'): ChangeSet | null {
    const change: ChangeSet = {
      upserts: [],
      removals: [],
      fi: settingsChanged ? this.fi : null,
      problems: views.problems,
      conflicts: views.conflicts,
      status: this.status(),
      origin
    }
    const keys = this.uncommitted
    if (keys == null)
      for (const c of COLLECTIONS) {
        const prev = this.prevKeys[c]
        for (const [id, s] of views.records[c]) {
          if (prev.get(id) !== this.viewKey(s)) change.upserts.push({ collection: c, entry: this.entry(s) })
        }
        for (const id of prev.keys()) if (!views.records[c].has(id)) change.removals.push({ collection: c, id })
      }
    else
      // Only the records whose files changed since the last change set (W8).
      for (const key of keys) {
        const i = key.indexOf(':')
        const c = key.slice(0, i) as Collection
        const id = key.slice(i + 1)
        const s = views.records[c].get(id)
        const prev = this.prevKeys[c].get(id)
        if (s) {
          if (prev !== this.viewKey(s)) change.upserts.push({ collection: c, entry: this.entry(s) })
        } else if (prev !== undefined) change.removals.push({ collection: c, id })
      }
    const metaChanged = this.metaKey(views) !== this.prevMeta
    this.commit(views)
    if (!change.upserts.length && !change.removals.length && !settingsChanged && !metaChanged) return null
    return change
  }

  // ---------------------------------------------------------------- external changes

  /**
   * Re-read changed files. `paths` = relative paths reported by the watcher (files, or directories whose entries
   * changed); omit for a full rescan. Returns null when nothing visible changed.
   */
  refresh(paths?: string[]): Promise<ChangeSet | null> {
    if (paths) return this.mutex.run(() => this.refreshInQueue(paths))
    // A full check lists and stats the folder before it joins the queue – seconds at 150 thousand files, writes go on
    // meanwhile; in the queue only what differs is read again (W21).
    return this.statAll()
      .catch(() => null)
      .then((listing) => this.mutex.run(() => this.refreshInQueue(undefined, listing ?? undefined)))
  }

  rescan(paths?: string[]): Promise<ChangeSet | null> {
    return this.refresh(paths)
  }

  /**
   * Clear the OS read-only attribute (`chmod 0o666`) on `.json` files in the budget folder (T500).
   */
  unlockReadOnlyFiles(): Promise<{ unlocked: number; change: ChangeSet | null }> {
    return this.mutex.run(async () => {
      if (!(await this.rootPresent())) throw this.lost()
      const rels = await this.listDataFiles()
      let unlocked = 0
      for (const rel of rels) {
        const abs = join(this.root, ...rel.split('/'))
        const st = await fs.stat(abs).catch(() => null)
        if (!st || !st.isFile() || !isOsReadOnly(st)) continue
        await fs.chmod(abs, (st.mode & 0o777) | 0o666)
        unlocked++
        const known = this.files.get(rel)
        if (known) this.files.set(rel, { ...known, osReadOnly: false })
      }
      if (this.writeBlocked) this.writeBlocked = this.folderReadOnlyReason ? null : await this.writeProbe(PROBE_ATTEMPTS)
      return { unlocked, change: this.diff(this.buildViews(), false) }
    })
  }

  /**
   * Files changed by the phone's sync (T306) in this store's turn: `write` changes them while no save of this store
   * runs (never between a save's check of a file and its write), then they are read as a change from outside.
   */
  applyExternal(paths: string[], write: () => Promise<void>): Promise<ChangeSet | null> {
    return this.mutex.run(async () => {
      await write()
      return this.refreshInQueue(paths)
    })
  }

  /** The refresh in its turn of the queue; `listing` = a full check's files and their stats made before it. */
  private async refreshInQueue(paths?: string[], listing?: Map<string, FileStat | null>): Promise<ChangeSet | null> {
    const wasAvailable = this.available
    this.available = (await DataStore.inspect(this.root)) === 'data'
    if (!this.available) {
      // Keep everything in memory; the folder may come back (pendrive, network drive).
      return wasAvailable ? this.diff(this.buildViews(), false, 'external') : null
    }
    let settingsChanged: boolean
    try {
      const settingsBefore = this.files.get(SETTINGS_FILE)?.hash
      if (!paths || !wasAvailable || !(await this.rescanPaths(paths))) await this.rescanAll(listing)
      settingsChanged = this.files.get(SETTINGS_FILE)?.hash !== settingsBefore && this.refreshSettingsState()
    } catch (e) {
      // Back but not read (OneDrive still bringing its files – EBUSY): still away, so the idle check tries again in a few
      // seconds and the refresh that reads it is the one that finds it back – the window told, the folder watched anew
      // (T334). Never back without that: no later refresh would see the return.
      if (!wasAvailable) this.available = false
      throw e
    }
    if (!wasAvailable) this.regained++
    // Back after a while away, or not taking writes before (AF-14): whether it takes them now.
    if (!wasAvailable || this.writeBlocked) this.writeBlocked = this.folderReadOnlyReason ? null : await this.writeProbe(wasAvailable ? 1 : PROBE_ATTEMPTS)
    if (!this.folderReadOnlyReason && !this.writeBlocked && this.files.migratedPaths.size) {
      const migrated = [...this.files.migratedPaths].map((rel) => this.files.get(rel)!)
      await this.backupOriginals(migrated)
      for (const s of migrated) await this.rewrite(s)
    }
    return this.diff(this.buildViews(), settingsChanged, 'external')
  }

  /** The folder's data files with their stat (null = gone meanwhile), outside the queue. */
  private async statAll(): Promise<Map<string, FileStat | null>> {
    const rels = await this.listDataFiles()
    const stats = await mapLimit(rels, READ_CONCURRENCY, (rel) =>
      fs.stat(join(this.root, ...rel.split('/'))).then(
        (st) => (st.isFile() ? { mtimeMs: st.mtimeMs, size: st.size, mode: st.mode } : null),
        () => null
      )
    )
    return new Map(rels.map((rel, i) => [rel, stats[i] ?? null]))
  }

  /**
   * Every file of the folder, read again where its stat changed. `listing` (made before the queue's turn): files
   * whose stat there is the known one are taken as they are (but at a recent coarse time – `COARSE_RECHECK_MS`); any
   * other – new, changed, gone or written by this store meanwhile – goes through `loadFile` (stat again, read when changed).
   */
  private async rescanAll(listing?: Map<string, FileStat | null>): Promise<void> {
    const seen = listing ?? new Map((await this.listDataFiles()).map((rel) => [rel, undefined]))
    const check: string[] = []
    const nowMs = Date.now()
    for (const [rel, st] of seen) {
      const known = this.files.get(rel)
      if (!known || known.readError || !st || known.mtimeMs !== st.mtimeMs || known.size !== st.size || Boolean(known.osReadOnly) !== isOsReadOnly(st)) check.push(rel)
      // The same stat at a recent coarse time (review R3 of G2-1, T630): read again, the content decides.
      else if (coarseTime(st.mtimeMs) && Math.abs(nowMs - st.mtimeMs) < COARSE_RECHECK_MS) check.push(rel)
    }
    for (const rel of this.files.keys()) if (!seen.has(rel)) check.push(rel)
    const states = await mapLimit(check, READ_CONCURRENCY, (rel) => this.loadFile(rel, true))
    check.forEach((rel, i) => this.put(rel, states[i] ?? null))
  }

  /** A file's state after a read: kept (the same object leaves the views alone), replaced or gone. */
  private put(rel: string, state: FileState | null): FileState | null {
    const old = this.files.get(rel) ?? null
    if (state) {
      if (state !== old) this.files.set(rel, state)
    } else if (old) this.files.delete(rel)
    return old
  }

  /**
   * The paths the watcher reported: the files read again, and of a directory (on Windows every write into it reports
   * it too – W22) its entries compared with the files known there. False = a directory could not be listed (not
   * gone, e.g. no access): the caller rescans everything instead.
   */
  private async rescanPaths(paths: readonly string[]): Promise<boolean> {
    const rels = new Set<string>()
    for (const p of new Set(paths)) {
      // `dir/`: a directory that appeared, went or was renamed – everything under it (FolderWatcher).
      const deep = p.endsWith('/')
      const rel = sanitizeRelPath(deep ? p.slice(0, -1) : p)
      if (!rel || isIgnoredPath(rel)) continue
      if (!deep && rel.toLowerCase().endsWith('.json')) rels.add(rel)
      else if (!(await this.changedInDir(rel, rels, deep))) return false
    }
    const list = [...rels]
    // A few files the watcher reported (another computer's save OneDrive is still bringing – ICTTJ K2): read as single
    // files, a cloud error retried; a mass of them (a folder synced at once) – as a scan (review R3 – T870).
    const asScan = list.length > READ_CONCURRENCY
    const states = await mapLimit(list, READ_CONCURRENCY, (rel) => this.loadFile(rel, asScan))
    const gone: FileState[] = []
    list.forEach((rel, i) => {
      const old = this.put(rel, states[i] ?? null)
      if (old && !states[i]) gone.push(old)
    })
    // A record moved by a date change on another computer: the watcher may report its old file's removal before
    // the new file – read the new one now, so the change is an update, not a removal. One walk of a
    // collection for all its removed records.
    const lost = new Map<Collection, Set<string>>()
    for (const old of gone) {
      if (old.status !== 'record' || old.kind === 'fi' || !old.record) continue
      const id = (old.record as AnyRecord).id
      if (this.currentState(old.kind, id)) continue
      const ids = lost.get(old.kind) ?? new Set<string>()
      lost.set(old.kind, ids.add(id))
    }
    for (const [kind, ids] of lost) {
      const found = await this.findMoved(kind, ids)
      for (const id of ids) if (!found.has(id)) this.removedOutside.add(`${kind}:${id}`)
    }
    return true
  }

  /**
   * A reported path that is no JSON file: of a directory, the files to read – those added since and those known
   * there that are gone; a subdirectory with no file known under it, whole (new, or brought back). A path gone or
   * not a directory: the files known under it. `deep` (the directory itself appeared, went or was renamed): every file
   * known under it and every file in it, each read again where its stat changed. False = the directory could not be
   * listed.
   */
  private async changedInDir(dir: string, out: Set<string>, deep = false): Promise<boolean> {
    // Outside the collections nothing is data (a full rescan does not look there either).
    if (!(COLLECTIONS as readonly string[]).includes(dir.split('/')[0]!)) return true
    if (deep) {
      let found: string[]
      try {
        found = await walkFiles(this.root, this.abs(dir), isIgnoredPath)
      } catch (e) {
        // A file of another kind renamed: nothing under it; a directory that cannot be listed: everything rescanned.
        if ((e as NodeJS.ErrnoException).code !== 'ENOTDIR') return false
        found = []
      }
      for (const f of found) if (f.toLowerCase().endsWith('.json')) out.add(f)
      for (const [d, files] of this.files.dirs) if (d === dir || d.startsWith(`${dir}/`)) for (const rel of files) out.add(rel)
      return true
    }
    let entries
    try {
      entries = await fs.readdir(this.abs(dir), { withFileTypes: true })
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code
      if (code !== 'ENOENT' && code !== 'ENOTDIR') return false
      for (const [d, files] of this.files.dirs) if (d === dir || d.startsWith(`${dir}/`)) for (const rel of files) out.add(rel)
      return true
    }
    const known = this.files.dirs.get(dir)
    const listed = new Set<string>()
    for (const e of entries) {
      const rel = `${dir}/${e.name}`
      if (isIgnoredPath(rel)) continue
      if (e.isFile()) {
        listed.add(rel)
        if (!known?.has(rel) && rel.toLowerCase().endsWith('.json')) out.add(rel)
      } else if (e.isDirectory() && !this.files.hasUnder(rel)) {
        for (const f of await walkFiles(this.root, this.abs(rel), isIgnoredPath).catch(() => [] as string[])) if (f.toLowerCase().endsWith('.json')) out.add(f)
      }
    }
    if (known) for (const rel of known) if (!listed.has(rel)) out.add(rel)
    return true
  }

  // ---------------------------------------------------------------- writing

  private assertWritable(): void {
    if (!this.available) throw new FolderUnavailableError()
    const status = this.status()
    if (status.readOnly) throw new ReadOnlyError(status.readOnlyReason ?? 'Tylko do odczytu')
  }

  /**
   * The file of a record under a path this store has not read yet: the collections whose file name ends with the id
   * and whose path holds a date (transactions, dockings, balances) – another computer changed the date, the new file is
   * on disk, the watcher has not reported it. Every such file found is loaded; returns the record's state.
   */
  private async findMoved(collection: Collection, ids: ReadonlySet<string>): Promise<Map<string, FileState>> {
    const found = new Map<string, FileState>()
    if (!ID_NAMED.has(collection) || ids.size === 0) return found
    for (const rel of await walkFiles(this.root, join(this.root, collection), isIgnoredPath).catch(() => [] as string[])) {
      if (!rel.endsWith('.json') || this.files.has(rel)) continue
      if (!ids.has(rel.slice(rel.lastIndexOf('_') + 1, -'.json'.length))) continue
      const st = await this.loadFile(rel)
      if (!st) continue
      this.files.set(rel, st)
      const id = (st.record as AnyRecord | null)?.id
      if (st.status === 'record' && st.kind === collection && id && ids.has(id)) found.set(id, st)
    }
    return found
  }

  /**
   * Another file of the same record sits where it is about to be written (a duplicate id from two computers, each
   * with another date): its version is kept in the history before it is overwritten; one in a newer format is
   * never replaced.
   */
  private async keepDuplicate(occupant: FileState | undefined, existing: FileState | null, kind: Collection, id: string): Promise<void> {
    if (occupant?.status !== 'record' || occupant === existing || (occupant.record as AnyRecord | null)?.id !== id) return
    if (occupant.readOnly) throw new NewerFileError(`Plik ${occupant.relPath} zapisała nowsza wersja aplikacji – zaktualizuj aplikację, żeby go zmienić.`)
    // Overwritten, it goes nowhere else (not to the bin): without its version in the history – not written (FOL-1).
    if (!(await this.history.snapshot(kind, occupant.record as AnyRecord, 'discarded'))) throw new Error(notKeptText('nic nie zostało zapisane'))
  }

  private currentState(collection: Collection, id: string): FileState | null {
    // The record's files from the index (W8), never a walk of all.
    let best: FileState | null = null
    for (const rel of this.files.ids.get(`${collection}:${id}`) ?? []) {
      const s = this.files.get(rel)!
      if (!best || (s.record as AnyRecord).updatedAt > (best.record as AnyRecord).updatedAt) best = s
    }
    return best
  }

  /**
   * A corrupt / invalid file sits where a record is about to be written (e.g. a half-synced day plan):
   * move it aside as a conflict copy instead of overwriting it. A file in a newer format is never replaced.
   */
  private async setAsideProblem(state: FileState): Promise<void> {
    if (state.problemKind === 'too-new') {
      throw new NewerFileError(`Plik ${state.relPath} zapisała nowsza wersja aplikacji – zaktualizuj aplikację, żeby go zmienić.`)
    }
    // Unreadable now, not broken: never moved aside – the write waits (B42).
    if (state.readError) throw new Error(unavailableText(state.relPath, 'zapis wstrzymany'))
    const copyRel = state.relPath.replace(/\.json$/i, `-uszkodzona-${stamp(this.opts.now())}.json`)
    try {
      await withRetry(() => fs.rename(this.abs(state.relPath), this.abs(copyRel)))
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
    }
    this.files.delete(state.relPath)
    const copy = await this.loadFile(copyRel)
    if (copy) this.files.set(copyRel, copy)
  }

  /**
   * If the file on disk changed behind our back, keep that version as a conflict copy before overwriting – unless it
   * says the same as the version being written or as the one this write started from (only the stamps differ: e.g.
   * another computer made the same change). Returns the hash of the file's content on the disk (null – gone). A file
   * that holds another record now (another computer's plan of the month – B46) refuses the write (`OtherRecordError`)
   * as `keptVersion` refuses a deletion: never written over here, the refresh shows what it is.
   */
  private async preserveExternalChange(existing: FileState, next: AnyRecord | SettingsFile, target = existing.relPath): Promise<string | null> {
    // A date change removes the old file after the write: its content is compared even when its stat says nothing changed.
    const disk = await this.onDisk(existing, 'zapis wstrzymany', target !== existing.relPath)
    if (disk === undefined) return existing.hash
    if (!disk) return null
    const theirs = disk.state.status === 'record' ? disk.state.record : null
    if (theirs && existing.kind !== 'fi' && (theirs as AnyRecord).id !== (existing.record as AnyRecord | null)?.id) throw new OtherRecordError(existing.relPath)
    if (theirs && (sameContent(theirs, next) || (existing.record != null && sameContent(theirs, existing.record)))) return disk.state.hash
    await this.keepCopy(disk.buf, target)
    return disk.state.hash
  }

  /**
   * The file of `known` as it is on disk now (D-1, D-2): read again when its stat says it changed since it was read
   * – another device's version the watcher has not reported yet, which a write over it, a deletion or a restore keeps
   * (a copy, the history) instead of the version in memory. The same stat says nothing (review R2 of G2-1) when the file
   * is about to go (`going`: a deletion, a restore, the old file of a date change) or its time is coarse (`coarseTime`):
   * then its content is compared too. undefined – unchanged; null – gone. A read that fails now refuses what was about
   * to replace or delete it (`waits` – the text's ending): that version is never lost unseen, the autosave tries again.
   * A newer format there is never replaced nor deleted (`NewerFileError`).
   */
  private async onDisk(known: FileState, waits: string, going = false): Promise<{ state: FileState; buf: Buffer } | null | undefined> {
    const abs = this.abs(known.relPath)
    const st = await this.readOrRefuse(known.relPath, waits, () => fs.stat(abs))
    if (!st) return null
    if (st.mtimeMs === known.mtimeMs && st.size === known.size && !going && !coarseTime(st.mtimeMs)) return undefined
    const buf = await this.readOrRefuse(known.relPath, waits, () => fs.readFile(abs))
    if (!buf) return null
    const hash = sha1(buf)
    if (hash === known.hash) return undefined
    const state = this.parseState(known.relPath, known.kind, buf.toString('utf8'), hash, st)
    // (A problem is `readOnly` too – only a record read in a newer format, or one that no longer fits, is newer.)
    if ((state.status === 'record' && state.readOnly) || state.problemKind === 'too-new') {
      throw known.kind === 'fi' ? new NewerFileError(`Plik ${known.relPath} zapisała nowsza wersja aplikacji – zaktualizuj aplikację, żeby go zmienić.`) : new NewerFileError()
    }
    return { state, buf }
  }

  /**
   * The version of a record (or fi.json) about to be deleted or replaced by a restore, to keep in the history (D-2): as
   * it is on disk now – another device's, not reported yet – never only as it was read. A file that is not this record
   * any more (half written, another month's plan – B46) refuses it: the refresh shows what it is, nothing goes out here
   * as this computer's change.
   */
  private async keptVersion(state: FileState, waits: string): Promise<{ record: AnyRecord | SettingsFile | null; hash: string }> {
    const disk = await this.onDisk(state, waits, true)
    if (!disk) return { record: state.record, hash: state.hash }
    const id = (state.record as AnyRecord | null)?.id
    if (disk.state.status !== 'record' || (state.kind !== 'fi' && (disk.state.record as AnyRecord | null)?.id !== id))
      throw new Error(`Plik ${state.relPath} zmienił się właśnie na innym urządzeniu – ${waits}, spróbuj za chwilę.`)
    return { record: disk.state.record, hash: disk.state.hash }
  }

  /** A read (with the retries) of a file about to be replaced or deleted: null – gone; failed – refused (D-1). */
  private async readOrRefuse<T>(rel: string, waits: string, read: () => Promise<T>): Promise<T | null> {
    try {
      return await withRetry(read, 8, READ_RETRYABLE)
    } catch (e) {
      if (gone(e)) return null
      throw new Error(unavailableText(rel, waits), { cause: e })
    }
  }

  /**
   * The old file of a record moved by a date change, removed after the new one is written (D-6). `hash` – of its content
   * on the disk before this write (a version from outside there kept – a copy, the history – or the one in memory). A
   * removal that fails (held longer than the retries) fails the write – the autosave tries again – and is remembered:
   * the next write or deletion of the record removes it first, so it never stays beside the new file as a duplicate.
   */
  private async removeOld(state: FileState, hash = state.hash): Promise<void> {
    try {
      await removeFile(this.abs(state.relPath))
    } catch (e) {
      this.leftovers.set(state.relPath, { state, hash })
      throw new Error(`Nie udało się usunąć poprzedniego pliku ${state.relPath} po zmianie daty (zajęty przez inny program?) – spróbuj ponownie. ${plainError((e as Error).message)}`, { cause: e })
    }
    this.leftovers.delete(state.relPath)
    this.files.delete(state.relPath)
  }

  /**
   * The record's old files left by a date change (D-6) removed before its next write or deletion – each only with the
   * content this store left there (its file time aside: a refresh, OneDrive bringing the same bytes again); one whose
   * content changed since (another device wrote there) is a version of its own, never removed here (B111).
   */
  private async dropLeftovers(kind: Collection, id: string, waits = 'zapis wstrzymany'): Promise<void> {
    for (const [rel, left] of [...this.leftovers]) {
      if (left.state.kind !== kind || (left.state.record as AnyRecord | null)?.id !== id) continue
      const buf = await this.readOrRefuse(rel, waits, () => fs.readFile(this.abs(rel)))
      if (!buf || sha1(buf) !== left.hash) {
        this.leftovers.delete(rel)
        // Gone meanwhile: so in memory too (as this store left it – a version read since is the refresh's).
        const known = this.files.get(rel)?.hash
        if (!buf && (known === left.hash || known === left.state.hash)) this.files.delete(rel)
        continue
      }
      await this.removeOld(left.state, left.hash)
    }
  }

  /**
   * A version from outside kept as a conflict copy of `target` – named after where the record is written (a changed
   * date moves it), so the conflict pairs it with the version written now, not with a path about to be removed.
   */
  private async keepCopy(buf: string | Uint8Array, target: string): Promise<void> {
    const copyRel = target.replace(/\.json$/, `-zewnetrzna-${stamp(this.opts.now())}.json`)
    await writeFileAtomic(this.abs(copyRel), buf, this.root)
    const st = await this.loadFile(copyRel)
    if (st) this.files.set(copyRel, st)
  }

  /**
   * Files that could not be read (B42) and concern this write – its record's (the id in the name) or the one at its
   * path: read again first, OneDrive may have brought them. Only those: a folder offline may have thousands.
   */
  private async reread(concerns: (rel: string) => boolean): Promise<void> {
    for (const rel of [...this.unreadable]) {
      // Read since (or gone): no longer one of them.
      if (!this.files.get(rel)?.readError) {
        this.unreadable.delete(rel)
        continue
      }
      if (!concerns(rel)) continue
      this.unreadable.delete(rel)
      const again = await this.loadFile(rel)
      if (again) this.files.set(rel, again)
      else this.files.delete(rel)
    }
  }

  saveRecord<C extends Collection>(collection: C, input: RecordTypes[C]): Promise<{ entry: RecordEntry<RecordTypes[C]>; change: ChangeSet | null }> {
    return this.mutex.run(async () => {
      await this.ensureWritable()
      try {
        const state = await this.writeRecord(collection, input)
        return { entry: this.entry<C>(state), change: this.diff(this.buildViews(), false) }
      } catch (e) {
        // The window gets what happened with the error (B49 – as a change from outside; B46 – the copy).
        if (e instanceof RemovedOutsideError) throw new RemovedOutsideError(e.relPath, this.diff(this.buildViews(), false, 'external'))
        if (e instanceof ConflictCopyError) throw new ConflictCopyError(e.relPath, this.diff(this.buildViews(), false))
        throw await this.failure(e)
      }
    })
  }

  /**
   * Many records at once (an import, a bulk change – W1): each written as `saveRecord` writes it, one change set at the
   * end; a record that fails says why, the others are written. A record removed on another computer a moment ago
   * (B49) goes to the window in a change set of its own, from outside.
   */
  saveRecords<C extends Collection>(collection: C, inputs: readonly RecordTypes[C][]): Promise<{ results: SaveResult<C>[]; changes: ChangeSet[] }> {
    return this.mutex.run(async () => {
      await this.ensureWritable()
      const results: SaveResult<C>[] = []
      const removed = new Set<string>()
      for (const [i, input] of inputs.entries()) {
        try {
          results.push({ id: input.id, entry: this.entry<C>(await this.writeRecord(collection, input)) })
        } catch (e) {
          // The folder gone in the middle (AP-1): this record and the rest wait – the change set below says so.
          if (await this.folderGone(e)) {
            const gone = this.lost(false)
            for (const rest of inputs.slice(i)) results.push({ id: rest.id, error: gone.message })
            break
          }
          if (e instanceof RemovedOutsideError) removed.add(input.id)
          results.push({ id: input.id, error: (e as Error).message, ...(e instanceof NewerFileError ? { newer: true } : {}) })
        }
      }
      const change = this.diff(this.buildViews(), false)
      if (!change) return { results, changes: [] }
      if (!removed.size) return { results, changes: [change] }
      const outside = (r: { collection: Collection; id: string }) => r.collection === collection && removed.has(r.id)
      return {
        results,
        changes: [
          { ...change, upserts: [], removals: change.removals.filter(outside), origin: 'external' },
          { ...change, removals: change.removals.filter((r) => !outside(r)) }
        ]
      }
    })
  }

  /** One record written (inside the queue): `saveRecord`'s work without the change set. */
  private async writeRecord<C extends Collection>(collection: C, input: RecordTypes[C]): Promise<FileState> {
    await this.reread((rel) => rel.includes(input.id))
    await this.dropLeftovers(collection, input.id)
    // Seen removed from outside: maybe moved on another computer, its new file not reported yet – then this
    // write replaces that file instead of adding a duplicate under the old date, and that version stays as a conflict
    // copy (the user decides; "keep mine" answered a removal, not that edit).
    const removedKey = `${collection}:${input.id}`
    let moved = !this.currentState(collection, input.id) && this.removedOutside.has(removedKey) ? ((await this.findMoved(collection, new Set([input.id]))).get(input.id) ?? null) : null
    // Its file gone this moment (another computer deleted or moved it, the watcher not here yet – B49): a move is taken
    // like a reported one; a removal is never undone by this write – the window gets it and asks.
    const known = this.currentState(collection, input.id)
    if (known && !moved && !(await pathExists(this.abs(known.relPath)))) {
      // The whole folder gone (renamed, unplugged – AP-1, DA.41): no record of it was removed on another computer –
      // nothing in memory changes, the write waits for the folder.
      if (!(await this.rootPresent())) throw new FolderUnavailableError()
      this.files.delete(known.relPath)
      moved = (await this.findMoved(collection, new Set([input.id]))).get(input.id) ?? null
      if (!moved) {
        this.removedOutside.add(removedKey)
        throw new RemovedOutsideError(known.relPath)
      }
    }
    const parsed = SCHEMAS[collection].safeParse({
      ...input,
      schemaVersion: SCHEMA_VERSION,
      updatedAt: this.opts.now(),
      updatedBy: this.opts.machineName
    })
    if (!parsed.success) throw new Error(`Niepoprawne dane: ${parsed.error.issues[0]?.path.join('.')}: ${parsed.error.issues[0]?.message}`)
    const record = parsed.data as RecordTypes[C]
    const rel = recordRelPath(collection, record as unknown as Record<string, unknown>)
    await this.reread((r) => r === rel)
    const existing = this.currentState(collection, input.id)
    if (existing?.readOnly) throw new NewerFileError()
    const occupant = this.files.get(rel)
    if (occupant?.status === 'record' && (occupant.record as AnyRecord).id !== record.id) {
      // The month's file of another record (two computers made the month's plan before syncing – B46): this version
      // waits beside it as a sync copy for the user to pick – never written over it, never retried for ever.
      if (LAYOUTS[collection] === 'month') await this.monthCopy(collection, rel, record)
      throw new Error(`Plik ${rel} należy do innego wpisu (np. plan tego miesiąca już istnieje).`)
    }
    if (occupant?.status === 'problem') await this.setAsideProblem(occupant)
    await this.keepDuplicate(occupant, existing, collection, record.id)
    // The hash of the old file's content on the disk before this write (D-6): a removal that fails removes only that later.
    let onDiskHash = existing?.hash
    if (moved && existing === moved && existing.record && !sameContent(existing.record, record)) {
      // Unreadable a moment after it was read: kept as it was read then – that file is removed below, never without its
      // copy (D-1); gone since – nothing to keep.
      const buf = await readFileRetry(this.abs(existing.relPath)).catch((e: unknown) => (gone(e) ? null : serializeRecord(collection, existing.record as AnyRecord)))
      if (buf) await this.keepCopy(buf, rel)
      if (buf instanceof Uint8Array) onDiskHash = sha1(buf)
    } else if (existing) {
      try {
        onDiskHash = (await this.preserveExternalChange(existing, record as AnyRecord, rel)) ?? existing.hash
      } catch (e) {
        // Its month's file holds another computer's plan now (B46, not read yet): this version waits as a sync copy too.
        if (e instanceof OtherRecordError && LAYOUTS[collection] === 'month' && existing.relPath === rel) await this.monthCopy(collection, rel, record)
        throw e
      }
    }
    if (existing?.record) await this.history.snapshot(collection, existing.record as AnyRecord, 'edit')
    const text = serializeRecord(collection, record)
    const state = await this.writeState(rel, collection, record, text)
    this.removedOutside.delete(removedKey)
    if (existing && existing.relPath !== rel) await this.removeOld(existing, onDiskHash)
    return state
  }

  /**
   * A month's record written as a sync copy beside the month's file of another record (B46) – the user picks in
   * Synchronizacja; always throws `ConflictCopyError`.
   */
  private async monthCopy(collection: Collection, rel: string, record: AnyRecord): Promise<never> {
    const copyRel = rel.replace(/\.json$/, `-${this.opts.machineName.replace(/[^0-9A-Za-z]+/g, '-') || 'PC'}.json`)
    await writeFileAtomic(this.abs(copyRel), serializeRecord(collection, record), this.root)
    const copy = await this.loadFile(copyRel)
    if (copy) this.files.set(copyRel, copy)
    throw new ConflictCopyError(copyRel)
  }

  /**
   * Records the app writes itself (e.g. frozen game months): many at once, one change set, no versions in `.history/`
   * (the app reproduces them). Fields the user owns (`keep`) are carried over from the file.
   */
  saveGenerated<C extends Collection>(collection: C, inputs: readonly RecordTypes[C][], keep: readonly string[] = []): Promise<ChangeSet | null> {
    return this.writing(async () => {
      for (const input of inputs) {
        const existing = this.currentState(collection, input.id)
        if (existing?.readOnly) continue
        const old = (existing?.record ?? null) as Record<string, unknown> | null
        const carried: Record<string, unknown> = {}
        for (const k of keep) if (old && old[k] !== null && old[k] !== undefined) carried[k] = old[k]
        const parsed = SCHEMAS[collection].safeParse({ ...input, ...carried, schemaVersion: SCHEMA_VERSION, updatedAt: this.opts.now(), updatedBy: this.opts.machineName })
        if (!parsed.success) continue
        const record = parsed.data as RecordTypes[C]
        const rel = recordRelPath(collection, record as unknown as Record<string, unknown>)
        const occupant = this.files.get(rel)
        if (occupant?.status === 'record' && (occupant.record as AnyRecord).id !== record.id) continue
        if (occupant?.status === 'problem') {
          if (occupant.problemKind === 'too-new' || occupant.readError) continue
          await this.setAsideProblem(occupant)
        }
        await this.writeState(rel, collection, record, serializeRecord(collection, record))
        if (existing && existing.relPath !== rel) {
          await removeFile(this.abs(existing.relPath))
          this.files.delete(existing.relPath)
        }
      }
      return this.diff(this.buildViews(), false)
    })
  }

  deleteRecord(collection: Collection, id: string): Promise<ChangeSet | null> {
    return this.writing(async () => {
      if (!(await this.removeRecord(collection, id))) return null
      return this.diff(this.buildViews(), false)
    })
  }

  /**
   * Many records deleted at once (an import's, duplicates – W1): one change set; a record that fails says why. `reason`
   * 'undo': taken back with its import (F4) – its last version in the history is no deletion by the user (T39); 'drop':
   * no version kept (old batches of `imports`); 'import': the import's own – a deletion marked `byImport` (T331).
   */
  deleteRecords(collection: Collection, ids: readonly string[], reason: 'delete' | 'undo' | 'drop' | 'import' = 'delete'): Promise<{ results: Array<{ id: string; error?: string }>; change: ChangeSet | null }> {
    return this.writing(async () => {
      const results: Array<{ id: string; error?: string }> = []
      for (const [i, id] of ids.entries()) {
        try {
          await this.removeRecord(collection, id, reason)
          results.push({ id })
        } catch (e) {
          // The folder gone in the middle (AP-1): the rest stays – the change set below says why.
          if (await this.folderGone(e)) {
            const gone = this.lost(false)
            for (const rest of ids.slice(i)) results.push({ id: rest, error: gone.message })
            break
          }
          results.push({ id, error: (e as Error).message })
        }
      }
      return { results, change: this.diff(this.buildViews(), false) }
    })
  }

  /** One record deleted (inside the queue); false = not there. */
  private async removeRecord(collection: Collection, id: string, reason: 'delete' | 'undo' | 'drop' | 'import' = 'delete'): Promise<boolean> {
    // An old file left by a date change goes first (D-6) – never taken for a second copy below.
    await this.dropLeftovers(collection, id, 'usunięcie wstrzymane')
    const state = this.currentState(collection, id)
    if (!state) return false
    if (state.readOnly) throw new NewerFileError()
    // A second file of the record (the same id from two computers – a conflict in Synchronizacja): deleting one, the
    // other would come back as the record at once (B111) – the conflict is resolved first.
    if ((this.files.ids.get(`${collection}:${id}`)?.size ?? 0) > 1)
      throw new Error('Ten wpis ma drugą kopię z innego komputera (ten sam identyfikator) – najpierw rozstrzygnij ją w Synchronizacji, potem usuń.')
    // The version on disk now (D-2) – another device's, not reported yet – is the one kept in the history („Cofnij”,
    // „Usunięte wpisy”), never the one in memory.
    const current = (await this.keptVersion(state, 'usunięcie wstrzymane')).record
    // The import's own deletion (T331): a deletion all the same – an older version keeps its row's keys out – marked.
    const kept = reason === 'drop' ? null : await this.history.snapshot(collection, current as AnyRecord, reason === 'import' ? 'delete' : reason, { byImport: reason === 'import' })
    // Without its version in the history a deleted record could never be brought back („Cofnij”, „Usunięte wpisy”), and
    // a deleted operation from the bank would come back with the next import (T39): not deleted then (B112).
    if (!kept && reason !== 'drop') throw new Error('Nie udało się odłożyć wersji do historii (folder .history niedostępny?) – wpis nie został usunięty. Spróbuj ponownie za chwilę.')
    try {
      // The history keeps the version (on every computer – B44), or it is an import's batch dropped on purpose: the
      // file goes at once.
      await this.opts.remove(this.abs(state.relPath))
    } catch (e) {
      // The file stays (held by OneDrive, an antivirus): no „deleted” version in the history either (B9).
      await this.history.drop(kept)
      throw new Error(`Nie udało się usunąć pliku ${state.relPath} (zajęty przez inny program?) – spróbuj ponownie. ${plainError((e as Error).message)}`)
    }
    this.files.delete(state.relPath)
    return true
  }

  saveSettings(input: SettingsFile): Promise<SettingsFile> {
    return this.writeSettings(input).then((r) => r.fi)
  }

  /**
   * The settings written, with what the folder changed beside them (B107): the other computer's fi.json kept as a copy
   * „-zewnetrzna-”, a broken fi.json moved aside – the window learns it now, not after a restart.
   */
  writeSettings(input: SettingsFile): Promise<{ fi: SettingsFile; change: ChangeSet | null }> {
    return this.writing(async () => {
      const fi = SCHEMAS.fi.parse({ ...input, schemaVersion: SCHEMA_VERSION, updatedAt: this.opts.now(), updatedBy: this.opts.machineName })
      await this.reread((rel) => rel === SETTINGS_FILE)
      const existing = this.files.get(SETTINGS_FILE)
      if (existing?.status === 'problem') await this.setAsideProblem(existing)
      else if (existing) await this.preserveExternalChange(existing, fi)
      if (existing?.status === 'record' && existing.record) await this.history.snapshot('fi', existing.record as SettingsFile, 'edit')
      await this.writeState(SETTINGS_FILE, 'fi', fi, serializeRecord('fi', fi))
      this.fi = fi
      return { fi, change: this.diff(this.buildViews(), false) }
    })
  }

  // ---------------------------------------------------------------- conflicts & problems

  /** One conflict resolved (`keep` = the version that stays): the change from inside the queue, no rescan (W23). */
  resolveConflict(conflictId: string, keep: 'canonical' | 'copy', asOf?: ConflictVersions): Promise<ChangeSet | null> {
    return this.writing(async () => {
      await this.freshConflict(conflictId, asOf)
      return this.decided(() => this.resolveOne(conflictId, keep))
    })
  }

  /** One decision's change; written and then a file of the pair refused by the bin – the change goes with the error (T706). */
  private async decided(resolve: () => Promise<boolean>): Promise<ChangeSet | null> {
    try {
      // The views after the decision – built before it, they would miss its write.
      const settingsWritten = await resolve()
      return this.diff(this.buildViews(), settingsWritten)
    } catch (e) {
      if (e instanceof ConflictBinError) e.change = this.diff(this.buildViews(), e.settingsWritten)
      throw e
    }
  }

  /**
   * A conflict merged field by field (N17): both versions go to the history, the merged one is written at the original's
   * path (the original's id), every other file of the pair to the bin – as keeping the copy, with the merged content.
   */
  mergeConflict(conflictId: string, merged: unknown, asOf?: ConflictVersions): Promise<ChangeSet | null> {
    return this.writing(async () => {
      // Merged from the versions the window saw: a side changed since (a save of this record, OneDrive) is never
      // written over by a merge that does not know it – the files read again first, not only as the last scan saw them.
      await this.freshConflict(conflictId, asOf)
      return this.decided(() => this.resolveOne(conflictId, 'copy', merged))
    })
  }

  /**
   * The two files of a conflict read again from the disk before it is decided (AP-27, T431): a copy OneDrive brought a
   * moment ago (the watcher not there yet) goes to the history as it is, never as an older read saw it – nothing of it
   * is lost to the bin alone. With `asOf` (the versions the window showed) a side changed since refuses the decision.
   * `batch` – many decisions in one go (`resolveConflicts`): an original this batch rewrote counts with its file time
   * after that write (`own`), and the batch's own writes go out as this computer's change before a refusal's change
   * from outside (`beforeRefusal`). Returns the original's path (none = no such conflict).
   */
  private async freshConflict(conflictId: string, asOf?: ConflictVersions, batch?: { own: ReadonlyMap<string, number>; beforeRefusal: () => void }): Promise<string | null> {
    const before = this.buildViews().conflicts.find((c) => c.id === conflictId)
    if (!before) return null
    const sides = ['canonical', 'copy'] as const
    const rels = [...new Set([before.canonical.relPath, before.copy.relPath])]
    // adapted from ICTTJ src/main/datastore/store.ts @ 41900ac (a conflict with a file unreadable now is not decided)
    // A known side that cannot be looked at now (a lock, a cloud file's error – not gone): nothing is decided on it.
    // `loadFile` keeps such a file as it was read, and the decision would go on over a version nobody has seen.
    for (const rel of rels) if (this.files.get(rel)) await this.readOrRefuse(rel, 'decyzja wstrzymana', () => fs.stat(this.abs(rel)))
    const again = new Map<string, FileState | null>()
    for (const rel of rels) again.set(rel, await this.loadFile(rel))
    const own = batch?.own.get(before.canonical.relPath)
    const shown = asOf && own != null ? { ...asOf, canonical: own } : asOf
    // A side is the one the window showed when it showed the version read before and the disk still says the same
    // (its content – a new file time alone, e.g. a read through another handle, is no change).
    const changed = shown
      ? sides.filter((side) => {
          const was = this.files.get(before[side].relPath)
          const is = again.get(before[side].relPath) ?? undefined
          return shown[side] !== before[side].mtimeMs || !!was !== !!is || (was?.hash ?? '') !== (is?.hash ?? '')
        })
      : []
    if (changed.length) batch?.beforeRefusal()
    for (const rel of rels) {
      const state = again.get(rel)
      if (state) this.files.set(rel, state)
      else if (this.files.get(rel)) this.files.delete(rel)
    }
    if (changed.length) {
      const detail = changed.map((side) => `${side}: pokazana ${shown![side]}, przed odczytem ${before[side].mtimeMs}, teraz ${again.get(before[side].relPath)?.mtimeMs ?? 'brak'}`).join('; ')
      throw new ConflictChangedError(this.diff(this.buildViews(), false, 'external'), detail)
    }
    return before.canonical.relPath
  }

  /**
   * Many conflicts at once („Zachowaj nowsze” – W23), in the order given: this computer's change set at the end, and
   * before it the change from outside of each refused one. Each decision with the versions the window showed (`asOf`,
   * AP-27): a side changed since refuses it (`ConflictChangedError`'s text) – the window gets that version. A group
   * whose copy could not be kept, or with a refused decision, leaves its other conflicts as they are (nothing newer goes
   * to the bin, nothing decided on versions no longer there).
   */
  resolveConflicts(items: ReadonlyArray<{ id: string; keep: 'canonical' | 'copy'; group?: string; asOf?: ConflictVersions }>): Promise<{ results: ConflictResult[]; changes: ChangeSet[] }> {
    return this.writing(async () => {
      const results: ConflictResult[] = []
      const changes: ChangeSet[] = []
      const failed = new Set<string>()
      let settingsWritten = false
      // An original rewritten by a kept copy of its group: the group's next decisions count it with this file time.
      const own = new Map<string, number>()
      const beforeRefusal = () => {
        const local = this.diff(this.buildViews(), settingsWritten)
        settingsWritten = false
        if (local) changes.push(local)
      }
      for (const item of items) {
        if (item.group != null && failed.has(item.group)) {
          results.push({ id: item.id, skipped: true })
          continue
        }
        try {
          const canonical = await this.freshConflict(item.id, item.asOf, { own, beforeRefusal })
          if (await this.resolveOne(item.id, item.keep)) settingsWritten = true
          if (canonical && item.keep === 'copy') {
            const written = this.files.get(canonical)
            if (written) own.set(canonical, written.mtimeMs)
            else own.delete(canonical)
          }
          results.push({ id: item.id })
        } catch (e) {
          // Written and a file of the pair left by the bin (T706): the settings written go out with the batch's change;
          // the group's other decisions wait as after any failure of its kept copy.
          if (e instanceof ConflictBinError && e.settingsWritten) settingsWritten = true
          const refused = e instanceof ConflictChangedError
          if (refused) {
            if (e.change) changes.push(e.change)
            this.log?.('info', `konflikt: wersja zmieniła się od pokazanej – decyzja odrzucona (${item.id}: ${e.detail})`)
          }
          results.push({ id: item.id, error: (e as Error).message })
          if (item.group != null && (item.keep === 'copy' || refused)) failed.add(item.group)
        }
      }
      const last = this.diff(this.buildViews(), settingsWritten)
      if (last) changes.push(last)
      return { results, changes }
    })
  }

  /**
   * One conflict resolved inside the queue. True = fi.json was rewritten with the kept copy (the change set carries the
   * settings: its hash is this store's own).
   */
  private async resolveOne(conflictId: string, keep: 'canonical' | 'copy', merged?: unknown): Promise<boolean> {
    let settingsWritten = false
    const conflict = this.buildViews().conflicts.find((c) => c.id === conflictId)
    if (!conflict) throw new Error('Konflikt już nie istnieje (mógł zostać rozwiązany na innym komputerze).')
    const canonicalState = this.files.get(conflict.canonical.relPath)
    const copyState = this.files.get(conflict.copy.relPath)
    // The version let go goes to the history first – it syncs to every computer, the bin does not (B44): a version of
    // the record kept – a month's plan of another id (B46) too, never a „deleted” record to bring back over the month.
    // True – the version is in the history: kept now, or its newest version already (the decision tried again after the
    // bin's refusal – R2 of G6, T706: no second snapshot of it, none of the older ones pushed out by it).
    const keepAside = async (state: FileState | undefined, keptId: string, reason: HistoryReason = 'discarded'): Promise<boolean> => {
      if (state?.status === 'problem' || !state?.record) return false
      const record = state.record as AnyRecord
      const month = conflict.kind !== 'fi' && LAYOUTS[conflict.kind] === 'month'
      const version = month && record.id !== keptId ? { ...record, id: keptId } : record
      if (await this.history.newestIs(conflict.kind, version)) return true
      return (await this.history.snapshot(conflict.kind, version, reason)) != null
    }
    if (keep === 'canonical') {
      // No original to keep (missing, unreadable): never the only readable version thrown away (B45).
      if (canonicalState?.status !== 'record' || !canonicalState.record) throw new Error('Oryginału nie ma albo nie da się go odczytać – zachowaj kopię.')
      // adapted from ICTTJ src/main/datastore/store.ts @ bb2befa / 7c13af0 (assertResolvable)
      // The copy goes to the bin: never one a newer version wrote (B45 – this one would keep in the history only what it
      // can read of it, if anything); a broken copy may – nothing of it to keep. The card says the same
      // (`keepOriginalRefusal`). A copy unreadable now (B42) is no copy here: its file is a problem („zablokowany”), the
      // conflict gone from the views – `freshConflict` reads both files first, so such a decision is refused before this.
      const refusal = keepOriginalRefusal(conflict)
      if (refusal) throw new ReadOnlyError(refusal)
      const kept = await keepAside(copyState, (canonicalState.record as AnyRecord).id)
      try {
        await this.opts.trash(this.abs(conflict.copy.relPath))
      } catch (e) {
        // Nothing written, the copy still in the folder (R2 of G6, T706): its version stays in the history (B44) – taken
        // out again, a full history (40) would have lost its oldest version to it; the copy deleted in Explorer, as the
        // bin's word says, loses nothing then. Tried again: no second snapshot (`keepAside`).
        if (kept && e instanceof TrashRefusedError) throw new Error(`Wersja kopii została zachowana w historii wpisu. ${e.message}`, { cause: e })
        throw e
      }
      this.files.delete(conflict.copy.relPath)
      return false
    }
    if (!copyState?.record) throw new Error('Kopii nie da się odczytać – można zachować tylko oryginał.')
    if (merged !== undefined && !canonicalState?.record) throw new Error('Oryginału nie da się odczytać – scalić można tylko dwie czytelne wersje.')
    // A newer format is never written over, nor written by this version (B45).
    if (copyState.readOnly) throw new ReadOnlyError('Kopię zapisała nowsza wersja aplikacji – zaktualizuj aplikację, żeby ją zachować.')
    if (canonicalState?.readOnly || canonicalState?.problemKind === 'too-new') throw new ReadOnlyError('Oryginał zapisała nowsza wersja aplikacji – nie zostanie nadpisany; zaktualizuj aplikację.')
    // Merged: the original's id stays (a month's plan of another id – B46); the copy goes to the history too.
    const source = (merged !== undefined ? { ...(merged as AnyRecord), id: (canonicalState!.record as AnyRecord).id } : copyState.record) as AnyRecord
    // The kept version (newest updatedAt – written here now, N91: this computer's stamp, as every other write) at its
    // canonical path; built before anything is kept – a merged one the schema refuses leaves no version behind.
    let kept: AnyRecord | SettingsFile
    let keptPath: string
    let keptId: string
    if (conflict.kind === 'fi') {
      kept = SCHEMAS.fi.parse({ ...(source as unknown as SettingsFile), ...this.stampNow() })
      keptPath = SETTINGS_FILE
      keptId = kept.id
    } else {
      const kind = conflict.kind as Collection
      kept = (merged !== undefined ? SCHEMAS[kind].parse({ ...source, ...this.stampNow() }) : { ...source, ...this.stampNow() }) as AnyRecord
      keptPath = recordRelPath(kind, kept as unknown as Record<string, unknown>)
      keptId = kept.id
    }
    // Tried again after the bin's refusal (R2 of G6, T706): the original holds the chosen content already (its stamps
    // aside) – no version kept again, nothing written again; only the bin.
    const done = keptPath === conflict.canonical.relPath && canonicalState?.status === 'record' && sameContentAs(canonicalState.record, kept)
    if (!done) {
      // The original is overwritten – it goes to no bin: without its version in the history the decision is refused, as a
      // deletion is (B112, FOL-1); nothing written yet. A version kept before a refusal stays – tried again, it is the
      // newest one already (`keepAside`, no second snapshot).
      const refused = notKeptText('nic nie zostało zmienione')
      if (!(await keepAside(canonicalState, source.id, merged !== undefined ? 'merge' : 'discarded')) && canonicalState?.status === 'record' && canonicalState.record) throw new Error(refused)
      if (merged !== undefined && !(await keepAside(copyState, source.id, 'merge'))) throw new Error(refused)
      // A broken original is moved aside, never overwritten (B45).
      if (canonicalState?.status === 'problem') await this.setAsideProblem(canonicalState)
      if (conflict.kind === 'fi') {
        const fi = kept as SettingsFile
        await this.writeState(SETTINGS_FILE, 'fi', fi, serializeRecord('fi', fi))
        this.fi = fi
        settingsWritten = true
      } else await this.writeState(keptPath, conflict.kind, kept as AnyRecord, serializeRecord(conflict.kind, kept as AnyRecord))
    }
    // The bin after the write (R1 of G6, T706): before it, a write failing after the bin took the copy would leave the
    // version to keep only in the bin. A file the bin refuses stays in the folder (the conflict with it); the decision
    // stands and its change goes to the window with the bin's word (`ConflictBinError`), every other file still tried.
    // A flag, not the reason: a refusal with no reason (`undefined`) is a refusal all the same.
    let refused = false
    let refusal: unknown
    for (const side of [conflict.canonical, conflict.copy]) {
      if (side.relPath === keptPath) continue
      const state = this.files.get(side.relPath)
      if (!state) continue
      const sameRecord = (state.record as { id?: string } | null)?.id === keptId
      if (state.status !== 'record' || sameRecord) {
        try {
          await this.opts.trash(this.abs(side.relPath))
          this.files.delete(side.relPath)
        } catch (e) {
          if (!refused) refusal = e
          refused = true
        }
      }
    }
    if (refused) throw new ConflictBinError(settingsWritten, refusal)
    return settingsWritten
  }

  /**
   * A copy whose original is gone let go (D112 Q1 – review R1 of G2-4: a record removed on a computer, changed on the phone): the
   * removal stands. The copy's version goes to the history as a removal – the record stays among „Usunięte wpisy” with it
   * (restorable; `discarded` would hide it there) – or, its id still in the folder at another path (a date changed), as a version
   * let go; then the file to the bin. The removal keeps its kind (review R2 of G2-1, T646): taken back with its import ('undo')
   * or the import's own (`byImport`) stays so – never the user's deletion its row's key keeps out of the next import (T39) – and
   * the version is marked `fromCopy`: „Cofnij” of that deletion brings back the version it kept, never this one. The kind is the
   * newest removal's in the history, whatever came after it; no removal there yet (the other computer's history still on its
   * way) refuses it (review R3). Decided on the
   * versions the window showed (`asOf`, AP-27): the original back on the disk since refuses it. Never with the original there,
   * never the settings (the copy would be the only ones), never a copy unreadable or of a newer format (B45). No version in the
   * history – nothing let go (B112); the bin refusing – the version taken back (B9).
   */
  discardCopy(conflictId: string, asOf?: ConflictVersions): Promise<ChangeSet | null> {
    return this.writing(async () => {
      await this.freshConflict(conflictId, asOf)
      const views = this.buildViews()
      const conflict = views.conflicts.find((c) => c.id === conflictId)
      if (!conflict) throw new Error('Konflikt już nie istnieje (mógł zostać rozwiązany na innym komputerze).')
      if (conflict.type !== 'copy' || this.files.get(conflict.canonical.relPath)) throw new Error('Oryginał jest w folderze – wybierz wersję do zachowania.')
      if (conflict.kind === 'fi') throw new Error('Bez pliku ustawień ta kopia to jedyne ustawienia – zachowaj ją.')
      const copyState = this.files.get(conflict.copy.relPath)
      // The card's word (`copyKeptText`): a newer version's copy – read or not – first, then one that cannot be read.
      if (conflict.copy.readOnly) throw new ReadOnlyError(copyKeptText(conflict))
      if (!copyState?.record) throw new Error(copyKeptText(conflict) || 'Kopii nie da się odczytać – nie zostanie usunięta.')
      const kind = conflict.kind as Collection
      const record = copyState.record as AnyRecord
      let kept: string | null
      if (views.records[kind].has(record.id)) kept = await this.history.snapshot(kind, record, 'discarded')
      else {
        // The removal's kind from the history (R3): none there yet – the other computer's `.history` still on its way – refused,
        // never taken for the user's deletion (its row's key would keep the bank's row out of the next import – T39).
        const removal = await this.history.latestRemoval(kind, record.id)
        if (!removal) throw new Error('Historia usunięcia tego wpisu jeszcze nie dotarła (OneDrive może ją jeszcze pobierać) – kopia nie została usunięta, spróbuj za chwilę.')
        const byImport = removal.reason === 'delete' && removal.byImport === true
        kept = await this.history.snapshot(kind, record, removal.reason, { byImport, fromCopy: true })
      }
      if (!kept) throw new Error('Nie udało się odłożyć wersji do historii (folder .history niedostępny?) – kopia nie została usunięta. Spróbuj ponownie za chwilę.')
      try {
        await this.opts.trash(this.abs(conflict.copy.relPath))
      } catch (e) {
        await this.history.drop(kept)
        // The bin's refusal says itself what happened and what to do (M-7, T706) – never inside another sentence.
        if (e instanceof TrashRefusedError) throw e
        throw new Error(`Nie udało się przenieść kopii ${conflict.copy.relPath} do Kosza (zajęta przez inny program?) – spróbuj ponownie. ${plainError((e as Error).message)}`)
      }
      this.files.delete(conflict.copy.relPath)
      return this.diff(this.buildViews(), false)
    })
  }

  /**
   * The conflict copies holding exactly what their originals hold – only the save stamps differ (O2, T1030,
   * `sameContent`) – let go by themselves, as the original kept would: the copy's version to the history, its file to the
   * bin, the original not touched. Both files read again first; one changed since goes to the window instead. Never a copy
   * without its original, an unreadable file or a newer version's (B45). One that cannot be kept in the history or that
   * the bin refuses stays as an ordinary conflict. Done again, or on two computers at once: the copy is gone already.
   */
  discardSameCopies(): Promise<{ discarded: SameCopy[]; changes: ChangeSet[] }> {
    return this.writing(async () => {
      const discarded: SameCopy[] = []
      const changes: ChangeSet[] = []
      const beforeRefusal = () => {
        const local = this.diff(this.buildViews(), false)
        if (local) changes.push(local)
      }
      const same = (c: ConflictEntry): boolean =>
        c.type === 'copy' && [c.canonical, c.copy].every((s) => s.record != null && !s.error && !s.readOnly) && sameContent(c.canonical.record, c.copy.record)
      for (const seen of this.buildViews().conflicts.filter(same)) {
        try {
          await this.freshConflict(seen.id, { canonical: seen.canonical.mtimeMs, copy: seen.copy.mtimeMs }, { own: new Map(), beforeRefusal })
          const c = this.buildViews().conflicts.find((x) => x.id === seen.id)
          if (!c || !same(c)) continue
          const record = c.copy.record as AnyRecord
          if (!(await this.history.newestIs(c.kind, record)) && (await this.history.snapshot(c.kind, record, 'discarded')) == null) throw new Error(notKeptText('kopia o tej samej treści została w folderze'))
          await this.opts.trash(this.abs(c.copy.relPath))
          this.files.delete(c.copy.relPath)
          discarded.push({ kind: c.kind, id: String(record.id ?? 'fi'), at: this.opts.now(), by: this.opts.machineName })
          this.log?.('info', `konflikt: kopia o tej samej treści odłożona do Kosza (${c.copy.relPath})`)
        } catch (e) {
          if (e instanceof ConflictChangedError && e.change) changes.push(e.change)
          else this.log?.('warn', `konflikt: kopia o tej samej treści została (${seen.id}: ${(e as Error).message})`)
        }
      }
      const last = this.diff(this.buildViews(), false)
      if (last) changes.push(last)
      return { discarded, changes }
    })
  }

  /** A problem file or a conflict copy to the bin: the change from inside the queue, no rescan (W23). */
  trashFile(relPath: string): Promise<ChangeSet | null> {
    return this.writing(async () => {
      const s = this.files.get(relPath)
      if (!s || s.status === 'record') throw new Error('Można usuwać tylko pliki z listy problemów lub kopie konfliktów.')
      await this.opts.trash(this.abs(relPath))
      this.files.delete(relPath)
      return this.diff(this.buildViews(), false)
    })
  }

  // ---------------------------------------------------------------- history

  // The history's calls of the window (IPC) and of the phone's api: what they name is checked first (review M-1, T705) –
  // a kind, an id or a reason that is no plain one of the folder is refused with `HistoryRequestError` (a version's name
  // that is not a plain one is no version – `RecordHistory.read`).

  async historyList(kind: HistoryKind, id: string): Promise<HistoryEntry[]> {
    return this.history.list(historyKindOf(kind), historyIdOf(id))
  }

  async historyRead(kind: HistoryKind, id: string, file: string): Promise<unknown> {
    return this.history.read(historyKindOf(kind), historyIdOf(id), file)
  }

  async historyDeleted(collection: Collection): Promise<Array<HistoryEntry & { id: string; record: unknown }>> {
    const c = historyCollectionOf(collection)
    // The records there at one moment, under the lock; the history read outside it (W19) – no save waits for it.
    const existing = await this.mutex.run(async () => new Set(this.buildViews().records[c].keys()))
    return this.history.deleted(c, existing)
  }

  /** The newest deleted records of every collection (O4) – at most `limit` (1–100), only these read. */
  async historyRecentDeleted(limit: number): Promise<RecentDeleted> {
    const max = Number.isFinite(limit) ? Math.min(100, Math.max(1, Math.trunc(limit))) : 10
    const existing = await this.mutex.run(async () => {
      const { records } = this.buildViews()
      return Object.fromEntries(COLLECTIONS.map((c) => [c, new Set(records[c].keys())])) as unknown as Record<Collection, ReadonlySet<string>>
    })
    return this.history.recentDeleted(existing, max)
  }

  /** Keep a version that is dropped without ever being written (local edits discarded when merging). */
  async historyKeep(kind: HistoryKind, record: unknown, reason: HistoryReason): Promise<void> {
    const k = historyKindOf(kind)
    const why = historyReasonOf(reason)
    historyIdOf(record && typeof record === 'object' ? (record as { id?: unknown }).id : undefined)
    if (this.status().readOnly) return
    await this.history.snapshot(k, record as AnyRecord, why)
  }

  /**
   * Make a kept version current again: the current version (if any) is kept first, the old one is written with a
   * new updatedAt at its canonical path (a deleted record comes back).
   */
  async historyRestore(kind: HistoryKind, id: string, file: string): Promise<{ change: ChangeSet | null; fi: SettingsFile | null }> {
    historyKindOf(kind)
    historyIdOf(id)
    return this.writing(async () => {
      const old = await this.history.read(kind, id, file)
      if (!old) throw new Error('Tej wersji nie ma już w historii (mogła zostać usunięta na innym komputerze).')
      if (kind === 'fi') {
        const fi = await this.putSettings(old)
        // A broken fi.json moved aside by it: the window learns it (B107).
        return { change: this.diff(this.buildViews(), false), fi }
      }
      await this.putVersion(kind, id, old)
      return { change: this.diff(this.buildViews(), false), fi: null }
    })
  }

  private stampNow() {
    return { schemaVersion: SCHEMA_VERSION, updatedAt: this.opts.now(), updatedBy: this.opts.machineName }
  }

  /** Settings made current again (a version of the history, a backup's): the current ones kept first ('restore'). */
  private async putSettings(old: unknown): Promise<SettingsFile> {
    const fi = SCHEMAS.fi.parse({ ...this.inThisFormat('fi', old), ...this.stampNow() })
    const existing = this.files.get(SETTINGS_FILE)
    // A broken fi.json is moved aside, never overwritten (B107) – as a save of the settings does.
    if (existing?.status === 'problem') await this.setAsideProblem(existing)
    // The version on disk now (D-2) – another device's, not reported yet – is the one kept in the history.
    const current = existing?.status === 'record' ? (await this.keptVersion(existing, 'przywrócenie wstrzymane')).record : null
    // Never overwritten without its version in the history (FOL-1): „Poprzednia wersja jest w historii”.
    if (current && !(await this.history.snapshot('fi', current as SettingsFile, 'restore'))) throw new Error(notKeptText('ustawienia nie zostały przywrócone'))
    await this.writeState(SETTINGS_FILE, 'fi', fi, serializeRecord('fi', fi))
    this.fi = fi
    return fi
  }

  /**
   * A version to make current again (the history, a backup) in this app's format, as a read takes it (FOL-4): one a newer
   * version wrote is read-only – never written with this version's stamp (`NewerFileError`); an older one migrated first.
   */
  private inThisFormat(kind: FileKind, old: unknown): Record<string, unknown> {
    try {
      return migrateRaw(kind, old).data
    } catch (e) {
      if (e instanceof SchemaTooNewError) throw new NewerFileError(NEWER_VERSION_MESSAGE)
      throw new Error(`Tej wersji nie da się odtworzyć: ${plainError((e as Error).message)}`)
    }
  }

  /**
   * A version of a record made current (a version of the history, a backup's – F3): the current version (if any) is kept
   * first ('restore'), the old one written with a new updatedAt at its canonical path (a deleted record comes back).
   */
  private async putVersion(kind: Collection, id: string, old: unknown): Promise<void> {
    const parsed = SCHEMAS[kind].safeParse({ ...this.inThisFormat(kind, old), id, ...this.stampNow() })
    if (!parsed.success) throw new Error(`Tej wersji nie da się odtworzyć: ${parsed.error.issues[0]?.path.join('.')}: ${parsed.error.issues[0]?.message}`)
    const record = parsed.data as AnyRecord
    // An old file left by a date change goes first (D-6).
    await this.dropLeftovers(kind, id, 'przywrócenie wstrzymane')
    const existing = this.currentState(kind, id)
    if (existing?.readOnly) throw new NewerFileError()
    // The version on disk now (D-2) – another device's, not reported yet – is the one kept in the history.
    const kept = existing ? await this.keptVersion(existing, 'przywrócenie wstrzymane') : null
    const current = kept?.record ?? null
    const rel = recordRelPath(kind, record as unknown as Record<string, unknown>)
    const occupant = this.files.get(rel)
    if (occupant?.status === 'record' && (occupant.record as AnyRecord).id !== id) {
      throw new Error(`Plik ${rel} należy do innego wpisu (np. plan tego miesiąca już istnieje) – usuń go albo zmień datę.`)
    }
    if (occupant?.status === 'problem') await this.setAsideProblem(occupant)
    await this.keepDuplicate(occupant, existing, kind, id)
    // Never overwritten without its version in the history (FOL-1): „Poprzednia wersja jest w historii”.
    if (current && !(await this.history.snapshot(kind, current as AnyRecord, 'restore'))) throw new Error(notKeptText('wersja nie została przywrócona'))
    await this.writeState(rel, kind, record, serializeRecord(kind, record))
    if (existing && existing.relPath !== rel) {
      try {
        await this.removeOld(existing, kept?.hash)
      } catch (e) {
        // Written: the version is restored – never „not restored”, nor written again by a retry („Cofnij”, a backup's
        // records). The old file is remembered (D-6): the record's next write or deletion removes it first.
        this.log?.('warn', `restore: old file not removed ${existing.relPath}`, e)
      }
    }
  }

  /**
   * A backup against the folder (F3, D86): the records changed or deleted since it (the latest edited first, by
   * collection – the import's batches are bookkeeping, left out), those added since counted, the settings – compared
   * without the bookkeeping fields (`sameContentAs`).
   */
  compareBackup(data: BackupData): Promise<Omit<BackupPreview, 'path'>> {
    return this.mutex.run(async () => {
      const views = this.buildViews()
      const items: BackupDiffItem[] = []
      const added: BackupPreview['added'] = {}
      let total = 0
      for (const c of COLLECTIONS) {
        const current = views.records[c]
        const inBackup = new Set<string>()
        const found: Array<BackupDiffItem & { at: string }> = []
        for (const r of data.records[c]) {
          total++
          inBackup.add(r.id)
          if (c === 'imports') continue
          const now = current.get(r.id)?.record
          if (!now) found.push({ collection: c, id: r.id, change: 'deleted', backup: r, at: r.updatedAt })
          else if (!sameContentAs(now, r)) found.push({ collection: c, id: r.id, change: 'changed', backup: r, at: (now as AnyRecord).updatedAt })
        }
        found.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
        items.push(...found.map(({ at: _, ...item }) => item))
        if (c === 'imports') continue
        let since = 0
        for (const id of current.keys()) if (!inBackup.has(id)) since++
        if (since) added[c] = since
      }
      return { items, added, settings: { changed: !!data.fi && !!this.fi && !sameContentAs(this.fi, data.fi), backup: data.fi }, total, invalid: data.invalid.length, tooNew: data.tooNew }
    })
  }

  /**
   * Records of a backup made current again (F3): one by one as `historyRestore` does (each current version kept in the
   * history first), one change set; a record that cannot be written says why, the others are written.
   */
  restoreVersions(items: ReadonlyArray<{ kind: Collection; record: AnyRecord }>, fi: SettingsFile | null): Promise<{ change: ChangeSet | null; fi: SettingsFile | null; done: string[]; failed: Array<{ id: string; error: string }> }> {
    return this.writing(async () => {
      const done: string[] = []
      const failed: Array<{ id: string; error: string }> = []
      for (const { kind, record } of items) {
        try {
          await this.putVersion(kind, record.id, record)
          done.push(record.id)
        } catch (e) {
          failed.push({ id: record.id, error: (e as Error).message })
        }
      }
      // The settings go back to the caller (as `historyRestore`'s – adopted there, not a change set's); ones that cannot
      // be written say why, the records written stay in the change set.
      let written: SettingsFile | null = null
      if (fi)
        try {
          written = await this.putSettings(fi)
        } catch (e) {
          failed.push({ id: SETTINGS_FILE, error: (e as Error).message })
        }
      return { change: this.diff(this.buildViews(), false), fi: written, done, failed }
    })
  }

  /**
   * A ZIP of the data (`isDataFile`) as this store has it (W7): a record whose text written from memory is the file's
   * very bytes (the same hash) goes from memory – no file read, none scanned by the antivirus; any other file (a copy,
   * a problem, a record its parsing changed – an older or newer version wrote it, a hand edit) is read from the disk:
   * one gone meanwhile is left out, one that cannot be read (OneDrive) fails the backup – never a backup without it.
   * `history` – the export of the whole folder (N96) carries `.history/` too: restored from it, the versions of the
   * records and the deleted ones (T39) come with it; the daily backups stay without it (T20).
   */
  async zipData(outFile: string, opts: { history?: boolean } = {}): Promise<ZipResult> {
    // A backup into the folder's own `backups/` while the folder is gone (AP-1): none – never a new folder in its place.
    const within = this.within(outFile)
    if (within && !(await this.rootPresent())) throw new FolderUnavailableError()
    const states = await this.mutex.run(async () => [...this.files.values()].filter((s) => isDataFile(s.relPath)))
    states.sort((a, b) => (a.relPath < b.relPath ? -1 : a.relPath > b.relPath ? 1 : 0))
    const items = states.map((s): ZipSource => {
      const { relPath, kind, record, mtimeMs, hash } = s
      const disk = diskSource(this.abs(relPath), relPath)
      if (s.status !== 'record' || !record) return disk
      return {
        name: relPath,
        read: () => {
          const text = serializeRecord(kind, record)
          return sha1(text) === hash ? { data: Buffer.from(text, 'utf8'), mtime: new Date(mtimeMs) } : disk.read()
        }
      }
    })
    if (opts.history) {
      const rels = await walkFiles(this.root, join(this.root, HISTORY_DIR), (rel) => rel.includes('.tmp-'))
      for (const rel of rels.sort()) items.push(diskSource(this.abs(rel), rel))
    }
    return writeZipFile(outFile, items, within)
  }

  /** Snapshot of everything currently loaded (used after reconnecting the renderer). */
  snapshot(): Promise<Snapshot> {
    return this.mutex.run(async () => ({ ...this.snapshotFrom(this.buildViews()), loadMs: 0 }))
  }

  /** The writes queued so far are done (quitting waits for them – B43). */
  idle(): Promise<void> {
    return this.mutex.idle()
  }

  /** Directory of a file, for "show in folder". */
  dirOf(rel: string): string {
    return dirname(this.abs(rel))
  }
}
