/**
 * The phone's sync with the data folder on OneDrive (T306, IP0.1, IP0.5): the changes of OneDrive come in (Graph's
 * delta), the changes made here go up (each with the version it replaces). The same file changed on a computer and
 * here before either saw the other's: OneDrive keeps the computer's version, the phone's goes beside it as a copy
 * (`…-telefon-<czas>.json`) – Synchronizacja on the computer shows both (nothing is lost, the choice is made there).
 *
 * 1.22.0 (adapted from RegulatedDay src/mobile/sync/engine.ts @ eb54cd3, its review of the phone): the mirror's IndexedDB
 * writes never stop the sync's work and never let the delta link run ahead of them (T570, T571); this phone's own upload
 * whose answer was lost is no other device's change (`base`, `sent` – T572); the ids of OneDrive Personal in either case,
 * a file without a download link, a file OneDrive refuses to give, the same item twice in a delta and a file moved out of
 * the folder without a word (the whole folder listed once a day) – T573.
 *
 * The review R1 of 1.22.0: every upload not confirmed is known (`sent` – a list, T572); a file OneDrive refuses in a push is
 * that file's failure, the other changes still go (`failed`); the folders a failed pull learned are learned again by the next
 * one; the time of the whole listing is kept in memory too; only the data files count as changes waiting (`pendingIn`).
 *
 * The review R2 of 1.22.0: no removal goes after an upload refused in the same push (a record moved here keeps its old path there);
 * an upload's 404 with the data folder itself gone stops the push (`RootGoneError`).
 *
 * The review R3 of 1.22.0: a push sends the changes first, the removals after them – none of a data file while a data file's upload
 * was refused in it (`held`; the phone's presence refused holds nothing back); an upload's 404 is that upload's refusal at once.
 *
 * 1.24.2 (the review of 1.24.0): an upload OneDrive took and answered 5xx, tried again by the client and refused, is this phone's
 * own (T637–T638); a copy made before 1.22.0 gets its hashes (`base` – T639); a record removed on a computer and changed here
 * stays removed, the change kept as a copy (D112 Q1, as RegulatedDay D885 – T640–T641). The settings (fi.json) gone from OneDrive
 * stay here and are never sent as a new file – the computer's new one is awaited, met as any change made at the same time; gone
 * for `SETTINGS_GONE_MS` – the sync stops with an error (review R2 of G2-4); known at the start too, gone no more once a new one is
 * laid here, the error carrying its pull's result and the new file's refusal (review R3 of G2-4).
 */
import { COLLECTIONS, SETTINGS_FILE, classifyCanonical, idFromPath, isIgnoredPath, kindOfDir } from '@shared/paths'
import { sha1Hex } from '../node/crypto'
import { FsError, type Vfs, type RemoteMeta, type StoredEntry } from '../vfs/vfs'
import { GraphError, idOf, isItemError, type DriveItem, type GraphClient } from './graph'
import type { FolderNode, SyncPersistence } from './state'

/** Where the data folder lives in the phone's mirror. */
export const MIRROR = '/fi'

export const absOf = (rel: string): string => `${MIRROR}/${rel}`
export const relOf = (abs: string): string | null => (abs.startsWith(`${MIRROR}/`) ? abs.slice(MIRROR.length + 1) : null)

/**
 * A record's deletion kept in the history (TEL-1): `.history/<collection>/<id>/<time>_delete_|_undo_<rand>.json` – the
 * versions `historyDeleted` reads (the last one of a record not there). A deletion made on a computer keeps its bank's row
 * out of an import on the phone too (T39 – „Dodaj ze zrzutu ekranu”, D118 (7)), as the phone's own deletions go up to it.
 */
export function deletionKept(rel: string): boolean {
  const parts = rel.split('/')
  if (parts.length !== 4 || parts[0] !== '.history' || !(COLLECTIONS as readonly string[]).includes(parts[1]!)) return false
  const [, , id, name] = parts as [string, string, string, string]
  return !id.startsWith('.') && !name.startsWith('.') && name.endsWith('.json') && (name.includes('_delete_') || name.includes('_undo_'))
}

/** Where a record's versions are kept (`deletionKept`); its id from its file's name, a month's from its content. */
function historyDirOf(rel: string, data: Uint8Array | null): string | null {
  let id = idFromPath(rel)
  try {
    if (!id && data) id = (JSON.parse(new TextDecoder().decode(data)) as { id?: string }).id ?? null
  } catch {
    /* no record – no versions */
  }
  return id ? `.history/${kindOfDir(rel)}/${id}` : null
}

/**
 * The files the phone keeps a copy of: the data folder's records and settings, the computers' presence and the records'
 * deletions kept in the history (`deletionKept`) – not the rest of the history of versions (each device keeps its own
 * reading of it), not the backups, no temp files.
 */
export function mirrored(rel: string): boolean {
  if (!rel.toLowerCase().endsWith('.json') || rel.includes('.tmp-')) return false
  const parts = rel.split('/')
  const top = parts[0]!
  if (top === '.history') return deletionKept(rel)
  if (top === 'backups') return false
  if (top.startsWith('.') && top !== '.presence') return false
  return parts.slice(1).every((p) => !p.startsWith('.'))
}

/** A record or the settings (a conflict there is kept as a copy); presence and history are the phone's own. */
const isDataFile = (rel: string): boolean => !isIgnoredPath(rel) && kindOfDir(rel) != null

/** The hash of a content in step with OneDrive (`StoredEntry.base`, T572): kept for records and the settings only. */
const baseOf = (rel: string, bytes: Uint8Array): string | null => (isDataFile(rel) ? sha1Hex(bytes) : null)

/**
 * The most uploads not confirmed a file keeps (T572): two changes sent while the answers were lost (offline, the app suspended)
 * are each this phone's own; past this many the oldest goes (its version there, if it landed, would be taken for a computer's –
 * a copy beside it, nothing lost).
 */
export const MAX_SENT = 8

/**
 * A removal made here on its way, among the uploads not confirmed (p1): its answer lost and the file written here again
 * („Cofnij” of a payment, then another click – the same id), the file gone there was removed by this phone, no other device
 * (`dropRemote`) – once `settleUnanswered` has checked it.
 */
const REMOVAL = 'removal'

/** The uploads of a file not confirmed (a single hash of a build before the list – as a list of it). */
function sentOf(e: StoredEntry | undefined): readonly string[] {
  const sent = e?.sent as readonly string[] | string | null | undefined
  return Array.isArray(sent) ? sent : typeof sent === 'string' ? [sent] : []
}

/**
 * The changes made here not on OneDrive yet – of the data files only (records, the settings): the phone's presence and other
 * files of its own go up too, but signing out loses nothing of the user's with them (`.presence/` – review R1).
 */
export function pendingIn(vfs: Vfs): number {
  return vfs.dirtyEntries().filter((e) => {
    const rel = relOf(e.path)
    return rel != null && isDataFile(rel)
  }).length
}

/**
 * fi.json here with no item there (T640 – review R2 of G2-4): gone from OneDrive, kept here (`dropRemote`), waiting for the
 * computer's new file – never sent as a new one (the phone never makes fi.json: it comes from OneDrive at the first copy). Another
 * folder chosen meanwhile says so (review R3 of G2-4 – `unsentText`): its change, or every change once it is gone too long, waits for it.
 */
export function settingsWaitingIn(vfs: Vfs): boolean {
  const e = vfs.get(absOf(SETTINGS_FILE))
  return e?.data != null && e.meta == null
}

/**
 * OneDrive's version of a record with a change made here (or removed here) is no other device's change (T572): the same item
 * with the content the change was made on (`base`) or one of this phone's own uploads whose answers were lost (`sent`) – a
 * record made here, no item known yet (its first upload landed, the answer lost): a content it sent. The settings (`fi.json`)
 * whatever the item (T640 – review R2 of G2-4): a computer writes them by replacing the file – a new item there, the old one
 * seen gone for a moment (`dropRemote`); the content the change was made on is no other device's change in either. The hash
 * when it is so.
 */
function ownVersion(rel: string, e: StoredEntry, meta: RemoteMeta, bytes: Uint8Array): string | null {
  if (!isDataFile(rel)) return null
  const known = rel === SETTINGS_FILE ? [e.base, ...sentOf(e)] : e.meta ? (e.meta.id === meta.id ? [e.base, ...sentOf(e)] : []) : [...sentOf(e)]
  if (!known.some((h) => h != null)) return null
  const hash = sha1Hex(bytes)
  return known.includes(hash) ? hash : null
}

const stampOf = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i])

const metaOf = (item: DriveItem): RemoteMeta => ({ id: item.id, eTag: item.eTag ?? '', cTag: item.cTag ?? null })

/**
 * A version tag in the form it is compared in (T573): OneDrive Personal's tag is `a` + base64 of `<id>.<version>` – the id
 * given in one case or the other changes the whole base64; decoded, its id in `idOf`'s form. A tag of a GUID: its case means
 * nothing. Other tags as they came.
 */
export function tagKey(tag: string): string {
  if (/^"?(c:)?\{[0-9a-f-]+\},\d+"?$/i.test(tag)) return tag.toLowerCase()
  const m = /^"?a([A-Za-z0-9+/_-]+=*)"?$/.exec(tag)
  if (!m) return tag
  try {
    const text = atob(m[1]!.replace(/-/g, '+').replace(/_/g, '/'))
    // The cTag's text has a prefix (`t:<id>.<ticks>`): the id after it.
    const v = /^([a-z]:)?(.+)\.(\d+)$/i.exec(text)
    return v && v[2]!.includes('!') ? `a:${(v[1] ?? '').toLowerCase()}${idOf(v[2]!)}.${v[3]}` : tag
  } catch {
    return tag
  }
}

/** Two version tags of one item (`tagKey`). */
export const sameTag = (a: string | undefined | null, b: string | undefined | null): boolean => a === b || (a != null && b != null && tagKey(a) === tagKey(b))

/** The same content as known (cTag – a rename changes only the eTag). */
const sameVersion = (meta: RemoteMeta, item: DriveItem): boolean => (item.cTag && meta.cTag ? sameTag(item.cTag, meta.cTag) : sameTag(item.eTag, meta.eTag))

/** The same item more than once in one delta (Graph: „use the last occurrence”): each once, in the order of its last. */
function lastOccurrences(items: readonly DriveItem[]): DriveItem[] {
  const last = new Map<string, DriveItem>()
  for (const it of items) {
    last.delete(it.id)
    last.set(it.id, it)
  }
  return [...last.values()]
}

/**
 * The IndexedDB write of the sync's change of the mirror (memory has it at once – `Vfs`): its failure never stops the sync's
 * work – the other changes still go up, a conflict keeps its copy (T570); the pull's or the push's end (`Vfs.flushed`) says
 * it, the write goes again with the next one (T571). A failure of the file system itself (no such folder) is no storage's.
 */
const memoryFirst = (write: Promise<void>): Promise<void> =>
  write.catch((e: unknown) => {
    if (e instanceof FsError) throw e
  })

/** The files whose download OneDrive refused (`RetryDownload[]`): asked for again in the next pull (T573). */
const RETRY_KEY = 'retryDownloads'

/** When the folder was last listed whole (ISO, the phone's clock – T573). */
const FULL_KEY = 'lastFull'

/** The version of the mirror's rules (`mirrored`) the state was pulled with (none – 1, before 1.28.0). */
export const MIRROR_RULES_KEY = 'mirrorRules'
/**
 * The mirror's rules now: 2 – the records' deletions of `.history/` too (TEL-1). Wider rules than the state's: the next pull
 * lists the folder whole once (`widenMirror`) – the delta link passed the files the narrower rules left out.
 */
export const MIRROR_RULES = 2

/**
 * The longest time between two listings of the whole folder (T573): the delta of OneDrive Personal says nothing of a file
 * moved out of the folder – the whole list does (what it lacks is gone there).
 */
export const FULL_EVERY_MS = 24 * 3_600_000

/**
 * How long fi.json may be missing on OneDrive before the sync stops with an error (T640 – review R2 of G2-4): a computer writes it
 * by replacing it – the phone may see the old file gone and the new one not there yet. Counted from the first pull that found it
 * gone (`GONE_KEY`); a pull begun this long after it that still finds none fails, and so does every push.
 */
export const SETTINGS_GONE_MS = 10 * 60_000

/** When the phone first found fi.json gone from OneDrive (ISO, the phone's clock – `SETTINGS_GONE_MS`). */
const GONE_KEY = 'settingsGone'

interface RetryDownload {
  /** The OneDrive item. */
  id: string
  /** Its path when refused (what the user reads). */
  rel: string
}

/** A file of the folder OneDrive refused to give in a pull (asked for again in the next one). */
export interface FailedFile {
  rel: string
  message: string
}

/** What the user reads of a file OneDrive refused to give (Graph's own text is English). */
function fileErrorText(e: GraphError): string {
  if (e.code === 'noDownloadUrl') return 'OneDrive nie podał treści pliku'
  if (e.status === 403) return 'OneDrive odmówił dostępu'
  if (e.status === 423) return 'plik zablokowany na OneDrive'
  if (e.status === 404) return 'brak folderu albo pliku na OneDrive'
  return `OneDrive odpowiedział błędem ${e.status}`
}

export class RootGoneError extends Error {
  constructor() {
    super('Folderu danych nie ma już na OneDrive (usunięty albo przeniesiony do Kosza). Wybierz folder ponownie w ustawieniach telefonu.')
    this.name = 'RootGoneError'
  }
}

/**
 * fi.json gone from OneDrive for `SETTINGS_GONE_MS` and none written there since (T640 – review R2 of G2-4): the phone keeps its
 * settings and sends nothing – a new fi.json from it would meet the computer's own (the folder's settings are the computer's to
 * write again). A new fi.json there that OneDrive refuses to give (`refused` – review R3 of G2-4): its reason, not „none there”.
 */
export class SettingsGoneError extends Error {
  /** The new fi.json OneDrive refused to give (`retryDownloads`, asked for again in the next pull). */
  readonly refused: FailedFile | null
  /** The pull that failed with it – everything of it written first (review R3 of G2-4): its copies and its files not fetched. */
  readonly pulled: PullResult | null

  constructor(refused: FailedFile | null = null, pulled: PullResult | null = null) {
    super(
      refused
        ? `Nie udało się pobrać pliku ustawień fi.json: ${refused.message} – telefon nic nie wysyła, dopóki go nie pobierze (spróbuje ponownie sam). Jeśli to nie minie, otwórz Financial Intel na komputerze z tym folderem danych.`
        : 'Na OneDrive nie ma pliku ustawień fi.json – telefon nic nie wysyła, dopóki komputer go nie zapisze. Otwórz Financial Intel na komputerze z tym folderem danych.'
    )
    this.name = 'SettingsGoneError'
    this.refused = refused
    this.pulled = pulled
  }
}

export interface PullResult {
  /** Paths written or removed here (relative to the data folder). */
  changed: string[]
  /** Copies made of this phone's changes that met the computer's – its change or its removal (D112 Q1). */
  copies: string[]
  /** Files OneDrive refused to give (the rest came; they are asked for again in the next pull – T573). */
  failed: FailedFile[]
}

export interface PushResult {
  sent: number
  copies: string[]
  /** Changes OneDrive refused (locked, no access, its version not given…): they stay to be sent, the rest went (review R1). */
  failed: FailedFile[]
  /** Removals of data files held back for the next run – a data file's upload was refused in this push (review R3). */
  held: number
}

export interface EngineDeps {
  vfs: Vfs
  graph: GraphClient
  state: SyncPersistence
  /** The data folder's OneDrive item. */
  rootId: string
  /**
   * Files written by the sync in the data store's turn (`DataStore.applyExternal` while a folder is open): `write`
   * changes the mirror, then the store reads those paths as a change from outside.
   */
  apply?: (relPaths: string[], write: () => Promise<void>) => Promise<void>
  now?: () => Date
  /** Downloads at once. */
  parallel?: number
}

const BATCH = 50

export class SyncEngine {
  private readonly folders = new Map<string, FolderNode>()
  /** File item id → its path (from the mirror's marks and the pulls). */
  private readonly byId = new Map<string, string>()
  private paths = new Map<string, string | null>()
  private readonly now: () => Date
  private readonly parallel: number
  /** The data folder's item, in the form of `idOf` (T573). */
  private readonly rootId: string
  /**
   * When this engine last listed the whole folder (ms, the phone's clock): kept in memory too – a pull whose files the phone's
   * storage refuses never saves it, and the next one would list the whole folder again every 30 s (review R1).
   */
  private fullAt: number | null = null
  /**
   * A pull found fi.json gone from OneDrive for `SETTINGS_GONE_MS` (`SettingsGoneError`): no push sends anything till a pull finds
   * it there again (T640 – review R2 of G2-4). Read at the start too (`init` – review R3: the background's push goes before any pull).
   */
  private settingsLost = false
  /** The new fi.json OneDrive refused to give in the pull that found it gone too long (`SettingsGoneError.refused` – review R3). */
  private settingsRefused: FailedFile | null = null

  constructor(private readonly d: EngineDeps) {
    this.now = d.now ?? (() => new Date())
    this.parallel = d.parallel ?? 8
    this.rootId = idOf(d.rootId)
  }

  async init(): Promise<void> {
    // fi.json gone too long before the app started (review R3 of G2-4): the first push – the background's, before any pull – sends
    // nothing either. The same rule as the pull's (`settingsCheck`); read first – a start failing after it (the phone's storage, its
    // changes sent all the same – `sendsUnready`) knows it too.
    const since = Date.parse((await this.d.state.get<string>(GONE_KEY)) ?? '')
    const now = this.now().getTime()
    this.settingsLost = this.settingsWaiting() && Number.isFinite(since) && since <= now && now - since >= SETTINGS_GONE_MS
    this.settingsRefused = null
    await this.normalizeIds()
    await this.widenMirror()
    this.folders.clear()
    for (const f of await this.d.state.loadFolders()) this.folders.set(f.id, f)
    this.byId.clear()
    for (const e of this.d.vfs.entriesUnder(MIRROR)) {
      const rel = relOf(e.path)
      if (rel && e.meta) this.byId.set(e.meta.id, rel)
      // A copy made before 1.22.0 kept no hash of the content (T639 – review of 1.24.0 S-7): without it a version there whose tag
      // alone changed (a rename there and back) was another device's – a removal made here came back, a change became a copy. A
      // record or the settings in step with OneDrive (no change here) has OneDrive's content: its hash is the base. Once (memory
      // at once; its IndexedDB write goes with the next ones, the run's `flushed` waits for it); a change made before the update
      // keeps none (its base is OneDrive's content, not known here).
      if (rel && e.meta && e.dirty === 0 && e.data && e.base == null && isDataFile(rel)) void memoryFirst(this.d.vfs.setBase(e.path, sha1Hex(e.data))).catch(() => undefined)
    }
    this.paths.clear()
  }

  /**
   * The state kept by an earlier version with ids as they came (T573): brought to `idOf`'s form – the folders (a twin kept
   * already in the new form wins), the marks of the mirror's files, the downloads to try again. First of all the delta link
   * goes: the changes the old form could not place were passed by it – the next pull lists the folder whole.
   */
  private async normalizeIds(): Promise<void> {
    const folders = await this.d.state.loadFolders()
    const isStale = (f: FolderNode) => f.id !== idOf(f.id) || (f.parentId != null && f.parentId !== idOf(f.parentId))
    const stale = folders.filter(isStale)
    const metas = this.d.vfs.entriesUnder(MIRROR).filter((e) => e.meta && e.meta.id !== idOf(e.meta.id))
    const retry = (await this.d.state.get<RetryDownload[]>(RETRY_KEY)) ?? []
    const staleRetry = retry.some((r) => r.id !== idOf(r.id))
    if (!stale.length && !metas.length && !staleRetry) return
    await this.d.state.set('deltaLink', undefined)
    const current = new Set(folders.filter((f) => !isStale(f)).map((f) => f.id))
    if (stale.length)
      await this.d.state.saveFolders(
        stale.filter((f) => !current.has(idOf(f.id))).map((f) => ({ ...f, id: idOf(f.id), parentId: f.parentId == null ? null : idOf(f.parentId) })),
        stale.filter((f) => f.id !== idOf(f.id)).map((f) => f.id)
      )
    // The marks in memory all at once, kept in one IndexedDB write (review R1): a refusal never leaves some of them in the old
    // form; one write that failed goes again in `flushed` – still refused, the start of the sync fails with the storage's words
    // (the next run reads the state again; the marks are right in memory by then).
    if (metas.length) {
      await Promise.all(metas.map((e) => memoryFirst(this.d.vfs.setMeta(e.path, { ...e.meta!, id: idOf(e.meta!.id) }))))
      await this.d.vfs.flushed()
    }
    if (staleRetry)
      await this.d.state.set(
        RETRY_KEY,
        retry.map((r) => ({ ...r, id: idOf(r.id) }))
      )
  }

  /**
   * The state pulled with narrower rules of the mirror (`MIRROR_RULES_KEY` – TEL-1: a phone set up before the records'
   * deletions of `.history/` came): the delta link and the time of the whole list go, so the next pull lists the folder whole
   * and brings what the delta passed before (a computer's deletions of long ago); then the rules are written – a pull failing
   * meanwhile has no link either, the next one lists it whole again.
   */
  private async widenMirror(): Promise<void> {
    const kept = (await this.d.state.get<number>(MIRROR_RULES_KEY)) ?? 1
    if (kept >= MIRROR_RULES) return
    await this.d.state.set('deltaLink', undefined)
    await this.d.state.set(FULL_KEY, undefined)
    this.fullAt = null
    await this.d.state.set(MIRROR_RULES_KEY, MIRROR_RULES)
  }

  /** The changes made here still to go up – the data files' (`pendingIn`). */
  pending(): number {
    return pendingIn(this.d.vfs)
  }

  /** fi.json waiting for the computer's new file (`settingsWaitingIn`). */
  private settingsWaiting(): boolean {
    return settingsWaitingIn(this.d.vfs)
  }

  /**
   * The end of a pull begun at `started` (`pulled` – what it did): fi.json waiting since a pull `SETTINGS_GONE_MS` before it – the
   * sync stops with an error (`SettingsGoneError`, every push too) till a pull finds it there (T640 – review R2 of G2-4). The time of
   * the first pull that found it gone is kept (a start of the app counts it on); a clock turned back counts it from now. The error
   * carries the pull's result (review R3 – its copies, its files not fetched) and the new fi.json's refusal, when OneDrive refused it.
   */
  private async settingsCheck(started: number, pulled: PullResult): Promise<void> {
    const kept = (await this.d.state.get<string>(GONE_KEY)) ?? null
    this.settingsRefused = null
    if (!this.settingsWaiting()) {
      this.settingsLost = false
      if (kept != null) await this.d.state.set(GONE_KEY, undefined)
      return
    }
    const since = Date.parse(kept ?? '')
    if (!Number.isFinite(since) || since > started) {
      this.settingsLost = false
      await this.d.state.set(GONE_KEY, new Date(started).toISOString())
      return
    }
    this.settingsLost = started - since >= SETTINGS_GONE_MS
    if (!this.settingsLost) return
    this.settingsRefused = pulled.failed.find((f) => f.rel === SETTINGS_FILE) ?? null
    throw new SettingsGoneError(this.settingsRefused, pulled)
  }

  /**
   * fi.json laid here with its item there (`takeRemote`): no longer gone – the block and the time it went missing go at once
   * (review R3 of G2-4), not only at the end of the pull: a pull failing after it would leave them for the next short absence (a
   * computer replacing the file again) – an error at once. The state refusing: the end of a pull clears it again (`settingsCheck`).
   */
  private async settingsFound(): Promise<void> {
    this.settingsLost = false
    this.settingsRefused = null
    try {
      if ((await this.d.state.get<string>(GONE_KEY)) != null) await this.d.state.set(GONE_KEY, undefined)
    } catch {
      /* the end of the next pull clears it */
    }
  }

  private write(rels: string[], fn: () => Promise<void>): Promise<void> {
    return this.d.apply ? this.d.apply(rels, fn) : fn()
  }

  private folderPath(id: string | undefined): string | null {
    if (!id) return null
    if (id === this.rootId) return ''
    const known = this.paths.get(id)
    if (known !== undefined) return known
    const f = this.folders.get(id)
    let out: string | null = null
    if (f && f.parentId) {
      const parent = this.folderPath(f.parentId)
      out = parent == null ? null : parent ? `${parent}/${f.name}` : f.name
    }
    this.paths.set(id, out)
    return out
  }

  private filePath(item: DriveItem): string | null {
    const dir = this.folderPath(item.parentReference?.id)
    if (dir == null || !item.name) return null
    return dir ? `${dir}/${item.name}` : item.name
  }

  /** A copy of this phone's version beside the computer's: a name no file has. */
  private copyPath(rel: string): string {
    const stem = rel.replace(/\.json$/i, '')
    let name = `${stem}-telefon-${stampOf(this.now())}.json`
    for (let n = 2; this.d.vfs.get(absOf(name)); n++) name = `${stem}-telefon-${stampOf(this.now())}-${n}.json`
    return name
  }

  /**
   * OneDrive's version of a file taken here. A change made here and not sent yet: the same content – only the mark goes;
   * a record's version that is the content the change (or removal) was made on or this phone's own upload whose answer was
   * lost (`base`, `sent` – T572) – only its item learned, the change goes over it; another one – this phone's version is kept
   * as a copy (a record or the settings) and OneDrive's becomes the file. The copy and OneDrive's version are laid in memory in
   * one turn, their IndexedDB writes awaited after: a change of the file made while a write waits stays a change made here.
   * fi.json laid: no longer gone (`settingsFound` – review R3 of G2-4).
   */
  private async takeRemote(rel: string, bytes: Uint8Array, meta: RemoteMeta, copies: string[]): Promise<void> {
    await this.layRemote(rel, bytes, meta, copies)
    if (rel === SETTINGS_FILE) await this.settingsFound()
  }

  private async layRemote(rel: string, bytes: Uint8Array, meta: RemoteMeta, copies: string[]): Promise<void> {
    const abs = absOf(rel)
    const e = this.d.vfs.get(abs)
    // Another item had this path (replaced on OneDrive by a new one): the old id no longer leads here.
    if (e?.meta && e.meta.id !== meta.id && this.byId.get(e.meta.id) === rel) this.byId.delete(e.meta.id)
    if (e && e.dirty > 0) {
      if (e.data && sameBytes(e.data, bytes)) {
        this.byId.set(meta.id, rel)
        await memoryFirst(this.d.vfs.markSynced(abs, e.dirty, meta, baseOf(rel, bytes)))
        return
      }
      const own = ownVersion(rel, e, meta, bytes)
      if (own) {
        this.byId.set(meta.id, rel)
        await memoryFirst(this.d.vfs.rebase(abs, meta, own))
        return
      }
      // The settings saved here as they were (their content the one they were taken with – `base`): no change of the user's –
      // OneDrive's version taken, no copy (T640 – review R2 of G2-4: a computer's new fi.json after the old one was seen gone).
      const unchanged = rel === SETTINGS_FILE && e.data != null && e.base != null && sha1Hex(e.data) === e.base
      if (e.data && isDataFile(rel) && !unchanged) {
        const copy = this.copyPath(rel)
        const kept = this.d.vfs.writeFile(absOf(copy), e.data)
        copies.push(copy)
        const taken = this.d.vfs.applyRemote(abs, bytes, meta, baseOf(rel, bytes))
        this.byId.set(meta.id, rel)
        await memoryFirst(Promise.all([kept, taken]).then(() => undefined))
        return
      }
    }
    this.byId.set(meta.id, rel)
    await memoryFirst(this.d.vfs.applyRemote(abs, bytes, meta, baseOf(rel, bytes)))
  }

  /**
   * A file gone from OneDrive: gone here too. A record or the settings changed here since (D112 Q1, T640 – review of 1.24.0 Z-1,
   * as RegulatedDay D885): the removal stands – this phone's version is kept as a copy beside it (`…-telefon-<czas>.json`, in
   * `copies`), Synchronizacja on the computer shows it (its original missing) and the choice is made there; the record never goes
   * up again unseen (a removed duplicate would count again). A change whose content is the version it was made on (`base` –
   * saved as it was) is none: no copy. The phone's own files (presence) changed here go up again as new files.
   *
   * The settings (`fi.json` – review R1 and R2 of G2-4, T640) never go a record's way and never go up as a new file: a computer
   * writes them by replacing the file (the old item removed, a new one made) – the phone may see the removal alone, and a new
   * fi.json from it would meet the computer's own (a conflict on the computer, its settings lost). Changed here or not, they stay
   * in the mirror (a start offline has them) with no item there (`settingsWaiting`) and their `base`: the push never sends them;
   * the computer's new file meets a change made here as any change made at the same time (`takeRemote` – a copy only when the
   * phone's content is neither the base nor the computer's); gone for `SETTINGS_GONE_MS` – the sync stops with an error.
   */
  private async dropRemote(rel: string, copies: string[]): Promise<void> {
    const abs = absOf(rel)
    const e = this.d.vfs.get(abs)
    if (!e) return
    if (rel === SETTINGS_FILE && e.data) {
      if (e.meta && this.byId.get(e.meta.id) === rel) this.byId.delete(e.meta.id)
      if (e.meta) await memoryFirst(this.d.vfs.setMeta(abs, null))
      return
    }
    // The phone's own file, or a record it removed there itself (`REMOVAL`) and has again: it goes up as a new one.
    if (e.dirty > 0 && e.data && (!isDataFile(rel) || sentOf(e).includes(REMOVAL))) {
      if (e.meta) this.byId.delete(e.meta.id)
      this.markRemoval(rel, false)
      return memoryFirst(this.d.vfs.setMeta(abs, null))
    }
    if (e.dirty > 0 && e.data && sha1Hex(e.data) !== e.base) {
      const copy = this.copyPath(rel)
      const kept = this.d.vfs.writeFile(absOf(copy), e.data)
      // The copy in memory before the record goes (one refused – the record stays changed here, the run fails with it).
      if (!this.d.vfs.get(absOf(copy))) return memoryFirst(kept)
      copies.push(copy)
      if (e.meta) this.byId.delete(e.meta.id)
      // Laid in one turn, the IndexedDB writes awaited after (RD P-10, as `takeRemote`).
      await memoryFirst(Promise.all([kept, this.d.vfs.applyRemote(abs, null, null)]).then(() => undefined))
      return
    }
    if (e.meta) this.byId.delete(e.meta.id)
    await memoryFirst(this.d.vfs.applyRemote(abs, null, null))
  }

  /**
   * The changes of OneDrive since the last pull (everything the first time, and once a day – T573), each file read as it is
   * there now. A file OneDrive refuses to give is reported (`failed`) and asked for again in the next pull; nothing of it is
   * taken for removed.
   */
  async pull(progress?: (done: number, total: number) => void): Promise<PullResult> {
    const known = new Map(this.folders)
    const kept = { folders: false }
    try {
      return await this.pullAll(kept, progress)
    } catch (e) {
      // The folders this pull learned and never kept (it failed before them – T571): forgotten here too. The next pull lists them
      // again from the same delta link and keeps them; known only in memory, they would never be kept (review R1).
      if (!kept.folders) {
        this.folders.clear()
        for (const [id, f] of known) this.folders.set(id, f)
        this.paths = new Map()
      }
      throw e
    }
  }

  private async pullAll(kept: { folders: boolean }, progress?: (done: number, total: number) => void): Promise<PullResult> {
    const started = this.now().getTime()
    const saved = (await this.d.state.get<string>('deltaLink')) ?? null
    const keptFull = Date.parse((await this.d.state.get<string>(FULL_KEY)) ?? '')
    const lastFull = Math.max(Number.isFinite(keptFull) ? keptFull : -Infinity, this.fullAt ?? -Infinity)
    const due = !Number.isFinite(lastFull) || Math.abs(this.now().getTime() - lastFull) >= FULL_EVERY_MS
    let link = due ? null : saved
    let full = !link
    const listed: DriveItem[] = []
    let deltaLink: string | null = null
    for (;;) {
      let page
      try {
        page = await this.d.graph.delta(this.rootId, link)
      } catch (e) {
        // The link too old (410 resyncRequired): the whole folder listed again and compared.
        if (e instanceof GraphError && e.status === 410 && link) {
          link = null
          full = true
          listed.length = 0
          continue
        }
        throw e
      }
      listed.push(...page.value)
      if (page['@odata.nextLink']) {
        link = page['@odata.nextLink']
        continue
      }
      deltaLink = page['@odata.deltaLink'] ?? null
      break
    }
    const items = lastOccurrences(listed)

    // The folders first (a file's path comes from them), the paths of the ones renamed or moved before and after.
    const before = new Map<string, string | null>()
    const folderPuts: FolderNode[] = []
    const folderDeletes: string[] = []
    const deletedFolders: string[] = []
    for (const it of items) {
      if (it.id === this.rootId) {
        if (it.deleted) throw new RootGoneError()
        continue
      }
      const known = this.folders.get(it.id)
      if (it.deleted) {
        if (known) {
          before.set(it.id, this.folderPath(it.id))
          deletedFolders.push(it.id)
        }
        continue
      }
      if (!it.folder) continue
      const node: FolderNode = { id: it.id, name: it.name ?? '', parentId: it.parentReference?.id ?? null }
      if (known && known.name === node.name && known.parentId === node.parentId) continue
      if (known) before.set(it.id, this.folderPath(it.id))
      this.folders.set(it.id, node)
      folderPuts.push(node)
    }
    // A folder removed: its whole subtree (its files are removed below).
    const removedPrefixes: string[] = []
    for (const id of deletedFolders) {
      const path = before.get(id)
      if (path) removedPrefixes.push(path)
      for (const [fid, f] of this.folders) {
        if (fid === id) continue
        let p: string | null = f.parentId
        while (p && p !== id) p = this.folders.get(p)?.parentId ?? null
        if (p === id) folderDeletes.push(fid)
      }
      folderDeletes.push(id)
    }
    for (const id of folderDeletes) this.folders.delete(id)
    this.paths = new Map()

    // The files of a folder renamed or moved (`folderMoves` – with the folder's path before, `by`) and the files moved themselves
    // (`fileMoves`) – apart (TSY-1).
    const folderMoves: Array<{ from: string; to: string; by: string }> = []
    const fileMoves: Array<[string, string]> = []
    for (const [id, old] of before) {
      if (!old || deletedFolders.includes(id)) continue
      const now = this.folderPath(id)
      if (now == null || now === old) continue
      for (const rel of this.byId.values()) if (rel.startsWith(`${old}/`)) folderMoves.push({ from: rel, to: `${now}${rel.slice(old.length)}`, by: old })
    }

    // Under a folder removed (`removals` – with the deepest removed folder's path before, `under`), and the items removed there
    // themselves – in the delta or missing from the whole list (`gone`), all by the paths from before the moves.
    const removals = new Set<string>()
    const under = new Map<string, string>()
    const gone = new Set<string>()
    for (const prefix of removedPrefixes)
      for (const rel of this.byId.values())
        if (rel.startsWith(`${prefix}/`)) {
          removals.add(rel)
          if (prefix.length > (under.get(rel)?.length ?? -1)) under.set(rel, prefix)
        }
    const downloads: Array<{ item: DriveItem; rel: string }> = []
    const metaOnly: Array<{ rel: string; meta: RemoteMeta }> = []
    const seen = new Set<string>()
    const goneFolders = new Set(folderDeletes)
    const removedIds = new Set<string>()
    for (const it of items) {
      if (it.id === this.rootId || it.folder || goneFolders.has(it.id)) continue
      if (it.deleted) {
        removedIds.add(it.id)
        const rel = this.byId.get(it.id)
        if (rel) gone.add(rel)
        continue
      }
      if (!it.file) continue
      const rel = this.filePath(it)
      if (rel == null) continue
      seen.add(it.id)
      const prev = this.byId.get(it.id)
      if (prev && prev !== rel) fileMoves.push([prev, rel])
      if (!mirrored(rel)) continue
      const e = this.d.vfs.get(absOf(rel))
      if (e?.meta && e.meta.id === it.id && sameVersion(e.meta, it)) {
        if (e.meta.eTag !== it.eTag) metaOnly.push({ rel, meta: metaOf(it) })
        continue
      }
      downloads.push({ item: it, rel })
    }
    // Listed whole: what the phone has from OneDrive and the list lacks is gone there.
    if (full)
      for (const e of this.d.vfs.entriesUnder(MIRROR)) {
        const rel = relOf(e.path)
        if (rel && e.meta && mirrored(rel) && !seen.has(e.meta.id)) gone.add(rel)
      }

    await this.settleUnanswered(gone)

    // The files OneDrive refused to give before: asked for again (the delta brings them only when they change).
    const retryBefore = (await this.d.state.get<RetryDownload[]>(RETRY_KEY)) ?? []
    const retry = new Map<string, RetryDownload>()
    const failed: FailedFile[] = []
    const incoming = new Set(downloads.map((w) => w.rel))
    for (const r of retryBefore) {
      if (seen.has(r.id) || removedIds.has(r.id)) continue
      let it: DriveItem | null
      try {
        it = await this.d.graph.item(r.id)
      } catch (e) {
        if (!isItemError(e)) throw e
        retry.set(r.id, r)
        failed.push({ rel: r.rel, message: fileErrorText(e) })
        continue
      }
      if (!it?.file) continue
      const rel = this.filePath(it)
      if (rel == null || !mirrored(rel) || incoming.has(rel)) continue
      const e = this.d.vfs.get(absOf(rel))
      if (e?.data && e.meta && e.meta.id === it.id && sameVersion(e.meta, it)) continue
      downloads.push({ item: it, rel })
      incoming.add(rel)
    }
    // The moves in one go, by their source (TSY-1): of a file's folders the deepest one moved says where it goes (its path now
    // holds the renamed ones above it); a file's own move in this delta goes over its folders' (a file moved out of a renamed
    // folder – never a twin left under the folder's new name).
    const folderTo = new Map<string, { to: string; by: string }>()
    for (const m of folderMoves) if (m.by.length > (folderTo.get(m.from)?.by.length ?? -1)) folderTo.set(m.from, m)
    const moveTo = new Map<string, string>([...[...folderTo].map(([from, m]): [string, string] => [from, m.to]), ...fileMoves])
    // A removal goes where the moves leave the file (a file removed in a renamed folder, or under a removed folder whose parent
    // was renamed, never stays under the new name) – but a file that left the removed folder lives on: moved by itself, or
    // carried out by a folder from inside the removed one (A/B moved to C/B and A removed – the file stays in C/B).
    for (const [from] of fileMoves) removals.delete(from)
    for (const rel of [...removals]) {
      const m = folderTo.get(rel)
      if (!m) continue
      removals.delete(rel)
      if (m.by.length <= (under.get(rel)?.length ?? -1)) removals.add(m.to)
    }
    for (const rel of gone) removals.add(folderTo.get(rel)?.to ?? rel)
    // A file replaced on OneDrive by a new item of the name: the old one stays until the new one's content is here (a record
    // never gone in between; a new one OneDrive refuses to give leaves the old one meanwhile).
    const replaced = new Set([...removals].filter((rel) => incoming.has(rel)))
    for (const rel of replaced) removals.delete(rel)

    const changed: string[] = []
    const copies: string[] = []
    const moved = [...moveTo].filter(([a, b]) => a !== b)
    if (moved.length || metaOnly.length)
      await this.write(
        moved.flatMap(([a, b]) => [a, b]),
        async () => {
          for (const [a, b] of moved) {
            const meta = this.d.vfs.get(absOf(a))?.meta
            await memoryFirst(this.d.vfs.moveEntry(absOf(a), absOf(b)))
            if (meta) this.byId.set(meta.id, b)
            changed.push(a, b)
          }
          for (const m of metaOnly) await memoryFirst(this.d.vfs.setMeta(absOf(m.rel), m.meta))
        }
      )
    const dropped = [...removals].filter((rel) => mirrored(rel) || this.d.vfs.get(absOf(rel)))
    for (let i = 0; i < dropped.length; i += BATCH) {
      const batch = dropped.slice(i, i + BATCH)
      const before = copies.length
      await this.write(batch, async () => {
        for (const rel of batch) await this.dropRemote(rel, copies)
      })
      // The copies of changes made here to files removed there (D112 Q1) are read by the store too.
      if (copies.length > before && this.d.apply) await this.write(copies.slice(before), async () => undefined)
      changed.push(...batch)
    }

    let done = 0
    progress?.(0, downloads.length)
    // A download that stops the pull (no connection, the server's trouble) stops the whole pool at once: the pull is rejected
    // now, the downloads still under way take no other file and say no progress.
    let halted = false
    for (let i = 0; i < downloads.length; i += BATCH) {
      const batch = downloads.slice(i, i + BATCH)
      const got = new Array<{ bytes: Uint8Array; item: DriveItem } | 'gone' | 'failed'>(batch.length).fill('failed')
      let next = 0
      const worker = async () => {
        while (!halted && next < batch.length) {
          const k = next++
          const { item, rel } = batch[k]!
          try {
            const read = await this.d.graph.read(item)
            if (halted) return
            got[k] = read
          } catch (e) {
            if (halted) return
            // Gone meanwhile: the next pull reports its removal (a file it replaced goes now).
            if (e instanceof GraphError && (e.status === 404 || e.status === 410)) got[k] = 'gone'
            else if (isItemError(e)) {
              // Refused (its content not given, no access…): never taken for removed – asked for again next time (T573).
              retry.set(item.id, { id: item.id, rel })
              failed.push({ rel, message: fileErrorText(e) })
            } else {
              halted = true
              throw e
            }
          }
          progress?.(++done, downloads.length)
        }
      }
      await Promise.all(Array.from({ length: Math.min(this.parallel, batch.length) }, worker))
      const rels = batch.filter((b, k) => typeof got[k] === 'object' || (got[k] === 'gone' && replaced.has(b.rel))).map((b) => b.rel)
      if (!rels.length) continue
      const before = copies.length
      await this.write(rels, async () => {
        for (let k = 0; k < batch.length; k++) {
          const read = got[k]!
          const { rel } = batch[k]!
          // The tags of the version read (written there after the delta listed it – its own, T572).
          if (typeof read === 'object') await this.takeRemote(rel, read.bytes, metaOf(read.item), copies)
          else if (read === 'gone' && replaced.has(rel)) await this.dropRemote(rel, copies)
        }
      })
      // The copies made in this batch are read by the store too.
      if (copies.length > before && this.d.apply) await this.write(copies.slice(before), async () => undefined)
      changed.push(...rels)
    }

    if (full) this.fullAt = this.now().getTime()
    // Every file of this pull kept in IndexedDB first (T571): the folders, the downloads to try again and the delta link never
    // run ahead of the mirror the next start finds – a write that failed rejects the pull.
    await this.d.vfs.flushed()
    await this.d.state.saveFolders(folderPuts.filter((f) => this.folders.has(f.id)), folderDeletes)
    kept.folders = true
    if (retry.size || retryBefore.length) await this.d.state.set(RETRY_KEY, retry.size ? [...retry.values()] : undefined)
    if (deltaLink) await this.d.state.set('deltaLink', deltaLink)
    if (full) await this.d.state.set(FULL_KEY, this.now().toISOString())
    await this.d.state.set('lastPull', this.now().toISOString())
    // Everything of this pull kept first: fi.json gone too long fails it only now (review R2 of G2-4) – with its result (review R3).
    const pulled: PullResult = { changed, copies, failed }
    await this.settingsCheck(started, pulled)
    return pulled
  }

  /**
   * The changes made here sent to OneDrive, the oldest first – the changes of files, then the removals (review R3: a record moved
   * here and changed again has its old path's tombstone older than its new path's change). A change OneDrive refuses (locked, no
   * access, its version there not given – 4xx) is that file's failure (`failed`): it stays to be sent, the next ones still go
   * (review R1) – but no removal of a data file after a data file's upload was refused in this push: it may be the old path of a
   * record moved here whose new path was just refused (removed there, the record would be gone from OneDrive) – it waits for the
   * next run (review R2), counted (`held` – review R3). No connection, the sign-in, throttling, the server's trouble and the data
   * folder gone from OneDrive (`RootGoneError` – review R2) stop the push.
   *
   * fi.json with no item there (gone from OneDrive – `settingsWaiting`) is never sent (a new one would meet the computer's own –
   * review R2 of G2-4): its change waits for the computer's new file; gone too long (`SettingsGoneError` from a pull, or known at the
   * start – `init`, review R3) – nothing is sent at all.
   */
  async push(): Promise<PushResult> {
    if (this.settingsLost && this.settingsWaiting()) throw new SettingsGoneError(this.settingsRefused)
    let sent = 0
    let held = 0
    const copies: string[] = []
    const failed: FailedFile[] = []
    let dataRefused = false
    const listed = this.d.vfs.dirtyEntries()
    for (const removals of [false, true])
      for (const l of listed) {
        const rel = relOf(l.path)
        if (rel == null) continue
        // As it is now (an earlier change's upload took time): a file written again or removed meanwhile goes in its pass.
        const e = this.d.vfs.get(l.path)
        if (!e || e.dirty === 0 || (e.data == null) !== removals) continue
        if (rel === SETTINGS_FILE && !e.meta) continue
        if (removals && dataRefused && isDataFile(rel)) {
          held++
          continue
        }
        try {
          if (removals) await this.pushRemoval(rel, e, copies)
          else await this.pushFile(rel, e, copies, false)
          sent++
        } catch (err) {
          if (!isItemError(err)) throw err
          if (!removals && isDataFile(rel)) dataRefused = true
          failed.push({ rel, message: fileErrorText(err) })
        }
      }
    // The marks of the sent changes kept in IndexedDB before the push counts as done (T571): not kept – it fails (every
    // change went up all the same, T570).
    await this.d.vfs.flushed()
    if (sent) await this.d.state.set('lastPush', this.now().toISOString())
    return { sent, copies, failed, held }
  }

  /**
   * One change up, over the version it was made on (`If-Match`). A record's upload is known before it goes (`sent`, T572): a
   * version there with this content is this phone's own, its answer lost. `again` – sent once more after a refusal.
   */
  private async pushFile(rel: string, e: StoredEntry, copies: string[], again: boolean): Promise<void> {
    const abs = absOf(rel)
    // Deleted on another device since its unanswered upload: nothing sent, this phone's version waits as a copy (T1089).
    if (await this.landedThenDeleted(rel, e)) return this.goneThere(rel, copies)
    // Presence: this phone's own file – written over whatever is there.
    const own = !isDataFile(rel)
    const opts = { ifMatch: own ? null : (e.meta?.eTag ?? null), newOnly: !own && !e.meta }
    const hash = baseOf(rel, e.data!)
    // Added to the uploads not confirmed (a list – each earlier one may have landed too, review R1). Its IndexedDB write goes first
    // (kept in milliseconds – the upload takes longer); the upload never waits for it (the storage gone or slow – T570, the
    // background has ~30 s).
    let added = false
    const sending = (): void => {
      const before = sentOf(this.d.vfs.get(abs))
      added = hash != null && !before.includes(hash)
      if (added) void memoryFirst(this.d.vfs.setSent(abs, [...before, hash!].slice(-MAX_SENT))).catch(() => undefined)
    }
    // Refused by OneDrive – this upload never landed: its hash out of the list (an earlier upload of the same content may have
    // landed – its hash stays).
    const refused = (): void => {
      if (!added || !hash) return
      added = false
      const now = sentOf(this.d.vfs.get(abs))
      if (now.includes(hash)) void memoryFirst(this.d.vfs.setSent(abs, now.filter((h) => h !== hash))).catch(() => undefined)
    }
    sending()
    let res: Awaited<ReturnType<GraphClient['upload']>>
    try {
      res = await this.d.graph.upload(this.rootId, rel, e.data!, opts)
      if (!res.ok && res.status === 404) {
        // This upload never landed – said before anything else is asked (a look below may fail with no connection – review R3).
        refused()
        // The data folder itself gone there: every other change would meet the same – the push stops here, never three requests
        // for each file (review R2).
        if (!(await this.d.graph.item(this.rootId))) throw new RootGoneError()
        // A folder of the path missing there (a new year of operations): made, then the upload again (known before it goes).
        const dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : ''
        if (dir) await this.d.graph.ensureFolders(this.rootId, dir)
        sending()
        res = await this.d.graph.upload(this.rootId, rel, e.data!, opts)
      }
    } catch (err) {
      if (isItemError(err)) refused()
      throw err
    }
    if (res.ok) {
      const meta = metaOf(res.item)
      // The phone's own file (presence) removed here while it went up for the first time – no tombstone of it: removed there too.
      if (own && !this.d.vfs.get(abs)) return void (await this.removeThere(rel, meta))
      this.byId.set(meta.id, rel)
      // The mark in memory at once; its IndexedDB write is never waited for here (T570): the push's end says a failure. Removed
      // here while it went up – its tombstone learns this version (a record always leaves one: its upload is in `sent`), the
      // removals of this push take it there (`removeThere`).
      void memoryFirst(this.d.vfs.markSynced(abs, e.dirty, meta, hash)).catch(() => undefined)
      return
    }
    // Refused (412, 409, 404): sent once, this upload never landed – the earlier ones whose answers were lost stay what this phone
    // sent. Sent again by the client after OneDrive's 5xx (T637–T638, review of 1.24.0 T-1 = S-3): OneDrive may have taken the
    // first sending and refused the second over the old version – its hash stays among the sent until OneDrive's version is read
    // (`resolveConflict`): this phone's own – no copy, a change made since goes over it; another device's – a copy (`takeRemote`
    // clears the list either way); nothing there – out of the list.
    if (!res.resent || res.status === 404) refused()
    if (res.status === 404) throw new GraphError(404, 'itemNotFound', `Nie udało się wysłać ${rel} – brak folderu na OneDrive.`)
    await this.resolveConflict(rel, copies, again, refused)
  }

  /**
   * The upload refused – the file changed (or appeared) there since: OneDrive's version here, this phone's as a copy; a
   * record's version this phone's own (T572) – the change stays over it and is sent again at once (once – a second refusal
   * waits for the next run).
   */
  private async resolveConflict(rel: string, copies: string[], again: boolean, refused: () => void): Promise<void> {
    const abs = absOf(rel)
    const remote = await this.d.graph.itemUnder(this.rootId, rel)
    if (!remote) {
      const now = this.d.vfs.get(abs)
      // Not when the data folder itself went meanwhile (nothing under it is found either): every change waits for it, none taken
      // for removed – the settings neither (review R2 of G2-4).
      if (now?.meta && isDataFile(rel) && !(await this.d.graph.item(this.rootId))) throw new RootGoneError()
      if (now?.meta && rel === SETTINGS_FILE) {
        // fi.json gone there (a computer replacing it – the pull has not seen its new one yet): this upload never landed; kept here
        // waiting for the computer's new file, never sent as a new one (`dropRemote`, review R2 of G2-4).
        refused()
        await this.dropRemote(rel, copies)
        return
      }
      if (now?.meta && isDataFile(rel)) {
        // Removed there since it was taken here (a computer removed it, the pull has not said so yet – the push goes first when
        // the app leaves): as the pull takes a removal (D112 Q1, T641) – a change made here kept as a copy beside it; removed by
        // this phone (`REMOVAL`, checked as in `settleUnanswered`) – it stays and goes up as a new file.
        if (sentOf(now).includes(REMOVAL) && (await this.deletedElsewhere(rel))) this.markRemoval(rel, false)
        return this.goneThere(rel, copies)
      }
      // Never there (made here, gone there meanwhile): this upload never landed – it goes up as a new file next time. An old item's
      // id leads here no more: its removal in the next delta is no removal of the new file.
      refused()
      if (now?.meta && this.byId.get(now.meta.id) === rel) this.byId.delete(now.meta.id)
      await memoryFirst(this.d.vfs.setMeta(abs, null))
      return
    }
    const read = await this.d.graph.read(remote)
    const before = copies.length
    await this.write([rel], () => this.takeRemote(rel, read.bytes, metaOf(read.item), copies))
    if (copies.length > before && this.d.apply) await this.write(copies.slice(before), async () => undefined)
    if (!again) {
      const fresh = this.d.vfs.get(abs)
      if (fresh && fresh.dirty > 0 && fresh.data) await this.pushFile(rel, fresh, copies, true)
    }
  }

  /** A file a push found gone from OneDrive: taken as the pull takes it, the copy of a change made here read by the store too. */
  private async goneThere(rel: string, copies: string[]): Promise<void> {
    const before = copies.length
    await this.write([rel], () => this.dropRemote(rel, copies))
    if (copies.length > before && this.d.apply) await this.write(copies.slice(before), async () => undefined)
  }

  /** The mark of a removal on its way (`REMOVAL`) put on the file as it is now, or taken off. */
  private markRemoval(rel: string, on: boolean): void {
    const now = sentOf(this.d.vfs.get(absOf(rel)))
    const rest = now.filter((h) => h !== REMOVAL)
    if (on || rest.length < now.length) void memoryFirst(this.d.vfs.setSent(absOf(rel), on ? [...rest, REMOVAL] : rest)).catch(() => undefined)
  }

  /**
   * Every removal from OneDrive goes here: one version of a file; false – changed there since (the file is there: no removal of it
   * landed). A record's is marked before it goes, as an upload is (its answer may be lost); refused by OneDrive, it never landed –
   * its mark comes off (one left by an earlier removal stays: that one may have landed).
   */
  private async removeThere(rel: string, meta: RemoteMeta): Promise<boolean> {
    const added = isDataFile(rel) && !sentOf(this.d.vfs.get(absOf(rel))).includes(REMOVAL)
    if (added) this.markRemoval(rel, true)
    let gone = false
    try {
      gone = (await this.d.graph.remove(meta.id, meta.eTag || null)) !== 'changed'
    } catch (err) {
      if (added && isItemError(err)) this.markRemoval(rel, false)
      throw err
    }
    if (!gone) this.markRemoval(rel, false)
    return gone
  }

  /**
   * What this phone sent and got no answer to, checked before a pull drops what is gone there and brings the other devices'
   * deletions into the mirror. A first upload – `landedThenDeleted`. A removal (`REMOVAL`): the file still there (asked for by its
   * id – the delta may lag, or say nothing of a file made and removed between two pulls) – it never landed, a later one is another
   * device's: the mark comes off; gone, and another device deleted the record too (`deletedElsewhere`) – off as well.
   */
  private async settleUnanswered(gone: Set<string>): Promise<void> {
    for (const e of this.d.vfs.dirtyEntries()) {
      const rel = relOf(e.path)
      if (rel == null) continue
      try {
        if (await this.landedThenDeleted(rel, e)) gone.add(rel)
        if (!e.meta || !sentOf(e).includes(REMOVAL)) continue
        const there = !gone.has(rel) && (await this.d.graph.item(e.meta.id)) != null
        if (!there) gone.add(rel)
        if (there || (await this.deletedElsewhere(rel))) this.markRemoval(rel, false)
      } catch (err) {
        // OneDrive would not say: nothing decided, asked again in the next pull.
        if (!isItemError(err)) throw err
      }
    }
  }

  /**
   * A record made here, its first upload's answer lost (no item known): it landed and another device deleted it since – never sent
   * again as a new file, which would bring the deleted record back (D112 Q1). A copy to choose from goes up as any new file.
   */
  private async landedThenDeleted(rel: string, e: StoredEntry): Promise<boolean> {
    if (e.meta || !e.data || !sentOf(e).length || rel === SETTINGS_FILE || !classifyCanonical(rel)) return false
    return !(await this.d.graph.itemUnder(this.rootId, rel)) && (await this.deletedElsewhere(rel))
  }

  /**
   * Did another device delete this record? Its deletion is in the record's history there (`deletionKept` – written before the file
   * goes) and not in this mirror: the change made here is no answer to it and waits as a copy (D112 Q1). A history OneDrive
   * refuses to list – taken so too. Not to be told: a deletion whose version is not on OneDrive yet, or one made outside the app.
   */
  private async deletedElsewhere(rel: string): Promise<boolean> {
    const dir = historyDirOf(rel, this.d.vfs.get(absOf(rel))?.data ?? null)
    if (!dir) return true
    try {
      const there = await this.d.graph.itemUnder(this.rootId, dir)
      const names = there ? await this.d.graph.children(there.id, ['name']) : []
      return names.map((it) => `${dir}/${it.name}`).some((kept) => deletionKept(kept) && !this.d.vfs.get(absOf(kept)))
    } catch (err) {
      if (!isItemError(err)) throw err
      return true
    }
  }

  /**
   * A removal made here sent to OneDrive – only the version it was made on. Changed there since: that version comes back
   * (nothing a computer wrote is removed unseen) – unless it is this phone's own (`base`, `sent` – T572): removed over it.
   */
  private async pushRemoval(rel: string, e: StoredEntry, copies: string[]): Promise<void> {
    const abs = absOf(rel)
    // The removal done (or nothing to remove there): the tombstone goes (its IndexedDB write – not waited for).
    const removed = (id?: string): void => {
      if (id) this.byId.delete(id)
      void memoryFirst(this.d.vfs.markSynced(abs, e.dirty, null)).catch(() => undefined)
    }
    let remote: DriveItem | null
    if (e.meta) {
      if (await this.removeThere(rel, e.meta)) return removed(e.meta.id)
      remote = await this.d.graph.itemUnder(this.rootId, rel)
      if (!remote) return removed(e.meta.id)
    } else {
      // No item known: never on OneDrive – unless made here and its first upload's answer lost (`sent`): the file there with
      // the content it sent is this phone's own, removed below; another content there comes back.
      if (!sentOf(e).length) return removed()
      remote = await this.d.graph.itemUnder(this.rootId, rel)
      if (!remote?.file) return removed()
    }
    const read = await this.d.graph.read(remote)
    const meta = metaOf(read.item)
    const own = ownVersion(rel, e, meta, read.bytes)
    if (own) {
      // Its item learned first, as a pull learns it (`layRemote`): the answer to this removal may be lost too.
      this.byId.set(meta.id, rel)
      void memoryFirst(this.d.vfs.rebase(abs, meta, own)).catch(() => undefined)
      if (await this.removeThere(rel, meta)) return removed(meta.id)
    }
    // Looked at again in the data store's turn: the file written here again while OneDrive was asked is a change made here
    // over that version (`takeRemote` – a record's kept as a copy beside it), never laid over unseen.
    const before = copies.length
    await this.write([rel], async () => {
      const now = this.d.vfs.get(abs)
      // The mirror cleared meanwhile (another folder, signed out): nothing of this one is written into it.
      if (!now) return
      if (now.data) return this.takeRemote(rel, read.bytes, meta, copies)
      this.byId.set(meta.id, rel)
      await memoryFirst(this.d.vfs.applyRemote(abs, read.bytes, meta, baseOf(rel, read.bytes)))
    })
    if (copies.length > before && this.d.apply) await this.write(copies.slice(before), async () => undefined)
  }
}
