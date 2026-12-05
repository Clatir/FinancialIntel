/**
 * The phone's start and connection (T307): the mirror loaded from IndexedDB, the account signed in, the OneDrive folder
 * chosen and copied the first time, then the sync running while the app is in front. The screens follow `usePhone`.
 *
 * 1.22.0 (adapted from RegulatedDay src/mobile/phone.ts @ eb54cd3): the phone's database over `PhoneDb` (a connection iOS
 * killed is opened again – T570); going to the background sends first, then the sync stops once its run ended (T575); the
 * first copy is done only once a pull went through (`lastPull`) – one broken off goes on by itself (T576); signing out asks
 * about the changes that would be lost and sends what it can first (T576).
 */
import { create } from 'zustand'
import { useVfs } from './node/fs'
import { MemoryPersistence, Vfs } from './vfs/vfs'
import { IdbSyncPersistence, IdbVfsPersistence, PhoneDb } from './vfs/idb'
import { MemorySyncPersistence, type SyncPersistence } from './sync/state'
import { GraphClient, GraphError, AuthError, idOf } from './sync/graph'
import { NetworkError } from './sync/http'
import { MIRROR, SyncEngine } from './sync/engine'
import { SyncScheduler, type SyncStatus } from './sync/scheduler'
import { SignInError, TokenSource, authorizeUrl, codeFromRedirect, exchangeCode, pkce, randomString } from './sync/auth'
import { authStore as keptAuth, settleSecret, type PhoneAuthStore } from './authStore'
import type { PhoneHost } from './host/host'
import type { Platform } from './platform'

export type PhonePhase = 'starting' | 'signin' | 'folder' | 'first-sync' | 'ready'

export interface PhoneFolder {
  /** The path from OneDrive's root ('FinancialIntel'). */
  path: string
  id: string
}

export interface PhoneState {
  phase: PhonePhase
  account: string | null
  clientId: string
  folder: PhoneFolder | null
  sync: SyncStatus
  /** The last problem of the connecting screens. */
  message: string | null
  busy: boolean
}

const FOLDER_KEY = 'fi.phone.folder'
/** The data folder proposed (D62: `OneDrive\FinancialIntel`). */
export const DEFAULT_FOLDER = 'FinancialIntel'

const IDLE: SyncStatus = { state: 'idle', pending: 0, lastSync: null, message: null, progress: null, copies: [] }

export const usePhone = create<PhoneState>(() => ({ phase: 'starting', account: null, clientId: '', folder: null, sync: IDLE, message: null, busy: false }))

interface Ctx {
  host: PhoneHost
  platform: Platform
  /** The phone's database (null – the mirror in memory only). */
  db: PhoneDb | null
  vfs: Vfs
  state: SyncPersistence
  tokens: TokenSource
  graph: GraphClient
  engine: SyncEngine | null
  scheduler: SyncScheduler | null
  /** The first copy under way (one at a time). */
  firstRun: Promise<boolean> | null
  /** The app's moves to the front and back counted: a background's end never stops the sync of a later return. */
  turn: number
}

let ctx: Ctx | null = null

function need(): Ctx {
  if (!ctx) throw new Error('Telefon jeszcze się uruchamia.')
  return ctx
}

const set = (patch: Partial<PhoneState>) => usePhone.setState(patch)

/** The sign-in's token in the iOS keychain, whose it is in the phone's values; the browser – the values (T579, `authStore.ts`). */
const authStore = (platform: Platform): PhoneAuthStore => keptAuth(platform.kv, platform.secret)

/**
 * The mirror's own storage: IndexedDB over `PhoneDb` (a connection iOS killed is opened again – T570), or memory when the
 * browser refuses it (a private window). A write it refuses stays in memory and goes to OneDrive all the same – the sync's
 * line says why (`StorageError`).
 */
async function storage(): Promise<{ db: PhoneDb | null; files: Vfs; state: SyncPersistence }> {
  const synced = (p: string) => p.startsWith(`${MIRROR}/`)
  try {
    const db = await PhoneDb.open()
    askPersistent()
    const onPersistError = (e: unknown) => console.error('pamięć telefonu nie zapisała zmian', e)
    return { db, files: new Vfs(new IdbVfsPersistence(db), { synced, onPersistError }), state: new IdbSyncPersistence(db) }
  } catch (e) {
    console.warn('IndexedDB niedostępne – lustro tylko w pamięci', e)
    return { db: null, files: new Vfs(new MemoryPersistence(), { synced }), state: new MemorySyncPersistence() }
  }
}

/** The mirror kept for good (T570): iOS may otherwise clear a web app's storage under pressure. Never waited for. */
function askPersistent(): void {
  try {
    const storage = (globalThis.navigator as { storage?: { persist?: () => Promise<boolean> } } | undefined)?.storage
    void storage?.persist?.().catch((e: unknown) => console.warn('trwała pamięć niedostępna', e))
  } catch (e) {
    console.warn('trwała pamięć niedostępna', e)
  }
}

/**
 * The mirror holds the whole folder (T576): fi.json there and a pull went through (`lastPull` – kept only at a pull's end;
 * a first copy broken off has none). The sync's state not readable now – as before, by fi.json alone.
 */
async function copyDone(c: Ctx): Promise<boolean> {
  if (!(await c.host.hasFolder())) return false
  try {
    return (await c.state.get<string>('lastPull')) != null
  } catch (e) {
    console.warn('stan synchronizacji nieczytelny – folder z lustra', e)
    return true
  }
}

/** The start: the mirror, the account and the folder as they were; the sync once the folder is there. */
export async function startPhone(host: PhoneHost, platform: Platform): Promise<void> {
  const { db, files, state } = await storage()
  await files.load()
  useVfs(files)
  await host.load()
  // The token kept by a version before 1.22.0 moves from Preferences to the keychain (no sign-in again); a removed install's is forgotten.
  await settleSecret(platform.kv, platform.secret)
  const auths = authStore(platform)
  const tokens = new TokenSource(platform.tokenHttp, `${platform.authority}/token`, auths)
  const graph = new GraphClient({ http: platform.graphHttp, token: () => tokens.token(), renew: () => tokens.renew(), base: platform.graphBase })
  ctx = { host, platform, db, vfs: files, state, tokens, graph, engine: null, scheduler: null, firstRun: null, turn: 0 }
  // A change made here goes up after a moment (the scheduler of the folder open now).
  files.onLocalChange(() => ctx?.scheduler?.kick())
  const saved = await auths.get()
  const folder = await readFolder(platform)
  set({ account: saved?.account ?? null, clientId: saved?.clientId ?? platform.builtInClientId, folder })
  platform.onForeground((front) => void foreground(front))
  // The network back: a first copy broken off goes on (T576).
  if (typeof globalThis.addEventListener === 'function') globalThis.addEventListener('online', resumeFirstSync)
  if (!saved) return set({ phase: 'signin' })
  if (!folder) return set({ phase: 'folder' })
  // A folder copied before: the app works from the mirror at once (also offline), the sync catches up. A first copy broken
  // off (the app killed mid-way – fi.json may be there already) goes on first (T576).
  if (await copyDone(need())) {
    startSync(folder)
    return set({ phase: 'ready' })
  }
  await runFirstSync(folder)
}

/**
 * iOS: the app in front or not. Back in front – the storage lost before is tried again, the sync asks, a first copy broken
 * off goes on. Going to the background (T575) – the window's unsaved changes saved and stored, then sent before the pull
 * (iOS may suspend the app any moment), then the sync stops once its run ended – unless the app came back meanwhile.
 */
async function foreground(front: boolean): Promise<void> {
  const c = need()
  const turn = ++c.turn
  c.host.setForeground(front)
  if (front) {
    c.db?.retry()
    c.scheduler?.start()
    resumeFirstSync()
    return
  }
  const s = c.scheduler
  if (!s) return
  try {
    await c.host.flush()
    // A write IndexedDB refused never keeps the changes from going up (it is tried again with the next one).
    await c.vfs.flushed().catch(() => undefined)
    // Another folder or signing out stopped this sync meanwhile: nothing more of it.
    if (c.scheduler === s) await s.syncNow(true)
  } finally {
    if (turn === c.turn) await s.stop()
  }
}

async function readFolder(platform: Platform): Promise<PhoneFolder | null> {
  const raw = await platform.kv.get(FOLDER_KEY)
  try {
    return raw ? (JSON.parse(raw) as PhoneFolder) : null
  } catch {
    return null
  }
}

/** The sync of the folder open now stopped – its run in progress ended first (one engine at a time over the mirror). */
async function stopSync(): Promise<void> {
  const c = need()
  const s = c.scheduler
  c.scheduler = null
  c.engine = null
  await s?.stop()
}

function startSync(folder: PhoneFolder): void {
  const c = need()
  void c.scheduler?.stop()
  const engine = new SyncEngine({ vfs: c.vfs, graph: c.graph, state: c.state, rootId: folder.id, apply: c.host.applyExternal })
  c.engine = engine
  const scheduler = new SyncScheduler(engine, {
    onStatus: (sync) => set({ sync }),
    // The storage lost before is tried again; the saves the window sent finish first: their files go up in this run.
    beforeRun: async () => {
      c.db?.retry()
      await c.host.store?.idle()
    }
  })
  c.scheduler = scheduler
  void engine.init().then(() => {
    set({ sync: { ...scheduler.status, pending: engine.pending() } })
    if (c.host.foreground) scheduler.start()
  })
}

function messageOf(e: unknown): string {
  if (e instanceof NetworkError) return 'Brak połączenia z internetem – połącz się i spróbuj ponownie.'
  if (e instanceof AuthError || e instanceof SignInError) return e.message
  if (e instanceof GraphError) return `OneDrive: ${e.message}`
  return e instanceof Error ? e.message : String(e)
}

/** Microsoft's sign-in with this app's registration (the client id from Entra). */
export async function signIn(clientId: string): Promise<boolean> {
  const c = need()
  const id = clientId.trim()
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    set({ message: 'Identyfikator aplikacji (klienta) z Entra ma postać 8-4-4-4-12 znaków, np. 0a1b2c3d-…' })
    return false
  }
  set({ busy: true, message: null, clientId: id })
  try {
    const { verifier, challenge } = await pkce()
    const state = randomString(16)
    const back = await c.platform.signIn(authorizeUrl(id, challenge, state, c.platform.authority))
    const code = codeFromRedirect(back, state)
    const tokens = await exchangeCode(c.platform.tokenHttp, `${c.platform.authority}/token`, id, code, verifier)
    // Who signed in – asked with this token alone, nothing kept yet.
    const probe = new GraphClient({ http: c.platform.graphHttp, token: async () => tokens.accessToken, renew: async () => false, base: c.platform.graphBase })
    let me: Awaited<ReturnType<GraphClient['me']>> | null = null
    try {
      me = await probe.me()
    } catch {
      /* the name is for the screen; the account is checked when Graph answers */
    }
    const account = me?.userPrincipalName ?? me?.mail ?? me?.displayName ?? null
    // Whose the folder kept is – also when its token is gone (a backup restored on another iPhone: the keychain's item stays behind).
    const before = await authStore(c.platform).account()
    const kept = usePhone.getState().folder
    // Signed in again with another account: the folder (its OneDrive id) and the changes waiting on the phone are the
    // first account's – kept, nothing sent to the other OneDrive.
    if (kept && before?.accountId && me?.id && me.id !== before.accountId) {
      set({
        busy: false,
        message: `Zalogowano kontem ${account ?? 'innym'}, a folder „${kept.path}” jest na koncie ${before.account ?? 'poprzednim'}. Zaloguj się tamtym kontem – albo wyloguj (kopia folderu zniknie z telefonu).`
      })
      return false
    }
    await c.tokens.adopt(id, tokens, account, me?.id ?? before?.accountId ?? null)
    set({ account })
    c.scheduler?.resume()
    const folder = usePhone.getState().folder
    const phase = usePhone.getState().phase
    // Signed in again over the open folder: it stays. A first copy the sign-in stopped goes on (T576).
    if (phase === 'ready' || (folder && c.scheduler)) set({ phase: 'ready', busy: false })
    else if (folder && (await copyDone(c))) {
      startSync(folder)
      set({ phase: 'ready', busy: false })
    } else if (folder && (phase === 'first-sync' || (await c.host.hasFolder()))) {
      set({ busy: false })
      void runFirstSync(folder)
    } else set({ phase: 'folder', busy: false })
    return true
  } catch (e) {
    set({ busy: false, message: messageOf(e) })
    return false
  }
}

/** The OneDrive folder of the data: checked (fi.json there), copied, opened. */
export async function chooseFolder(path: string): Promise<boolean> {
  const c = need()
  const clean = path.trim().replace(/^\/+|\/+$/g, '')
  set({ busy: true, message: null })
  try {
    const item = await c.graph.itemByPath(clean)
    if (!item || !item.folder) {
      set({ busy: false, message: clean ? `Na OneDrive nie ma folderu „${clean}”. Sprawdź nazwę (wielkość liter bez znaczenia).` : 'Wpisz nazwę folderu z danymi.' })
      return false
    }
    const fi = await c.graph.itemUnder(item.id, 'fi.json')
    if (!fi) {
      set({ busy: false, message: `W folderze „${clean}” nie ma pliku fi.json – to nie są dane Financial Intel (albo OneDrive jeszcze ich nie wysłał z komputera).` })
      return false
    }
    const prev = usePhone.getState().folder
    // Ids in either case (T573: kept as they came before 1.22.0).
    if (prev && idOf(prev.id) !== idOf(item.id)) await forgetMirror()
    const folder = { path: clean, id: item.id }
    await c.platform.kv.set(FOLDER_KEY, JSON.stringify(folder))
    set({ folder, busy: false })
    return firstSync(folder)
  } catch (e) {
    set({ busy: false, message: messageOf(e) })
    return false
  }
}

/** The sign-in expired during the first copy (its screen's „Zaloguj ponownie”). */
export const SIGN_IN_AGAIN_TEXT = 'Logowanie do OneDrive wygasło – zaloguj się ponownie.'

/** The first copy – one at a time: a second ask while one runs waits for it. */
function runFirstSync(folder: PhoneFolder): Promise<boolean> {
  const c = need()
  c.firstRun ??= firstSync(folder).finally(() => {
    c.firstRun = null
  })
  return c.firstRun
}

/** A first copy broken off (its screen, failed) goes on by itself – at the return to the app and when the network is back. */
function resumeFirstSync(): void {
  const s = usePhone.getState()
  if (!ctx || ctx.firstRun || s.phase !== 'first-sync' || !s.folder || s.busy) return
  if (s.sync.state !== 'offline' && s.sync.state !== 'error') return
  void runFirstSync(s.folder)
}

/**
 * The first copy of the folder with its progress; then the app opens it. Broken off (no network, the app killed), it goes on
 * from the files it fetched; the folder opens only once a pull went through (`lastPull`, T576).
 */
async function firstSync(folder: PhoneFolder): Promise<boolean> {
  const c = need()
  set({ phase: 'first-sync', message: null, sync: { ...IDLE, state: 'syncing', progress: { done: 0, total: 0 } } })
  try {
    // A sync still running over the mirror (the same folder chosen again) ends first.
    await stopSync()
    // A copy whose earlier pull went through without fi.json (the ids in two cases, T573): its delta link would bring nothing
    // again – the folder is listed whole and compared (files of the same version stay).
    if (!(await c.host.hasFolder())) await c.state.set('deltaLink', undefined)
    const engine = new SyncEngine({ vfs: c.vfs, graph: c.graph, state: c.state, rootId: folder.id })
    await engine.init()
    const res = await engine.pull((done, total) => set({ sync: { ...IDLE, state: 'syncing', progress: { done, total } } }))
    if (!(await c.host.hasFolder())) {
      // fi.json listed, but OneDrive did not give it: its own reason, not „check the folder on the computer”.
      const refused = res.failed.find((f) => f.rel === 'fi.json')
      throw new Error(refused ? `Nie udało się pobrać fi.json: ${refused.message}.` : 'Po pobraniu w folderze nie ma pliku fi.json – sprawdź folder na komputerze.')
    }
    startSync(folder)
    set({ phase: 'ready', sync: { ...IDLE, lastSync: new Date().toISOString() } })
    return true
  } catch (e) {
    // The sign-in refused: „auth” as the scheduler says it – the screen offers „Zaloguj ponownie”, not a retry failing the same way
    // (the phone's settings, which the error's own text names, are not reached from this screen).
    const auth = e instanceof AuthError || e instanceof SignInError
    const message = auth ? SIGN_IN_AGAIN_TEXT : messageOf(e)
    set({ sync: { ...IDLE, state: auth ? 'auth' : e instanceof NetworkError ? 'offline' : 'error', message }, message })
    return false
  }
}

/** Again after a failed first copy. */
export function retryFirstSync(): Promise<boolean> {
  const folder = usePhone.getState().folder
  return folder ? runFirstSync(folder) : Promise.resolve(false)
}

export function syncNow(): Promise<void> {
  return need().scheduler?.syncNow() ?? Promise.resolve()
}

/** The copy and the sync's state forgotten (another folder; signed out). The sync's run in progress ends first. */
async function forgetMirror(): Promise<void> {
  const c = need()
  await stopSync()
  // A first copy under way writes nothing into the cleared mirror after this.
  await c.firstRun?.catch(() => undefined)
  await c.host.close()
  await c.vfs.reset()
  await c.state.clear()
}

/** Changes not on OneDrive yet (signing out would lose them). */
export function pendingChanges(): number {
  return need().engine?.pending() ?? 0
}

/**
 * Signed out: the account, the folder and the copy gone from the phone; the app starts afresh. `lose` – the changes the
 * question said would be lost (T576): a run goes first (what it can, it sends); more left after it than said – nothing signed
 * out, their number back to ask again.
 */
export async function signOut(opts: { lose?: number } = {}): Promise<number | null> {
  const c = need()
  if (opts.lose != null && c.scheduler) {
    await c.vfs.flushed().catch(() => undefined)
    await c.scheduler.syncNow()
    const pending = pendingChanges()
    if (pending > opts.lose) return pending
  }
  await forgetMirror()
  c.tokens.forget()
  await authStore(c.platform).set(null)
  await c.platform.kv.remove(FOLDER_KEY)
  location.reload()
  return null
}

/** A sign-out that failed (the copy not cleared, the sign-in kept): its cause on the screen, never only in the console. */
export function signOutFailed(e: unknown): string {
  console.error('wylogowanie nie udało się', e)
  const message = `Nie udało się wylogować: ${messageOf(e)}`
  set({ message })
  return message
}

/** Another folder: back to the folder's screen (the copy goes once another folder is chosen). */
export function changeFolder(): void {
  set({ phase: 'folder', message: null })
}

/** The planned notifications replaced (IP0.4). */
export function planNotifications(list: Parameters<Platform['notifications']['plan']>[0]): Promise<void> {
  return need().platform.notifications.plan(list)
}

export function phoneVersion(): string {
  return need().platform.version
}

export function isNative(): boolean {
  return need().platform.native
}
