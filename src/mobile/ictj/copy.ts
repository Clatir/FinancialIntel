/**
 * The phone's copy of the ICT Trade Journal's folder on OneDrive (IP15, D109 – T600, T602, T603, T605): only what the
 * computers read there – `journal.json` (that it is ICTTJ's), `payouts/RRRR/*.json`, `forecasts/*.json` – downloaded,
 * never written: the copy asks OneDrive through a client that can only read (`IctjDrive`; its HTTP refuses every other
 * method – `getOnly`), keeps its files in the sync's state of the phone (`ictjCopy`), never in the mirror of the data
 * folder (nothing of it is sent anywhere), and never writes a presence or a copy of a conflict there.
 *
 * The files read make the computers' snapshot (`ictjSnapshotOf` in `shared/ictj.ts` – the same files in the same order: the
 * same entries, scenarios and warnings, so the same deliveries and the same numbers of the engine). As the computers'
 * reader: only a folder or a file not there is empty (a year's folder gone while listed – the payouts not complete, B21); any
 * other failure of a listing fails the read (B73); a file that cannot be read is unread (none of its entries is deleted).
 * A read that failed after a good one keeps the good one with the reason (`ICTJ_LAST_READ_FAILED`) – the folder gone from
 * OneDrive too: the phone keeps docking from what it read, says why (T603).
 *
 * Economical (T602): each folder listed with the fields used only, a file downloaded only when its content tag changed (the
 * tags and the texts kept with the snapshot) – a read of an unchanged folder is a few listings.
 *
 * The review R1 of 1.24.0: a read is „fresh” (`IctjRead.fresh` – the background's writes go on it) only whole – every file
 * downloaded (OneDrive refused none), every folder listed; else its snapshot is shown as a computer's partial read, its time
 * not taken. A read stops before its next request once no longer wanted (`live` – signing out, another folder chosen:
 * `IctjStopped`) and keeps nothing then; a read of an unchanged folder writes nothing to the phone's storage.
 *
 * The review of the whole phone (1.24.0): the files' tags compared as the sync compares them (`sameTag` – OneDrive Personal gives the id
 * inside a tag in either case, T573): a file not changed is never downloaded again for the case of its tag.
 */
import {
  ICTJ_FORECAST_FILE,
  ICTJ_LAST_READ_FAILED,
  ICTJ_MAX_FILE_BYTES,
  ICTJ_PAYOUT_FILE,
  ictjSnapshotOf,
  parseIctjForecast,
  parseIctjPayout,
  type IctjEntry,
  type IctjForecast,
  type IctjForecastRead,
  type IctjPayoutRead,
  type IctjSnapshot
} from '@shared/ictj'
import { plainError } from '@shared/plainError'
import { AuthError, GraphError, graphErrorText, idOf, isItemError, isThrottled, warnGraphError, type DriveItem } from '../sync/graph'
import { NetworkError, type Http } from '../sync/http'
import { sameTag } from '../sync/engine'
import type { SyncPersistence } from '../sync/state'

/** What the copy asks OneDrive – reading only (`GraphClient` gives it, over `getOnly`). */
export interface IctjDrive {
  children(folderId: string, select?: readonly string[]): Promise<DriveItem[]>
  read(item: DriveItem): Promise<{ bytes: Uint8Array; item: DriveItem }>
}

/** The ICTTJ folder of this phone: its OneDrive item and its place (shown as the snapshot's `dir`). */
export interface IctjFolder {
  id: string
  path: string
}

/** The fields of a listing the copy uses (no download links: a file changed is read by its id – `GraphClient.read`). */
export const ICTJ_SELECT: readonly string[] = ['id', 'name', 'size', 'cTag', 'eTag', 'file', 'folder']

/** The key of the copy in the sync's state of the phone (cleared with it: signing out, another data folder). */
export const ICTJ_COPY_KEY = 'ictjCopy'

export const ICTJ_MISSING_TEXT = 'Folderu ICTTJ nie ma już na OneDrive (usunięty albo przeniesiony do kosza) – wybierz go ponownie w Telefon → Folder ICT Trade Journal.'
/** As the computers say it (`main/ictj/reader.ts`). */
export const ICTJ_NOT_ICTJ_TEXT = 'W tym folderze nie ma danych ICT Trade Journal (brak pliku journal.json).'

const ICTJ_FILE = 'journal.json'

/** The search or the read of the ICTTJ folder stopped (signing out, another folder chosen – review R1 of 1.24.0): nothing more asked. */
export class IctjStopped extends Error {
  constructor() {
    super('Odczyt folderu ICTTJ zatrzymany.')
    this.name = 'IctjStopped'
  }
}

/** Still wanted – else `IctjStopped` before the next request. */
export function checkLive(live: () => boolean): void {
  if (!live()) throw new IctjStopped()
}

export const always = (): boolean => true

/**
 * A request that writes never leaves the phone this way (T600): the copy's client answers every method but GET with an
 * error before the network – a write into the ICTTJ folder is impossible, not only not made.
 */
export function getOnly(http: Http): Http {
  return async (req) => {
    if (req.method !== 'GET') throw new Error(`Folder ICT Trade Journal jest tylko do odczytu – telefon nie wysyła tam nic (${req.method}).`)
    return http(req)
  }
}

/** One file as last downloaded: its content tag and its text. */
interface KeptFile {
  tag: string
  text: string
}

/** What the phone keeps of the copy between runs. */
interface KeptCopy {
  v: 1
  folderId: string
  /** The last good snapshot (status 'ok'). */
  snap: IctjSnapshot
  files: Record<string, KeptFile>
}

/** One read of the folder: the snapshot to show, the reason it failed (null – read now). */
export interface IctjRead {
  snap: IctjSnapshot
  /**
   * This read went through whole (the snapshot is of now, as a computer reads the folder): every file downloaded, every folder
   * listed (review R1 of 1.24.0); still wanted at its end.
   */
  fresh: boolean
  problem: string | null
}

/** The same copy (its folder, its files' tags, its snapshot but the time of the read): nothing to write. */
function sameCopy(a: KeptCopy, b: KeptCopy): boolean {
  if (idOf(a.folderId) !== idOf(b.folderId)) return false
  const ka = Object.keys(a.files)
  if (ka.length !== Object.keys(b.files).length || ka.some((id) => !sameTag(b.files[id]?.tag, a.files[id]!.tag))) return false
  return JSON.stringify({ ...a.snap, readAt: null }) === JSON.stringify({ ...b.snap, readAt: null })
}

/** A folder not there (OneDrive's 404): empty, as ENOENT on a computer. */
const gone = (e: unknown): boolean => e instanceof GraphError && e.status === 404

/** A failure of the connection, the sign-in or OneDrive's limits: the whole read fails (tried again with the next sync). */
const transport = (e: unknown): boolean => e instanceof NetworkError || e instanceof AuthError || isThrottled(e) || (e instanceof GraphError && e.status >= 500)

/** A listing's failure in the words of the computers' reader (its error code). */
const codeOf = (e: unknown): string => (e instanceof GraphError ? e.code : e instanceof Error ? e.message : String(e))

/** A listing that failed: the read is an error (B73). */
class ListingError extends Error {}

const byName = (a: DriveItem, b: DriveItem): number => ((a.name ?? '') < (b.name ?? '') ? -1 : (a.name ?? '') > (b.name ?? '') ? 1 : 0)

/** As Node reads a file as UTF-8 on a computer: a byte-order mark kept (the same unreadable file there and here). */
const DECODER = new TextDecoder('utf-8', { ignoreBOM: true })

function parsed<T>(text: string | null, parse: (raw: unknown) => T): T | null {
  if (text == null) return null
  try {
    return parse(JSON.parse(text))
  } catch {
    return null
  }
}

export class IctjCopy {
  private kept: KeptCopy | null = null
  private loadedFor: string | null = null
  /** The copy the phone's storage holds (as read or written there last); null – none or not known: the next good read writes. */
  private stored: KeptCopy | null = null

  constructor(private readonly d: { drive: IctjDrive; state?: Pick<SyncPersistence, 'get' | 'set'> }) {}

  /** The copy kept on the phone for this folder (its last good snapshot); null – none (another folder's, none yet). */
  async load(folder: IctjFolder): Promise<IctjSnapshot | null> {
    const kept = await this.keptFor(folder)
    return kept?.snap ?? null
  }

  private async keptFor(folder: IctjFolder): Promise<KeptCopy | null> {
    const id = idOf(folder.id)
    if (this.loadedFor !== id) {
      let raw: KeptCopy | undefined
      try {
        raw = await this.d.state?.get<KeptCopy>(ICTJ_COPY_KEY)
      } catch (e) {
        console.warn('kopia ICTTJ nieczytelna w pamięci telefonu – czytam folder od nowa', e)
        raw = undefined
      }
      this.kept = raw && raw.v === 1 && idOf(raw.folderId) === id && raw.snap?.status === 'ok' ? raw : null
      this.stored = this.kept
      this.loadedFor = id
    }
    return this.kept
  }

  /** The copy written again once the sync's state was cleared (another data folder chosen): the next read keeps it whole. */
  forgetKept(): void {
    // The next read loads the state again (`keptFor` – what it holds then is the copy stored).
    this.loadedFor = null
    this.kept = null
  }

  /**
   * The folder read now: the snapshot to show and whether it is of now (a failure keeps the last good one – T603). `live` – still
   * wanted (the folder chosen, not signed out): checked before each request (`IctjStopped`) and before the copy is kept.
   */
  async refresh(folder: IctjFolder, now = new Date(), live: () => boolean = always): Promise<IctjRead> {
    const prev = await this.keptFor(folder)
    const files = new Map<string, KeptFile>()
    const missed = { files: 0 }
    const result = await this.read(folder, now, prev?.files ?? {}, files, live, missed)
    if (result.status === 'ok') {
      // Another folder chosen (or signed out) once the read asked its last: nothing of it kept (review R1 of 1.24.0).
      if (!live()) return { snap: result, fresh: false, problem: null }
      const kept: KeptCopy = { v: 1, folderId: idOf(folder.id), snap: result, files: Object.fromEntries(files) }
      this.kept = kept
      this.loadedFor = idOf(folder.id)
      // The phone's storage written only when the copy changed (every 2 minutes with the sync otherwise).
      if (!this.stored || !sameCopy(this.stored, kept)) {
        this.stored = null
        try {
          await this.d.state?.set(ICTJ_COPY_KEY, kept)
          this.stored = kept
        } catch (e) {
          // In memory it is read; the next read writes it again.
          console.warn('kopia ICTTJ nie zapisała się w pamięci telefonu', e)
        }
      }
      return { snap: result, fresh: !missed.files && result.complete !== false, problem: null }
    }
    const problem = result.message ?? 'Nie udało się odczytać folderu ICTTJ.'
    if (prev) return { snap: { ...prev.snap, warnings: [...prev.snap.warnings.filter((w) => !w.startsWith(ICTJ_LAST_READ_FAILED)), `${ICTJ_LAST_READ_FAILED} ${problem}`] }, fresh: false, problem }
    return { snap: result, fresh: false, problem }
  }

  /** `missed.files` – the files OneDrive refused to give and the folders it refused to list (the read not whole). */
  private async read(
    folder: IctjFolder,
    now: Date,
    before: Readonly<Record<string, KeptFile>>,
    files: Map<string, KeptFile>,
    live: () => boolean,
    missed: { files: number }
  ): Promise<IctjSnapshot> {
    const dir = folder.path
    const readAt = now.toISOString()
    const base = { dir, entries: [] as IctjEntry[], forecasts: [] as IctjForecast[], warnings: [] as string[], readAt }
    const drive = this.d.drive
    try {
      let top: DriveItem[]
      try {
        checkLive(live)
        top = await drive.children(idOf(folder.id), ICTJ_SELECT)
      } catch (e) {
        if (gone(e)) return { ...base, status: 'missing', message: ICTJ_MISSING_TEXT }
        throw e
      }
      // Names as the computers' disk takes them (OneDrive's are not case-sensitive either).
      const named = (name: string, kind: 'file' | 'folder') => top.find((it) => !!it[kind] && it.name?.toLowerCase() === name)
      if (!named(ICTJ_FILE, 'file')) return { ...base, status: 'not-ictj', message: ICTJ_NOT_ICTJ_TEXT }

      // One file's text: kept while its content's tag is the same; downloaded when changed. Null – it cannot be read (gone
      // since its listing, refused, too big): unread, as a file a computer cannot read.
      const text = async (it: DriveItem): Promise<string | null> => {
        if ((it.size ?? 0) > ICTJ_MAX_FILE_BYTES) return null
        const tag = it.cTag ?? it.eTag ?? null
        const old = before[it.id]
        if (tag && old && sameTag(old.tag, tag)) {
          files.set(it.id, old)
          return old.text
        }
        try {
          checkLive(live)
          const got = await drive.read(it)
          if (got.bytes.length > ICTJ_MAX_FILE_BYTES) return null
          const value = DECODER.decode(got.bytes)
          // The tag of the version read (a newer one written since the listing comes with its own).
          const readTag = got.item.cTag ?? got.item.eTag ?? tag
          if (readTag) files.set(it.id, { tag: readTag, text: value })
          return value
        } catch (e) {
          if (!isItemError(e)) throw e
          missed.files++
          return null
        }
      }
      // A folder's listing: not there – empty (`optional`: the payouts' folder; else the listing is not complete – B21).
      let complete = true
      const listed = async (it: DriveItem, rel: string, optional: boolean): Promise<DriveItem[]> => {
        try {
          checkLive(live)
          return await drive.children(it.id, ICTJ_SELECT)
        } catch (e) {
          if (e instanceof IctjStopped) throw e
          if (gone(e)) {
            if (!optional) complete = false
            return []
          }
          if (transport(e)) throw e
          throw new ListingError(`nie udało się odczytać ${rel}: ${codeOf(e)}`)
        }
      }

      const payouts: IctjPayoutRead[] = []
      const payoutsDir = named('payouts', 'folder')
      if (payoutsDir) {
        const years = (await listed(payoutsDir, 'payouts', true)).filter((it) => it.folder && /^\d{4}$/.test(it.name ?? '')).sort(byName)
        for (const year of years) {
          for (const it of (await listed(year, `payouts/${year.name}`, false)).filter((x) => x.file).sort(byName)) {
            const name = ICTJ_PAYOUT_FILE.exec(it.name ?? '')
            if (!name) continue
            payouts.push({ path: `payouts/${year.name}/${it.name}`, id: name[2]!, parsed: parsed(await text(it), parseIctjPayout) })
          }
        }
      }
      // The scenarios not listed: a warning, their goals stay as they are (the computers' reader – the same words).
      let forecastsUnlisted: string | null = null
      const forecasts: IctjForecastRead[] = []
      const forecastsDir = named('forecasts', 'folder')
      if (forecastsDir) {
        let list: DriveItem[] = []
        try {
          checkLive(live)
          list = await drive.children(forecastsDir.id, ICTJ_SELECT)
        } catch (e) {
          if (transport(e) || e instanceof IctjStopped) throw e
          if (!gone(e)) {
            forecastsUnlisted = `forecasts: nie udało się odczytać folderu (${codeOf(e)})`
            missed.files++
          }
        }
        for (const it of list.filter((x) => x.file).sort(byName)) {
          if (!ICTJ_FORECAST_FILE.test(it.name ?? '')) continue
          forecasts.push({ path: `forecasts/${it.name}`, parsed: parsed(await text(it), parseIctjForecast) })
        }
      }
      return ictjSnapshotOf({ dir, readAt }, payouts, forecasts, { complete, forecastsUnlisted })
    } catch (e) {
      if (e instanceof IctjStopped) throw e
      if (e instanceof ListingError) return { ...base, status: 'error', message: `Nie udało się odczytać folderu ICTTJ – ${e.message}.` }
      // Graph's error in Polish by its status and code; its own (English) text to the console only.
      if (e instanceof GraphError) warnGraphError('odczyt folderu ICTTJ', e)
      const why = e instanceof NetworkError || e instanceof AuthError ? e.message : e instanceof GraphError ? graphErrorText(e) : plainError(e instanceof Error ? e.message : String(e))
      return { ...base, status: 'error', message: `Nie udało się odczytać folderu ICTTJ: ${why}` }
    }
  }
}
