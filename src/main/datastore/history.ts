// adapted from ICTTJ src/main/datastore/history.ts @ 84a8339
/**
 * Version history of records: before a record is overwritten or deleted, the version on disk is kept in
 * `.history/<kind>/<id>/<time>_<reason>_<rand>.json` (a dot folder: the folder scan, the watcher and the ZIP backups skip
 * it; cloud sync carries it, so every computer sees the same history). Edits are throttled (one snapshot per record
 * per 10 minutes of editing); a version written by another computer, a deletion, a restore and a merge are always kept.
 * The newest MAX_PER_RECORD snapshots of a record stay.
 */
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import type { HistoryEntry, HistoryReason } from '@shared/api'
import { deepEqual } from '@shared/merge'
import { COLLECTIONS, type Collection, type FileKind } from '@shared/paths'
import { plainError } from '@shared/plainError'
import { removeFile, withRetry, writeFileAtomic } from './atomic'
import { mapLimit } from './fsutil'

export const HISTORY_DIR = '.history'
/** Versions of the deleted records read at once (W19). */
const HISTORY_READS = 16
const EDIT_THROTTLE_MS = 10 * 60 * 1000
export const MAX_PER_RECORD = 40

interface SnapshotFile {
  savedAt: string
  savedBy: string
  reason: HistoryReason
  /** A deletion by the import itself (T331) – its file stays `_delete_`: an older version keeps its row's keys out. */
  byImport?: true
  /** A conflict copy's version let go after the deletion (T646): its reason, not its version – „Cofnij” skips it. */
  fromCopy?: true
  record: { id?: string; updatedAt?: string; updatedBy?: string | null } & Record<string, unknown>
}

/** A deleted record's last version (`RecordHistory.deleted`). */
type DeletedVersion = HistoryEntry & { id: string; record: SnapshotFile['record'] }

const safeId = (id: string) => id.replace(/[^0-9A-Za-z_-]/g, '')

/**
 * A history's call named with what is not the folder's (review M-1, T705): a kind that is no collection nor the settings
 * (`../transactions` – a path out of `.history/`), an id or a reason that is no plain name. Refused before any file is read
 * or written – the window's IPC and the phone's api call the history with what they were given.
 */
export class HistoryRequestError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'HistoryRequestError'
  }
}

const KINDS: ReadonlySet<unknown> = new Set<FileKind>([...COLLECTIONS, 'fi'])
const COLLECTION_SET: ReadonlySet<unknown> = new Set<Collection>(COLLECTIONS)
/** The letters `safeId` keeps: no dot, no slash – never a step out of the record's folder. */
const PLAIN_ID = /^[0-9A-Za-z_-]{1,64}$/
const VERSION_FILE = /^[0-9A-Za-z_.-]+\.json$/
const REASONS: Record<HistoryReason, true> = { edit: true, delete: true, restore: true, import: true, merge: true, discarded: true, undo: true }

const UNKNOWN_KIND = 'Odmowa: nieznany rodzaj wpisu w historii.'

/** A kind of the history from outside: a collection or the settings, else refused (M-1). */
export function historyKindOf(kind: unknown): FileKind {
  if (!KINDS.has(kind)) throw new HistoryRequestError(UNKNOWN_KIND)
  return kind as FileKind
}

/** A collection from outside (the deleted ones – the settings have none), else refused (M-1). */
export function historyCollectionOf(collection: unknown): Collection {
  if (!COLLECTION_SET.has(collection)) throw new HistoryRequestError(UNKNOWN_KIND)
  return collection as Collection
}

/** A record's id from outside: letters, digits, „_” and „-” only (a ULID, `fi`), else refused (M-1). */
export function historyIdOf(id: unknown): string {
  if (typeof id !== 'string' || !PLAIN_ID.test(id)) throw new HistoryRequestError('Odmowa: niepoprawny identyfikator wpisu w historii.')
  return id
}

/** Why a version is kept, from outside: one of the reasons, else refused – it is a part of the file's name (M-1). */
export function historyReasonOf(reason: unknown): HistoryReason {
  if (typeof reason !== 'string' || !Object.hasOwn(REASONS, reason)) throw new HistoryRequestError('Odmowa: nieznany powód wersji w historii.')
  return reason as HistoryReason
}

/**
 * A folder or a file of the history not there (never made, gone meanwhile) or no version (a folder named as one) – unlike
 * one there but not readable now (T674).
 */
const notThere = (e: unknown): boolean => {
  const code = (e as { code?: unknown } | null)?.code
  return code === 'ENOENT' || code === 'ENOTDIR' || code === 'EISDIR'
}
const fileStamp = (iso: string) => iso.replace(/[-:.]/g, '')

/**
 * A folder or a file of the history that is there but cannot be read now, even after a few tries (review I2-3, T674;
 * review R1 2–3): the deleted ones are not known. Its path within the data folder (`.history/…`, always with „/”) is
 * said – one that stays so can be found, repaired or removed; the system's reason in Polish (the window shows the text).
 */
export class HistoryUnreadableError extends Error {
  constructor(
    readonly relPath: string,
    folder: boolean,
    cause: unknown
  ) {
    super(`${plainError(cause instanceof Error ? cause.message : String(cause))}, ${folder ? 'folder' : 'plik'}: ${relPath}`, { cause })
    this.name = 'HistoryUnreadableError'
  }
}

export class RecordHistory {
  private lastSnapshot = new Map<string, number>()
  /** The last version of a deleted record by the name of its file (W19): read once, not at every file of an import. */
  private deletedRead = new Map<string, { file: string; entry: DeletedVersion }>()

  constructor(
    private readonly root: string,
    private readonly machineName: string,
    private readonly now: () => string,
    /** A version not kept (B112: the history folder not writable for a moment) – said in the log, never silent. */
    private readonly failed?: (e: unknown) => void
  ) {}

  /** A record's folder of versions; a kind not the folder's throws (M-1, T705) – every read and write of a record goes here. */
  private dir(kind: FileKind, id: string): string {
    return join(this.root, HISTORY_DIR, historyKindOf(kind), safeId(id))
  }

  /**
   * Keep `record` (the version about to be replaced or deleted). Never throws: a failed snapshot must not block
   * the save itself (it is reported to the log). Returns the file written (null = none: throttled or failed) – `drop`
   * takes it back (a delete the disk refused). `byImport` – a deletion by the import itself (T331); `fromCopy` – a conflict
   * copy's version let go after the record's deletion (T646).
   */
  async snapshot(kind: FileKind, record: SnapshotFile['record'], reason: HistoryReason, opts: { byImport?: boolean; fromCopy?: boolean } = {}): Promise<string | null> {
    try {
      const id = String(record.id ?? 'fi')
      const key = `${kind}/${id}`
      const nowIso = this.now()
      const nowMs = Date.parse(nowIso)
      const fromOther = record.updatedBy != null && record.updatedBy !== this.machineName
      if (reason === 'edit' && !fromOther) {
        const last = this.lastSnapshot.get(key)
        if (last != null && nowMs - last < EDIT_THROTTLE_MS) return null
      }
      const dir = this.dir(kind, id)
      const name = `${fileStamp(nowIso)}_${reason}_${randomBytes(2).toString('hex')}.json`
      const body: SnapshotFile = {
        savedAt: nowIso,
        savedBy: this.machineName,
        reason,
        ...(opts.byImport ? { byImport: true as const } : {}),
        ...(opts.fromCopy ? { fromCopy: true as const } : {}),
        record
      }
      const file = join(dir, name)
      // Never the data folder itself made for it (AP-1): a folder gone fails the version, as any write does.
      await writeFileAtomic(file, `${JSON.stringify(body, null, 2)}\n`, this.root)
      // Only a version written holds the next edits back (B112): a failed one is tried again at the next edit.
      this.lastSnapshot.set(key, nowMs)
      // The oldest versions over the limit go; a file that would not go now goes at a later snapshot.
      await this.prune(dir).catch(() => undefined)
      return file
    } catch (e) {
      this.failed?.(e)
      return null
    }
  }

  /** A version kept for an action that did not happen (a delete the disk refused, B9). */
  async drop(file: string | null): Promise<void> {
    if (file) await fs.rm(file, { force: true }).catch(() => undefined)
  }

  /**
   * The record's newest version holds exactly `record` (a conflict decided again after the bin's refusal – R2 of G6, T706):
   * kept already, no second snapshot of it. A history not readable now – false (the version kept again).
   */
  async newestIs(kind: FileKind, record: SnapshotFile['record']): Promise<boolean> {
    const dir = this.dir(kind, String(record.id ?? 'fi'))
    const last = (await this.files(dir)).at(-1)
    if (!last) return false
    const s = await this.readFile(dir, last)
    return s != null && deepEqual(s.record, record)
  }

  /**
   * The versions of a record by name, oldest first; a folder not there – none. `strictAs` (the list of the deleted, I2-3 –
   * T674) – the folder's path in the data folder: one that is there but cannot be read even after a few tries (a
   * passing lock of OneDrive or an antivirus – `withRetry`, review R1 2) throws with it – never „no versions”.
   */
  private async files(dir: string, strictAs?: string): Promise<string[]> {
    try {
      const names = strictAs == null ? await fs.readdir(dir) : await withRetry(() => fs.readdir(dir))
      return names.filter((n) => n.endsWith('.json') && !n.startsWith('.')).sort()
    } catch (e) {
      if (strictAs != null && !notThere(e)) throw new HistoryUnreadableError(strictAs, true, e)
      return []
    }
  }

  private async prune(dir: string): Promise<void> {
    const names = await this.files(dir)
    for (const name of names.slice(0, Math.max(0, names.length - MAX_PER_RECORD))) await removeFile(join(dir, name))
  }

  /**
   * A version; null – gone, or no version (not JSON – nothing a second read would change). `strictAs` (the list of the
   * deleted, T674) – the file's path in the data folder: one that is there but cannot be read even after a few tries
   * (OneDrive offline, a cloud-only file, no rights; review R1 2) throws with it.
   */
  private async readFile(dir: string, name: string, strictAs?: string): Promise<SnapshotFile | null> {
    let text: string
    try {
      text = strictAs == null ? await fs.readFile(join(dir, name), 'utf8') : await withRetry(() => fs.readFile(join(dir, name), 'utf8'))
    } catch (e) {
      if (strictAs != null && !notThere(e)) throw new HistoryUnreadableError(strictAs, false, e)
      return null
    }
    try {
      const parsed = JSON.parse(text) as SnapshotFile
      return parsed && typeof parsed === 'object' && parsed.record && typeof parsed.record === 'object' ? parsed : null
    } catch {
      return null
    }
  }

  private entryOf(name: string, s: SnapshotFile): HistoryEntry {
    return {
      file: name,
      savedAt: s.savedAt,
      savedBy: s.savedBy ?? null,
      reason: s.reason,
      ...(s.byImport === true ? { byImport: true } : {}),
      ...(s.fromCopy === true ? { fromCopy: true } : {}),
      updatedAt: typeof s.record.updatedAt === 'string' ? s.record.updatedAt : null,
      updatedBy: typeof s.record.updatedBy === 'string' ? s.record.updatedBy : null
    }
  }

  /** Versions of a record, newest first (unreadable files are skipped). */
  async list(kind: FileKind, id: string): Promise<HistoryEntry[]> {
    const dir = this.dir(kind, id)
    const out: HistoryEntry[] = []
    for (const name of (await this.files(dir)).reverse()) {
      const s = await this.readFile(dir, name)
      if (s) out.push(this.entryOf(name, s))
    }
    return out
  }

  /**
   * The newest readable removal of a record – a deletion or one taken back with its import ('delete' / 'undo'), null –
   * none (review R3 of G2-1, T646): a later version of another kind (an edit from a computer whose clock runs ahead) does
   * not hide it, and no removal is never taken for the user's own deletion.
   */
  async latestRemoval(kind: FileKind, id: string): Promise<HistoryEntry | null> {
    const dir = this.dir(kind, id)
    for (const name of (await this.files(dir)).reverse()) {
      if (!(name.includes('_delete_') || name.includes('_undo_'))) continue
      const s = await this.readFile(dir, name)
      if (s && (s.reason === 'delete' || s.reason === 'undo')) return this.entryOf(name, s)
    }
    return null
  }

  /** The stored record of one version; null when the file is gone or unreadable. */
  async read(kind: FileKind, id: string, file: string): Promise<SnapshotFile['record'] | null> {
    if (!VERSION_FILE.test(file)) return null
    return (await this.readFile(this.dir(kind, id), file))?.record ?? null
  }

  /**
   * Records of `kind` whose latest version is a deletion and that do not exist any more, newest first – also those taken
   * back with their import (reason 'undo', F4: their versions can be brought back; the import's own rows are not
   * blocked by them – T39). A folder or a last version that is there but cannot be read even after a few tries throws
   * `HistoryUnreadableError` with its path (review I2-3, T674; review R1 2–3): „none deleted” would let the import bring
   * the user's deleted rows of the bank back as new ones.
   */
  async deleted(kind: FileKind, existing: ReadonlySet<string>): Promise<DeletedVersion[]> {
    const base = join(this.root, HISTORY_DIR, historyKindOf(kind))
    const rel = `${HISTORY_DIR}/${kind}`
    let ids: string[]
    try {
      ids = await withRetry(() => fs.readdir(base))
    } catch (e) {
      // No history of the kind yet – nothing deleted.
      if (notThere(e)) return []
      throw new HistoryUnreadableError(rel, true, e)
    }
    // The first error gives the list up (review R1 2): the other readers start no more folders.
    const stop = new AbortController()
    // Several at once (W19): a file of the history on the second computer may come from the cloud first.
    const found = await mapLimit(
      ids.filter((id) => !existing.has(id)),
      HISTORY_READS,
      async (id) => {
        try {
          const dir = join(base, id)
          const last = (await this.files(dir, `${rel}/${id}`)).at(-1)
          if (!last || !(last.includes('_delete_') || last.includes('_undo_'))) return null
          // A file of the history never changes (a new version is a new file): the one read before is the same.
          const known = this.deletedRead.get(`${kind}/${id}`)
          if (known?.file === last) return known.entry
          const s = await this.readFile(dir, last, `${rel}/${id}/${last}`)
          if (!s) return null
          const entry: DeletedVersion = { ...this.entryOf(last, s), id, record: s.record }
          this.deletedRead.set(`${kind}/${id}`, { file: last, entry })
          return entry
        } catch (e) {
          stop.abort(e)
          throw e
        }
      },
      stop.signal
    )
    return found.filter((x) => x != null).sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1))
  }

  /**
   * The newest deleted records of all collections and how many there are (O4, D167) – for the list shown at once: the names
   * of the versions say which and when (`<time>_<reason>_…`), only the newest are read (a history on OneDrive may be large and
   * not on this disk yet). For showing only: a version that cannot be read now is skipped – counted, never an error; what
   * must know them all asks `deleted`. A kind's folder there but not listed throws, as in `deleted`.
   */
  async recentDeleted(existing: Readonly<Record<Collection, ReadonlySet<string>>>, limit: number): Promise<{ items: Array<DeletedVersion & { kind: Collection }>; total: number }> {
    const found: Array<{ kind: Collection; id: string; last: string }> = []
    for (const kind of COLLECTIONS) {
      const base = join(this.root, HISTORY_DIR, kind)
      let ids: string[]
      try {
        ids = await withRetry(() => fs.readdir(base))
      } catch (e) {
        if (notThere(e)) continue
        throw new HistoryUnreadableError(`${HISTORY_DIR}/${kind}`, true, e)
      }
      const lasts = await mapLimit(
        ids.filter((id) => !existing[kind].has(id)),
        HISTORY_READS,
        async (id) => ({ kind, id, last: (await this.files(join(base, id))).at(-1) ?? '' })
      )
      found.push(...lasts.filter((x) => x.last.includes('_delete_') || x.last.includes('_undo_')))
    }
    // A stamp of the name sorts as its time.
    found.sort((a, b) => (a.last < b.last ? 1 : a.last > b.last ? -1 : 0))
    const items: Array<DeletedVersion & { kind: Collection }> = []
    for (let i = 0; i < found.length && items.length < limit; i += limit) {
      const read = await mapLimit(found.slice(i, i + limit), HISTORY_READS, async ({ kind, id, last }) => {
        const known = this.deletedRead.get(`${kind}/${id}`)
        if (known?.file === last) return { ...known.entry, kind }
        const s = await this.readFile(join(this.root, HISTORY_DIR, kind, id), last)
        if (!s) return null
        const entry: DeletedVersion = { ...this.entryOf(last, s), id, record: s.record }
        this.deletedRead.set(`${kind}/${id}`, { file: last, entry })
        return { ...entry, kind }
      })
      items.push(...read.filter((x) => x != null))
    }
    return { items: items.slice(0, limit), total: found.length }
  }
}
