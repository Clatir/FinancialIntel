/**
 * Microsoft Graph for the phone's sync (T306): the data folder on OneDrive – its item, its changes (delta), a file's
 * content, an upload with the version it replaces (If-Match), a removal. Throttling (429 / 503) waits as long as Graph
 * says, a server's hiccup is tried again, an expired token is renewed once.
 */
import { NetworkError, TimeoutError, type Http, type HttpResponse } from './http'

export const GRAPH_BASE = 'https://graph.microsoft.com/v1.0'

export interface DriveItem {
  id: string
  name?: string
  eTag?: string
  cTag?: string
  size?: number
  lastModifiedDateTime?: string
  parentReference?: { id?: string; path?: string; driveId?: string }
  file?: Record<string, unknown>
  folder?: { childCount?: number }
  deleted?: Record<string, unknown>
  root?: Record<string, unknown>
  '@microsoft.graph.downloadUrl'?: string
}

export interface DeltaPage {
  value: DriveItem[]
  '@odata.nextLink'?: string
  '@odata.deltaLink'?: string
}

/**
 * An item's id as the sync keeps, compares and sends it (T573, adapted from RegulatedDay src/mobile/sync/graph.ts @ eb54cd3,
 * its T4373): OneDrive Personal gives the same item's id in upper case in one answer and in lower case in another (since
 * 2025 – the delta's `parentReference.id` against the item's own `id`) – compared as they came, the files of the data folder
 * never found their folder and the first copy came without `fi.json`. Lower case: a form Graph itself gives (its delta), so
 * one it takes in a request.
 */
export const idOf = (id: string): string => id.toLowerCase()

/** An item with its ids (its own, its parent's, the drive's) in one case – every item the client gives (T573). */
export function normalItem<T extends DriveItem>(it: T): T {
  if (!it || typeof it !== 'object') return it
  const out = { ...it }
  if (typeof out.id === 'string') out.id = idOf(out.id)
  if (out.parentReference) {
    const p = { ...out.parentReference }
    if (typeof p.id === 'string') p.id = idOf(p.id)
    if (typeof p.driveId === 'string') p.driveId = idOf(p.driveId)
    out.parentReference = p
  }
  return out
}

const normalItemOrNull = (it: DriveItem | null | undefined): DriveItem | null => (it ? normalItem(it) : null)

/** Graph's answer to a request that is not a success. */
export class GraphError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    /** OneDrive limiting the requests (429 / 503) asked to wait this long (`Retry-After`) – the scheduler holds its runs (T687). */
    readonly retryAfterMs: number | null = null
  ) {
    super(message)
    this.name = 'GraphError'
  }
}

// adapted from RD src/mobile/sync/graph.ts @ 2dd542cf (without its upload's timeout – FI has no upload session)
/** No space left on OneDrive (Graph's codes of a full drive). */
const FULL_CODES = new Set(['quotaLimitReached', 'insufficientStorage'])

/**
 * What the user reads of Graph's error (the interface is Polish): by its status and code – Graph's own text (English, the
 * error's `message`) only goes to the console. Also the reader of ICTTJ's folder: the texts name no folder of its own.
 */
export function graphErrorText(e: GraphError): string {
  if (e.status === 507 || FULL_CODES.has(e.code)) return 'Brak miejsca na OneDrive – zwolnij miejsce, a zmiany pójdą same.'
  if (e.status === 429) return 'OneDrive ogranicza liczbę żądań – telefon spróbuje ponownie za chwilę.'
  // The file there, its content not given (T573): a file's error tried again – never „gone”.
  if (e.code === 'noDownloadUrl') return 'OneDrive nie podał treści pliku.'
  if (e.status >= 500) return `OneDrive chwilowo nie działa (błąd ${e.status}) – telefon spróbuje ponownie.`
  switch (e.status) {
    case 400:
      return 'OneDrive odrzucił żądanie (błąd 400).'
    case 403:
      return 'OneDrive odmówił dostępu – sprawdź, czy folder jest dalej udostępniony temu kontu.'
    case 404:
    case 410:
      return 'Nie ma tego pliku albo folderu na OneDrive.'
    case 409:
      return 'Na OneDrive jest już plik o tej nazwie.'
    case 413:
      return 'Plik jest za duży, by wysłać go na OneDrive.'
    case 423:
      return 'Plik jest zablokowany na OneDrive (otwarty gdzie indziej) – telefon spróbuje ponownie.'
    default:
      return `OneDrive odpowiedział błędem ${e.status}.`
  }
}

/** Graph's own words of an error (English) for the console – never for the screen (`graphErrorText`). */
export function warnGraphError(where: string, e: GraphError): void {
  console.warn(`${where}: OneDrive ${e.status} ${e.code} – ${e.message}`)
}

/**
 * The longest `Retry-After` (s) one request waits for and tries again (T687, review of 1.24.0 S-4): a longer one of 429 / 503 ends the
 * request at once – the run fails throttled and its scheduler waits the whole time (`SyncScheduler`), never a run „syncing” for minutes;
 * of another 5xx it is cut to this (review R1 of G5).
 */
export const RETRY_WAIT_MAX_S = 120

/**
 * The most one request of a client nothing cuts short waits in all (s – its waits summed; review R2 of G5): choosing the folder, the
 * sign-in's probe (`GraphOptions.maxWaitS`) – a screen never hangs minutes on a server's `Retry-After` it cannot cancel. The pauses
 * without `Retry-After` (1 + 2 + 4 + 8 s) fit in it.
 */
export const SCREEN_WAIT_MAX_S = 30

// adapted from RD src/mobile/sync/graph.ts @ c69aee02 (an HTTP date too)
/** `Retry-After` of an answer in seconds – a number of seconds or an HTTP date (null – none, past, or unreadable). */
function retryAfterOf(res: HttpResponse): number | null {
  const raw = res.headers['retry-after']?.trim()
  if (!raw) return null
  const s = Number(raw)
  const after = Number.isFinite(s) ? s : Math.round((Date.parse(raw) - Date.now()) / 1000)
  return Number.isFinite(after) && after > 0 ? after : null
}

/**
 * A failure of one file only (refused, locked, gone, its content not given – 4xx): the pull goes on with the rest and asks for
 * it again next time (T573). Throttling (429), a timeout (408) and the token (401) stop the run – it is tried again later.
 */
export const isItemError = (e: unknown): e is GraphError => e instanceof GraphError && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 408 && e.status !== 429

/** OneDrive limiting the requests (the retries spent): the run waits, nothing more is sent in it. */
export const isThrottled = (e: unknown): boolean => e instanceof GraphError && (e.status === 429 || e.status === 503)

/** The account must sign in again (the refresh token revoked or expired). */
export class AuthError extends Error {
  constructor(message = 'Zaloguj się ponownie do OneDrive (Ustawienia telefonu).') {
    super(message)
    this.name = 'AuthError'
  }
}

/** A wait cut short (`Sleeper.halt` – the sync stopped). */
export class SleepCut extends Error {
  constructor() {
    super('Czekanie przerwane – synchronizacja zatrzymana.')
    this.name = 'SleepCut'
  }
}

/**
 * The waits of one sync's requests (`Retry-After` up to `RETRY_WAIT_MAX_S`, a server's hiccup – review R1): `halt()` ends each one under way
 * at once and every new one while halted (`SleepCut` – the request answers as it was refused), `resume()` allows them again. A
 * stopped sync (the background, another folder, signing out) never waits minutes for its run.
 */
export class Sleeper {
  private halted = false
  private readonly cuts = new Set<() => void>()

  readonly sleep = (ms: number): Promise<void> =>
    new Promise<void>((resolve, reject) => {
      if (this.halted) return reject(new SleepCut())
      const cut = (): void => {
        clearTimeout(timer)
        this.cuts.delete(cut)
        reject(new SleepCut())
      }
      const timer = setTimeout(() => {
        this.cuts.delete(cut)
        resolve()
      }, ms)
      this.cuts.add(cut)
    })

  halt(): void {
    this.halted = true
    for (const cut of [...this.cuts]) cut()
  }

  resume(): void {
    this.halted = false
  }
}

export interface GraphOptions {
  http: Http
  /** A valid access token (renewed by the caller when needed). */
  token: () => Promise<string>
  /** The token refused (401): renew it once; false = cannot (sign in again). */
  renew: () => Promise<boolean>
  base?: string
  /** Waiting (Retry-After, backoff) – tests make it instant. */
  sleep?: (ms: number) => Promise<void>
  /** Times a throttled or failed request is tried again. */
  retries?: number
  /**
   * The most one request waits in all (s – `SCREEN_WAIT_MAX_S`; review R2 of G5): a wait that would pass it ends the request with the
   * answer as it came. For a client whose waits nothing cuts short; none – no limit (a sync's client – its `Sleeper`, `withSleep`).
   */
  maxWaitS?: number
}

const encodePath = (rel: string) =>
  rel
    .split('/')
    .filter(Boolean)
    .map((s) => encodeURIComponent(s))
    .join('/')

function errorOf(res: HttpResponse): GraphError {
  const body = res.json as { error?: { code?: string; message?: string } } | undefined
  const code = body?.error?.code ?? `http${res.status}`
  const after = res.status === 429 || res.status === 503 ? retryAfterOf(res) : null
  return new GraphError(res.status, code, body?.error?.message ?? `OneDrive odpowiedział błędem ${res.status}.`, after == null ? null : after * 1000)
}

export class GraphClient {
  private readonly base: string
  private readonly sleep: (ms: number) => Promise<void>
  private readonly retries: number

  constructor(private readonly o: GraphOptions) {
    this.base = (o.base ?? GRAPH_BASE).replace(/\/$/, '')
    this.sleep = o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)))
    this.retries = o.retries ?? 4
  }

  /** The same client whose waits go through `sleep` (one sync's own – `Sleeper`, which cuts them short: no limit of their sum). */
  withSleep(sleep: (ms: number) => Promise<void>): GraphClient {
    return new GraphClient({ ...this.o, sleep, maxWaitS: undefined })
  }

  private url(pathOrUrl: string): string {
    return /^https?:\/\//.test(pathOrUrl) ? pathOrUrl : `${this.base}${pathOrUrl}`
  }

  /**
   * One request with the token, the waits Graph asks for and one renewal of the token. `resent` – the answer is to a request sent
   * again after OneDrive's 5xx: a gateway's 5xx may come after the request was done (T637 – review of 1.24.0 T-1 = S-3), so the
   * first sending may have landed and a refusal of the second (412, 409) proves nothing of it. A 429 is never done (Graph).
   */
  async request(method: 'GET' | 'PUT' | 'POST' | 'DELETE', pathOrUrl: string, opts: { body?: Uint8Array | string; headers?: Record<string, string>; bytes?: boolean; auth?: boolean } = {}): Promise<HttpResponse & { resent?: boolean }> {
    let renewed = false
    let resent = false
    // The waits so far (ms) – a client with `maxWaitS` never waits past it in all (review R2 of G5).
    let waited = 0
    for (let attempt = 0; ; attempt++) {
      const headers: Record<string, string> = { ...(opts.headers ?? {}) }
      if (opts.auth !== false) headers.Authorization = `Bearer ${await this.o.token()}`
      const res = await this.o.http({ method, url: this.url(pathOrUrl), headers, body: opts.body, responseType: opts.bytes ? 'bytes' : 'json' })
      if (res.status === 401 && opts.auth !== false && !renewed) {
        renewed = true
        if (await this.o.renew()) continue
        throw new AuthError()
      }
      if (res.status === 401 && opts.auth !== false) throw new AuthError()
      const retryable = res.status === 429 || res.status === 503 || res.status === 502 || res.status === 504 || res.status === 500
      if (retryable && attempt < this.retries) {
        const after = retryAfterOf(res)
        // OneDrive limiting the requests (429 / 503) asks for longer than a request waits (T687): the answer as it came – the run fails,
        // its scheduler waits it all. Another 5xx's `Retry-After` (review R1 of G5) – as before: waited for `RETRY_WAIT_MAX_S` at most, tried
        // again (its error carries no wait for the scheduler – `errorOf`).
        if (after != null && after > RETRY_WAIT_MAX_S && (res.status === 429 || res.status === 503)) return resent ? { ...res, resent } : res
        const wait = after != null ? Math.min(after, RETRY_WAIT_MAX_S) * 1000 : Math.min(1000 * 2 ** attempt, 30_000)
        // A client nothing cuts short (choosing the folder, the sign-in – review R2 of G5): past its limit in all, the answer as it came.
        if (this.o.maxWaitS != null && waited + wait > this.o.maxWaitS * 1000) return resent ? { ...res, resent } : res
        waited += wait
        try {
          await this.sleep(wait)
        } catch (e) {
          // The sync stopped while it waited: the answer as it came (the run fails with it – throttled, the server's trouble).
          if (e instanceof SleepCut) return res
          throw e
        }
        if (res.status !== 429) resent = true
        continue
      }
      return resent ? { ...res, resent } : res
    }
  }

  private async json<T>(method: 'GET' | 'PUT' | 'POST' | 'DELETE', pathOrUrl: string, opts: { body?: Uint8Array | string; headers?: Record<string, string> } = {}): Promise<T> {
    const res = await this.request(method, pathOrUrl, opts)
    if (res.status < 200 || res.status >= 300) throw errorOf(res)
    return res.json as T
  }

  /** The signed-in account (its name for the screen). */
  me(): Promise<{ id?: string; displayName?: string; userPrincipalName?: string; mail?: string }> {
    return this.json('GET', '/me?$select=id,displayName,userPrincipalName,mail')
  }

  /** An item by its path from the drive's root (null = none there). */
  async itemByPath(path: string): Promise<DriveItem | null> {
    const clean = encodePath(path)
    const res = await this.request('GET', clean ? `/me/drive/root:/${clean}` : '/me/drive/root')
    if (res.status === 404) return null
    if (res.status < 200 || res.status >= 300) throw errorOf(res)
    return normalItemOrNull(res.json as DriveItem)
  }

  /** An item by its path under a folder (null = none there). */
  async itemUnder(folderId: string, rel: string): Promise<DriveItem | null> {
    const res = await this.request('GET', `/me/drive/items/${folderId}:/${encodePath(rel)}`)
    if (res.status === 404) return null
    if (res.status < 200 || res.status >= 300) throw errorOf(res)
    return normalItemOrNull(res.json as DriveItem)
  }

  /** An item by its id (null = gone). */
  async item(id: string): Promise<DriveItem | null> {
    const res = await this.request('GET', `/me/drive/items/${encodeURIComponent(id)}`)
    if (res.status === 404) return null
    if (res.status < 200 || res.status >= 300) throw errorOf(res)
    return normalItemOrNull(res.json as DriveItem)
  }

  /**
   * The folder's direct children (the folder picker; the ICTTJ copy – T600). `select` – only these fields of each (a listing
   * a few times smaller: no download links – `read` asks for one).
   */
  async children(folderId: string, select?: readonly string[]): Promise<DriveItem[]> {
    const out: DriveItem[] = []
    let next: string | undefined = `/me/drive/items/${folderId}/children?$top=200${select?.length ? `&$select=${select.join(',')}` : ''}`
    while (next) {
      const page: { value: DriveItem[]; '@odata.nextLink'?: string } = await this.json('GET', next)
      out.push(...page.value.map((it) => normalItem(it)))
      next = page['@odata.nextLink']
    }
    return out
  }

  /**
   * The drive's items OneDrive's search finds for `q` (names and contents – the caller picks; every page). Adapted from
   * RegulatedDay src/mobile/sync/graph.ts @ eb54cd3 (its folders' finder): the ICTTJ folder found by its `journal.json` (T601).
   */
  async search(q: string): Promise<DriveItem[]> {
    const out: DriveItem[] = []
    let next: string | undefined = `/me/drive/root/search(q='${encodeURIComponent(q.replace(/'/g, "''"))}')?$top=200`
    while (next) {
      const page: { value: DriveItem[]; '@odata.nextLink'?: string } = await this.json('GET', next)
      out.push(...page.value.map((it) => normalItem(it)))
      next = page['@odata.nextLink']
    }
    return out
  }

  /** One page of the folder's changes: from the start (no link) or since the last delta link. */
  async delta(folderId: string, link?: string | null): Promise<DeltaPage> {
    const page = await this.json<DeltaPage>('GET', link ?? `/me/drive/items/${folderId}/delta`)
    // An answer without its list is never „nothing there” (a full listing would take every file for removed).
    if (!page || !Array.isArray(page.value)) throw new GraphError(502, 'badDelta', 'OneDrive odpowiedział niepełną listą zmian.')
    return { ...page, value: page.value.map((it) => normalItem(it)) }
  }

  /** A file's content (`read`). */
  async download(item: DriveItem): Promise<Uint8Array> {
    return (await this.read(item)).bytes
  }

  /**
   * A file's content with the item it was read by (T572): the one given, or the one read again for its link – a version
   * written there since the given one was listed comes with its own tags. Through its pre-authenticated link when known (no
   * token, CORS of the browser allowed); the delta of OneDrive Personal may come without the link, and `$select` of it gives
   * none (T573): the item read whole for it, and without a link from that either – its `/content` with the token.
   */
  async read(item: DriveItem): Promise<{ bytes: Uint8Array; item: DriveItem }> {
    let link = item['@microsoft.graph.downloadUrl']
    let current = item
    for (let attempt = 0; attempt < 2; attempt++) {
      if (!link) {
        current = normalItem(await this.json<DriveItem>('GET', `/me/drive/items/${item.id}`))
        link = current['@microsoft.graph.downloadUrl']
        if (!link) return { bytes: await this.content(item.id), item: current }
      }
      const res = await this.request('GET', link, { bytes: true, auth: false })
      if (res.status >= 200 && res.status < 300 && res.bytes) return { bytes: res.bytes, item: current }
      // The link expired (it lives about an hour): a fresh one once.
      if ((res.status === 401 || res.status === 403 || res.status === 404 || res.status === 410) && attempt === 0) {
        link = undefined
        continue
      }
      throw errorOf(res)
    }
    throw new GraphError(410, 'gone', 'Plik zniknął z OneDrive.')
  }

  /**
   * A file's content through Graph (`/content` – a redirect to the file followed), with the token (T573). The redirect may be
   * refused to the WebView (CORS): the file's error then (`424 noDownloadUrl` – asked again in the next pull), never „gone”
   * nor „no connection” – the item was just read. No answer in time (`TimeoutError`) is the connection's, as any request's.
   */
  private async content(id: string): Promise<Uint8Array> {
    let res: HttpResponse
    try {
      res = await this.request('GET', `/me/drive/items/${id}/content`, { bytes: true })
    } catch (e) {
      if (e instanceof NetworkError && !(e instanceof TimeoutError)) throw new GraphError(424, 'noDownloadUrl', 'OneDrive nie podał treści pliku.')
      throw e
    }
    if (res.status >= 200 && res.status < 300 && res.bytes) return res.bytes
    throw errorOf(res)
  }

  /**
   * A file written under the folder: replacing the version `ifMatch` (412 = it changed there meanwhile), or new only
   * (`newOnly` – 409 = a file of the name is there already). Parent folders are made by OneDrive. A refusal `resent` – of the
   * upload sent again after a 5xx: the first sending may be the version there (T637).
   */
  async upload(folderId: string, rel: string, data: Uint8Array, opts: { ifMatch?: string | null; newOnly?: boolean } = {}): Promise<{ ok: true; item: DriveItem } | { ok: false; status: 412 | 409 | 404; resent?: boolean }> {
    const behavior = opts.newOnly ? 'fail' : 'replace'
    const headers: Record<string, string> = { 'Content-Type': 'application/octet-stream' }
    if (opts.ifMatch) headers['If-Match'] = opts.ifMatch
    const res = await this.request('PUT', `/me/drive/items/${folderId}:/${encodePath(rel)}:/content?@microsoft.graph.conflictBehavior=${behavior}`, { body: data, headers })
    if (res.status === 412 || res.status === 409 || res.status === 404) return res.resent ? { ok: false, status: res.status, resent: true } : { ok: false, status: res.status }
    if (res.status < 200 || res.status >= 300) throw errorOf(res)
    return { ok: true, item: normalItem(res.json as DriveItem) }
  }

  /** The folders of `rel` (a directory under the folder) made where missing; the last one's item. */
  async ensureFolders(folderId: string, rel: string): Promise<DriveItem | null> {
    let parent = folderId
    let item: DriveItem | null = null
    const parts = rel.split('/').filter(Boolean)
    for (let i = 0; i < parts.length; i++) {
      const sub = parts.slice(0, i + 1).join('/')
      item = await this.itemUnder(folderId, sub)
      if (!item) {
        const res = await this.request('POST', `/me/drive/items/${parent}/children`, {
          body: JSON.stringify({ name: parts[i], folder: {}, '@microsoft.graph.conflictBehavior': 'fail' }),
          headers: { 'Content-Type': 'application/json' }
        })
        // Made meanwhile by someone else: take theirs.
        if (res.status === 409) item = await this.itemUnder(folderId, sub)
        else if (res.status < 200 || res.status >= 300) throw errorOf(res)
        else item = normalItem(res.json as DriveItem)
      }
      if (!item) throw new GraphError(404, 'itemNotFound', `Nie udało się utworzyć folderu ${sub} na OneDrive.`)
      parent = item.id
    }
    return item
  }

  /** A file removed (to OneDrive's recycle bin) – only the version `ifMatch`; 412 = it changed there meanwhile. */
  async remove(itemId: string, ifMatch: string | null): Promise<'ok' | 'changed' | 'gone'> {
    const res = await this.request('DELETE', `/me/drive/items/${itemId}`, { headers: ifMatch ? { 'If-Match': ifMatch } : {} })
    if (res.status === 204 || res.status === 200) return 'ok'
    if (res.status === 404) return 'gone'
    if (res.status === 412) return 'changed'
    throw errorOf(res)
  }
}

export { NetworkError }
