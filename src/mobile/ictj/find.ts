// adapted from RegulatedDay src/mobile/sync/folders.ts @ eb54cd3
/**
 * The ICT Trade Journal's folder on the account's OneDrive (IP15, D109 – T601): a folder holding `journal.json` in the main
 * folder of OneDrive or one level below (e.g. „ICT Trade Journal”, „Dokumenty/ICT Trade Journal”). OneDrive's search finds
 * the file; it indexes a new file with a delay and may fail – then the folders are looked at: those of the main folder,
 * and the ones below them named like ICTTJ's. A folder typed by hand is checked the same way. Only reading.
 *
 * The review R1 of 1.24.0: a folder of the look that cannot be listed or checked (403, 404 – OneDrive's other trouble too) is
 * passed over as empty – only no connection, the sign-in and OneDrive's limits stop the search; a search stopped (`live` – signing
 * out) asks nothing more (`IctjStopped`).
 *
 * The review of the whole phone (1.24.0): a hit of the search whose folder cannot be read (403, 423, OneDrive's 5xx) is passed over the
 * same way, and a hit counts only with `journal.json` still in its folder (the search's index lags behind removals too); a folder typed
 * by hand asks nothing more once stopped (`live`).
 */
import { AuthError, GraphError, isThrottled, type DriveItem } from '../sync/graph'
import { NetworkError } from '../sync/http'
import { always, checkLive, type IctjFolder } from './copy'

export { IctjStopped } from './copy'

/** What the finder asks OneDrive (`GraphClient` over `getOnly`). */
export interface IctjFinderDrive {
  search(q: string): Promise<DriveItem[]>
  item(id: string): Promise<DriveItem | null>
  itemByPath(path: string): Promise<DriveItem | null>
  itemUnder(folderId: string, rel: string): Promise<DriveItem | null>
  children(folderId: string, select?: readonly string[]): Promise<DriveItem[]>
}

const ICTJ_FILE = 'journal.json'
/** The main folder of OneDrive (1) and one level below (2) – D109. */
export const ICTJ_MAX_DEPTH = 2
/** A folder one level below looked into when the search found nothing: named like ICTTJ's data. */
const LIKELY = /ict|trad|journal|dziennik/i
const SELECT = ['id', 'name', 'file', 'folder'] as const

/** The folder's place from the drive's root: its parent's path („/drive/root:/Dokumenty”) and its name. */
function placeOf(folder: DriveItem): string | null {
  const parent = folder.parentReference?.path
  if (parent == null || !folder.name) return null
  const i = parent.indexOf('root:')
  if (i < 0) return null
  const rest = decodeURIComponent(parent.slice(i + 'root:'.length)).replace(/^\/+/, '')
  return rest ? `${rest}/${folder.name}` : folder.name
}

const depthOf = (path: string): number => path.split('/').filter(Boolean).length
const byPlace = (a: IctjFolder, b: IctjFolder): number => depthOf(a.path) - depthOf(b.path) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
const isIctjFile = (it: DriveItem): boolean => !!it.file && !it.deleted && it.name?.toLowerCase() === ICTJ_FILE

/** A failure the finder never passes over: no connection, the sign-in, OneDrive's limits – said, tried again later. */
const stops = (e: unknown): boolean => e instanceof NetworkError || e instanceof AuthError || isThrottled(e)

/**
 * One request of the search: its failure other than `stops` (403, 404, 423, OneDrive's 5xx) passes the folder over – `none` (review R1
 * of 1.24.0; the search's hits too – review of the whole phone). `live` false – `IctjStopped` before it.
 */
async function asked<T>(live: () => boolean, what: () => Promise<T>, none: T): Promise<T> {
  checkLive(live)
  try {
    return await what()
  } catch (e) {
    if (stops(e) || !(e instanceof GraphError)) throw e
    console.warn('folder OneDrive nieczytelny – pominięty przy szukaniu ICTTJ', e)
    return none
  }
}

/**
 * Every folder of `journal.json` OneDrive's search finds, in its place (null – the search failed: look at the folders). A hit's folder
 * not readable – none; `journal.json` no longer there (the index lags) – none (review of the whole phone).
 */
async function bySearch(drive: IctjFinderDrive, live: () => boolean): Promise<IctjFolder[] | null> {
  let hits: DriveItem[]
  checkLive(live)
  try {
    hits = (await drive.search(ICTJ_FILE)).filter((it) => isIctjFile(it) && it.parentReference?.id)
  } catch (e) {
    if (stops(e) || !(e instanceof GraphError)) throw e
    console.warn('wyszukiwanie OneDrive nie odpowiedziało – przegląd folderów', e)
    return null
  }
  const out: IctjFolder[] = []
  for (const parentId of new Set(hits.map((it) => it.parentReference!.id!))) {
    const folder = await asked(live, () => drive.item(parentId), null)
    const path = folder?.folder && !folder.deleted ? placeOf(folder) : null
    if (!folder || !path || depthOf(path) > ICTJ_MAX_DEPTH) continue
    const file = await asked(live, () => drive.itemUnder(folder.id, ICTJ_FILE), null)
    if (file && isIctjFile(file)) out.push({ id: folder.id, path })
  }
  return out
}

/**
 * The folders looked at (the search found nothing): the main folder's, and below them those named like ICTTJ's. One folder that
 * cannot be listed or checked is none of them (review R1 of 1.24.0); no connection, the sign-in, OneDrive's limits – the search fails.
 */
async function byLooking(drive: IctjFinderDrive, live: () => boolean): Promise<IctjFolder[]> {
  checkLive(live)
  const root = await drive.itemByPath('')
  if (!root) return []
  const out: IctjFolder[] = []
  const top = (await asked(live, () => drive.children(root.id, SELECT), [])).filter((it) => it.folder).sort((a, b) => ((a.name ?? '') < (b.name ?? '') ? -1 : 1))
  for (const f of top) {
    const inside = await asked(live, () => drive.children(f.id, SELECT), [])
    if (inside.some(isIctjFile)) out.push({ id: f.id, path: f.name! })
    for (const sub of inside.filter((it) => it.folder && LIKELY.test(it.name ?? ''))) if (await asked(live, () => drive.itemUnder(sub.id, ICTJ_FILE), null)) out.push({ id: sub.id, path: `${f.name}/${sub.name}` })
  }
  return out
}

/** The account's ICTTJ folders (D109): the shallower first; none – an empty list. `live` false – `IctjStopped` before the next request. */
export async function findIctjFolders(drive: IctjFinderDrive, live: () => boolean = always): Promise<IctjFolder[]> {
  const found = (await bySearch(drive, live)) ?? []
  return (found.length ? found : await byLooking(drive, live)).sort(byPlace)
}

/**
 * A folder typed by hand: there and holding `journal.json` – its place as OneDrive names it; else the reason. `live` false – `IctjStopped`
 * before the next request (signing out – review of the whole phone).
 */
export async function ictjFolderAt(drive: IctjFinderDrive, typed: string, live: () => boolean = always): Promise<IctjFolder | { error: string }> {
  const clean = typed.trim().replace(/^\/+|\/+$/g, '')
  if (!clean) return { error: 'Wpisz nazwę folderu ICT Trade Journal na OneDrive.' }
  checkLive(live)
  const item = await drive.itemByPath(clean)
  if (!item?.folder) return { error: `Na OneDrive nie ma folderu „${clean}”. Sprawdź nazwę (wielkość liter bez znaczenia).` }
  const path = placeOf(item) ?? clean
  checkLive(live)
  if (!(await drive.itemUnder(item.id, ICTJ_FILE))) return { error: `W folderze „${path}” nie ma pliku journal.json – to nie są dane ICT Trade Journal.` }
  return { id: item.id, path }
}
