/**
 * The phone's start and connection (T307): the mirror loaded from IndexedDB, the account signed in, the OneDrive folder
 * chosen and copied the first time, then the sync running while the app is in front. The screens follow `usePhone`.
 *
 * 1.22.0 (adapted from RegulatedDay src/mobile/phone.ts @ eb54cd3): the phone's database over `PhoneDb` (a connection iOS
 * killed is opened again – T570); going to the background sends first, then the sync stops once its run ended (T575); the
 * first copy is done only once a pull went through (`lastPull`) – one broken off goes on by itself (T576); signing out asks
 * about the changes that would be lost and sends what it can first (T576).
 *
 * The review R1 of 1.22.0: a sync runs only once its state was read (each run waits for it, a failed read is said and read again);
 * a sync stopped before that never starts; the database not answering at the start – the copy in memory, said on every screen;
 * signing out removes the sign-in first (refused – nothing signed out), then the rest – whatever of it fails, a restart.
 *
 * The review R2 of 1.22.0: a copy given up (signed out; another folder chosen while the copy was in memory only) is marked – cleared at
 * the next start before it is read (`DROP_KEY`); a copy left with no folder chosen and changes not sent is never cleared unseen; the
 * run before signing out waits for OneDrive `SIGN_OUT_WAIT_MS` at most; a sign-in whose removal reported a failure but is gone – the
 * sign-out goes on.
 *
 * The review R3 of 1.22.0: with the copy in memory only nothing of the database's copy is given up (its changes were never counted) –
 * whose copy it is is kept (`COPY_KEY`): another folder's at the start – no folder taken as chosen, choosing one asks about it; a sign-in
 * the keychain cannot say is gone is kept (the sign-out fails); the mark of a copy given up not readable – the copy in memory.
 *
 * The review R1 of 1.24.0: the background's writes wait for a run whose pull fetched every file (`pulledAt`); ICTTJ's folder is read
 * after a run only with the app in front (not in the run before iOS suspends it); its client's waits for OneDrive are its own
 * (`Sleeper` – cut short when it stops); signing out stops its reading and the token's renewals before the sign-in goes.
 *
 * The review of the whole phone (1.24.0): a run that failed (no network, the sign-in, an error) takes the background's writes back until
 * a run goes through (`pulledAt`); a sync replaced says nothing more; another folder sends the changes made here first – those left keep
 * the folder (`unsentText`); the copy not read from the database at the start – the copy in memory; the same folder chosen again copies
 * in the data store's turn (the window sees the computer's changes); one first copy at a time also from the folder's screen, and one given
 * up (signing out, another folder) waits for OneDrive no more (`endFirstRun`).
 *
 * The review of 1.24.0 (H-5, T626): the data folder is never ICT Trade Journal's nor one in it – the choice refused with the computer's
 * words; the folder kept from before checked before the sync's first run while the app is in front (and before a sending with no sync
 * running): found so, nothing is sent (nor pulled), the copy here stays, the sync's line says why.
 *
 * G5-1 (the review of 1.24.0): the start never waits for a first copy broken off – it goes on beside the screens (H-1, T680); signing
 * out cancels the notifications planned ahead (H-4, T681); a whole copy gone from the phone's storage (iOS cleared it) is said and
 * fetched again only once asked – „Pobierz ponownie” (T-4, D112 Q10, T682); „Inny folder” has its way back (U-4, T683).
 *
 * The review R1 of G5: the plans of the notifications one after another – signing out's cancelling never overtaken by a plan under way,
 * the ones delivered removed too (T681); a first copy OneDrive asked to wait (429 / 503, `Retry-After`) is not asked again before the
 * wait's end (`throttledUntil`, T687); the copy gone said also after a start with no sign-in (T682).
 *
 * The review R1 of G1-5 (T626): a folder found in ICTTJ's forgets the answer „outside” kept (a check asked before it asks again); another
 * folder refused for the changes left – when their sending found the folder in ICTTJ's, they wait for it to move out (`unsentText`).
 *
 * The review R2 of G1-5 (T626): a sync's run asks again right before each push (`beforePush`) when since its own check the answer kept
 * was forgotten or the app went to the background or back – a run held minutes by OneDrive never sends into a folder found in ICTTJ's
 * meanwhile; the changes left by another folder refused wait – with ICTTJ's journal in the folder itself – for ICTTJ's data to move out.
 */
import { create } from 'zustand'
import { plural } from '@shared/format'
import { warsawNow } from '@shared/calc/dates'
import { useVfs } from './node/fs'
import { MemoryPersistence, Vfs } from './vfs/vfs'
import { IdbSyncPersistence, IdbVfsPersistence, PhoneDb, StorageError } from './vfs/idb'
import { MemorySyncPersistence, type SyncPersistence } from './sync/state'
import { GraphClient, GraphError, AuthError, SCREEN_WAIT_MAX_S, Sleeper, graphErrorText, idOf, warnGraphError, type DriveItem } from './sync/graph'
import { NetworkError } from './sync/http'
import { MIRROR, SyncEngine, pendingIn, settingsWaitingIn } from './sync/engine'
import { SyncScheduler, askedWait, type SyncStatus } from './sync/scheduler'
import { SignInError, TokenSource, authorizeUrl, codeFromRedirect, exchangeCode, pkce, randomString } from './sync/auth'
import { authStore as keptAuth, settleSecret, type PhoneAuthStore } from './authStore'
import type { KeyValue, PhoneHost } from './host/host'
import type { Platform } from './platform'
import { getOnly } from './ictj/copy'
import { ICTJ_CHOICE_KEY, PhoneIctj } from './ictj/phoneIctj'
import { InsideIctjError, ictjOver, type IctjOver } from './ictj/boundary'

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
  /** The phone's database did not open (no answer in time, a private window): the copy is in memory only (review R1). */
  memoryOnly: boolean
  /** When the app came to the front last (ms; its start too) – the background's writes wait for a sync since (T607). */
  frontAt: number
  /** When the latest sync's run that went through with every file fetched began (ms): its pull is of then (T607, review R1 of 1.24.0). */
  pulledAt: number | null
  /**
   * The whole copy of the folder chosen is gone from the phone's storage (T-4, D112 Q10, T682): the first copy's screen says so and waits
   * for „Pobierz ponownie” – never a silent copy anew over the changes lost.
   */
  copyGone: boolean
  /** Where „Wróć” of the folder's screen goes (U-4, T683): the screen „Inny folder” was tapped on; null – none (the first choice). */
  folderBack: 'ready' | 'first-sync' | null
  /**
   * OneDrive asked the first copy to wait till then (ms – 429 / 503 with `Retry-After`, T687, review R1 of G5): neither the return to the
   * front nor the network's asks before it, „Spróbuj ponownie” waits for it (`throttledText`). Null – no wait asked.
   */
  throttledUntil: number | null
}

const FOLDER_KEY = 'fi.phone.folder'
/**
 * The copy in the phone's database given up (review R2): signed out, or another folder chosen while the copy was in memory only (the
 * database's copy is the other folder's, or no one's known). Cleared at the next start before it is read – never taken for the folder
 * chosen now; the mark goes once it is cleared.
 */
const DROP_KEY = 'fi.phone.dropCopy'
/**
 * Whose copy the phone's database holds – the folder's OneDrive id (review R3): written when a folder is chosen over the database (after
 * the old copy is gone), never while the copy is in memory only. Another folder's than the one chosen at the start (that one chosen while
 * the copy was in memory only) – no folder taken as chosen: choosing one asks about that copy (`chooseFolder`). None (a build before it) –
 * the folder chosen (every build before kept the copy of it).
 */
const COPY_KEY = 'fi.phone.copyOf'
/**
 * The phone's database held the whole copy of this folder (its OneDrive id – T-4, D112 Q10, T682): written once a first copy went
 * through (and at a start with the whole copy – the copies of the builds before it), never while the copy is in memory only. Gone with
 * the copy given up on purpose (another folder, a copy left over, signing out). The folder chosen, the mark its own, and the database
 * with nothing of a copy at the start – iOS cleared it: said, not copied anew unseen.
 */
const COPIED_KEY = 'fi.phone.copied'
/**
 * The notifications planned ahead kept in the window's storage (H-4, T681): the plan (`app/notices.ts`) and the keys shown (also
 * `renderer/store/notifier.ts`) – forgotten when signing out.
 */
export const NOTICE_PLANNED_KEY = 'fi.phone.planned'
export const NOTICE_SENT_KEY = 'fi.notify.sent'
/** The longest the run before signing out waits for OneDrive (`Retry-After` – review R2); then the changes left are counted. */
export const SIGN_OUT_WAIT_MS = 15_000
/** The data folder proposed (D62: `OneDrive\FinancialIntel`). */
export const DEFAULT_FOLDER = 'FinancialIntel'

const IDLE: SyncStatus = { state: 'idle', pending: 0, lastSync: null, message: null, progress: null, copies: [], pullFailed: 0 }

/** Said on every screen while the copy is in memory only (adapted from RegulatedDay src/mobile/phone.ts @ eb54cd3, its T4739). */
export const MEMORY_ONLY_TEXT = 'Pamięć aplikacji jest niedostępna – kopia folderu jest tymczasowa: zmiany niewysłane na OneDrive przepadną po zamknięciu aplikacji.'

export const usePhone = create<PhoneState>(() => ({
  phase: 'starting',
  account: null,
  clientId: '',
  folder: null,
  sync: IDLE,
  message: null,
  busy: false,
  memoryOnly: false,
  frontAt: Date.now(),
  pulledAt: null,
  copyGone: false,
  folderBack: null,
  throttledUntil: null
}))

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
  /** The first reading of the sync's state (`startSync`) – never rejected; stopping the sync waits for it. */
  ready: Promise<void> | null
  /** The first copy under way (one at a time). */
  firstRun: Promise<boolean> | null
  /** Its waits for OneDrive (`Retry-After`): cut short once the copy is given up – signing out, another folder (review of the whole phone). */
  firstSleeper: Sleeper | null
  /** A first copy OneDrive asked to wait goes on at the wait's end (`planResume` – review R2 of G5). */
  resumeTimer: ReturnType<typeof setTimeout> | null
  /** The app's moves to the front and back counted: a background's end never stops the sync of a later return. */
  turn: number
  /** The ICT Trade Journal's folder of this phone (IP15): found, read with the sync's runs – reading only. */
  ictj: PhoneIctj
  /**
   * The data folder found outside ICT Trade Journal's (T626): its id – one folder's (another found outside replaces it), kept for the
   * app's stay in front and the background after it. Only this answer is kept: forgotten when the app comes back to the front
   * (`foreground`) or any folder is found in ICTTJ's (review R1 of G1-5) – the next check asks OneDrive. A sync's run checks before it
   * pulls and again right before each push (`beforePush` in `startSync`): asked anew there when this answer was forgotten (or is another
   * folder's) or the app went to the background or back since the run's own check (`turn`) – a run held by OneDrive never sends on its
   * own check once a folder was found in ICTTJ's or the app moved to or from the front after it (review R2 of G1-5).
   */
  outside: string | null
  /**
   * The folders found in ICT Trade Journal's, counted (review R1 of G1-5): a check asked before one of them was found never keeps its
   * answer „outside” (asked again – it may be of before the folder moved); a sending that met one says why its changes wait (`unsentText`).
   */
  inside: number
  /** The latest folder found in ICT Trade Journal's: where ICTTJ's journal was – the folder in ICTTJ's or the journal in it (`unsentText`). */
  found: IctjOver | null
  /** The sign-in gone (H-4, T681): no notification is planned any more – a plan asked for before the reload is dropped. */
  signedOut: boolean
  /**
   * The plans given to iOS one after another (review R1 of G5): each waits for the one before – signing out's cancelling (`plan([])`)
   * comes after a plan under way, never overtaken by its list. Never rejected.
   */
  planning: Promise<void>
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
 * browser refuses it (a private window) or does not answer in `REOPEN_MS` (review R1 – the start never hangs) – said on every
 * screen (`memoryOnly`). A write it refuses stays in memory and goes to OneDrive all the same – the sync's line says why
 * (`StorageError`). A copy given up (`DROP_KEY` – review R2) is cleared first, never read; its clearing failed – memory, the mark
 * kept for the next start; the mark not readable – memory too (review R3: the copy may be given up, it is never read). The copy read
 * here (loaded); its read failing – memory too (review of the whole phone).
 */
async function storage(kv: KeyValue): Promise<{ db: PhoneDb | null; files: Vfs; state: SyncPersistence }> {
  const synced = (p: string) => p.startsWith(`${MIRROR}/`)
  const memory = async () => {
    set({ memoryOnly: true })
    const files = new Vfs(new MemoryPersistence(), { synced })
    await files.load()
    return { db: null, files, state: new MemorySyncPersistence() }
  }
  let db: PhoneDb
  try {
    db = await PhoneDb.open()
  } catch (e) {
    console.warn('IndexedDB niedostępne – lustro tylko w pamięci', e)
    return memory()
  }
  askPersistent()
  const files = new IdbVfsPersistence(db)
  const state = new IdbSyncPersistence(db)
  try {
    if ((await kv.get(DROP_KEY)) != null) {
      await files.clear()
      await state.clear()
      // Cleared on purpose – never „the copy gone” (T682).
      await kv.remove(COPIED_KEY)
      await kv.remove(DROP_KEY)
    }
  } catch (e) {
    console.error('porzucona kopia nie zniknęła z pamięci telefonu – lustro tylko w pamięci', e)
    return memory()
  }
  const onPersistError = (e: unknown) => console.error('pamięć telefonu nie zapisała zmian', e)
  const vfs = new Vfs(files, { synced, onPersistError })
  try {
    await vfs.load()
  } catch (e) {
    // Opened, but its copy not read (review of the whole phone): the copy in memory, said on every screen – the database's copy is left
    // as it is (nothing of it given up: its changes were never counted, the next start reads it).
    console.error('kopia folderu nie wczytała się z pamięci telefonu – lustro tylko w pamięci', e)
    return memory()
  }
  return { db, files: vfs, state }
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

/**
 * The start: the mirror, the account and the folder as they were; the sync once the folder is there. It never waits for a first copy
 * (H-1, T680): one broken off goes on beside the screens, which show its progress („Spróbuj ponownie”, „Inny folder”, „Wyloguj” when it
 * fails) – the screens are mounted beside the start (`main.tsx`), not after it.
 */
export async function startPhone(host: PhoneHost, platform: Platform): Promise<void> {
  const { db, files, state } = await storage(platform.kv)
  useVfs(files)
  await host.load()
  // The token kept by a version before 1.22.0 moves from Preferences to the keychain (no sign-in again); a removed install's is forgotten.
  await settleSecret(platform.kv, platform.secret)
  const auths = authStore(platform)
  const tokens = new TokenSource(platform.tokenHttp, `${platform.authority}/token`, auths)
  // Its own requests (choosing the folder) – nothing cuts their waits short: `SCREEN_WAIT_MAX_S` in all (review R2 of G5); a sync's and a
  // first copy's client (`withSleep`) – their `Sleeper`.
  const graph = new GraphClient({ http: platform.graphHttp, token: () => tokens.token(), renew: () => tokens.renew(), base: platform.graphBase, maxWaitS: SCREEN_WAIT_MAX_S })
  // ICTTJ's folder (IP15, T600): its own client, whose requests other than GET never leave the phone; its waits for OneDrive
  // (`Retry-After`) its own too – cut short when it stops (signing out – review R1 of 1.24.0).
  const ictjSleeper = new Sleeper()
  const ictjGraph = new GraphClient({ http: getOnly(platform.graphHttp), token: () => tokens.token(), renew: () => tokens.renew(), base: platform.graphBase, sleep: ictjSleeper.sleep })
  const ictj = new PhoneIctj({ kv: platform.kv, state, drive: ictjGraph, publish: (snap) => host.setIctj(snap), sleeper: ictjSleeper })
  host.ictjControl = { setDir: (dir) => ictj.setDir(dir) }
  await ictj.load()
  set({ frontAt: Date.now(), pulledAt: null })
  ctx = { host, platform, db, vfs: files, state, tokens, graph, engine: null, scheduler: null, ready: null, firstRun: null, firstSleeper: null, resumeTimer: null, turn: 0, ictj, outside: null, inside: 0, found: null, signedOut: false, planning: Promise.resolve() }
  // A change made here goes up after a moment (the scheduler of the folder open now).
  files.onLocalChange(() => ctx?.scheduler?.kick())
  const saved = await auths.get()
  const folder = await copyOwner(need(), await readFolder(platform))
  set({ account: saved?.account ?? null, clientId: saved?.clientId ?? platform.builtInClientId, folder })
  platform.onForeground((front) => void foreground(front))
  // The network back: a first copy broken off goes on (T576).
  if (typeof globalThis.addEventListener === 'function') globalThis.addEventListener('online', resumeFirstSync)
  // No sign-in (a new iPhone from a backup: the phone's values came back, the keychain's sign-in and the web app's storage did not – review
  // R1 of G5): the whole copy gone is said once signed in (`signIn`), never a folder's screen as if nothing was lost.
  if (!saved) return set({ phase: 'signin', copyGone: folder != null && !(await copyDone(need())) && (await copyGone(need(), folder)) })
  if (!folder) return set({ phase: 'folder' })
  // A folder copied before: the app works from the mirror at once (also offline), the sync catches up. A first copy broken
  // off (the app killed mid-way – fi.json may be there already) goes on first (T576).
  if (await copyDone(need())) {
    // The whole copy marked (T682 – also a copy of a build before the mark): never awaited, the app opens at once.
    void noteCopied(need(), folder)
    startSync(folder)
    return set({ phase: 'ready' })
  }
  // The whole copy gone from the phone's storage (T-4, D112 Q10): said – fetched again only with „Pobierz ponownie”.
  if (await copyGone(need(), folder)) return set({ phase: 'first-sync', copyGone: true, message: null, sync: IDLE })
  // In the background (H-1, T680): its screen shows the progress at once – minutes of a big folder or a slow network.
  void runFirstSync(folder)
}

/** The whole copy of this folder in the phone's database (T682): marked – never while the copy is in memory only. */
async function noteCopied(c: Ctx, folder: PhoneFolder): Promise<void> {
  if (!c.db) return
  try {
    const kv = c.platform.kv
    const marked = await kv.get(COPIED_KEY)
    if (marked == null || idOf(marked) !== idOf(folder.id)) await kv.set(COPIED_KEY, folder.id)
  } catch (e) {
    console.warn('znak pełnej kopii folderu nie zapisał się', e)
  }
}

/**
 * The whole copy of the folder chosen gone (T-4, D112 Q10, T682): the database opened, the mark of this folder's whole copy, and nothing
 * of a copy in it – no file, no pull (iOS cleared the web app's storage; a first copy broken off keeps its files or never had the mark).
 * The copy in memory only – never (its database is not read). The mark not readable – as before (copied anew).
 */
async function copyGone(c: Ctx, folder: PhoneFolder): Promise<boolean> {
  if (!c.db) return false
  try {
    const marked = await c.platform.kv.get(COPIED_KEY)
    return marked != null && idOf(marked) === idOf(folder.id) && !(await leftOver(c))
  } catch (e) {
    console.warn('znak pełnej kopii folderu nieczytelny', e)
    return false
  }
}

/** The copy gone from the phone (T-4, D112 Q10): what is lost and what stays – its screen's text above „Pobierz ponownie”. */
export function copyGoneText(path: string): string {
  return `Kopia folderu „${path}” zniknęła z pamięci telefonu – iOS mógł ją usunąć, np. przy braku miejsca. Zmiany z telefonu, które nie dotarły na OneDrive, przepadły; to, co jest na OneDrive, zostaje.`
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
    // The background's writes wait for a sync of now; ICTTJ's folder is read with it (T607).
    set({ frontAt: Date.now() })
    // The data folder's place asked again by the next run (T626): moved into ICTTJ's folder meanwhile – nothing more sent there.
    c.outside = null
    c.ictj.noteFront()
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

/**
 * The folder chosen, as the start takes it (review R3): the database holds another folder's copy (`COPY_KEY` – that one chosen while the
 * copy was in memory only) – none: choosing one asks about that copy (`chooseFolder` – its changes not sent counted, never cleared
 * unseen). None known (a build before it, or the database's copy gone) – the folder chosen is the copy's from now. Not readable – as before.
 */
async function copyOwner(c: Ctx, folder: PhoneFolder | null): Promise<PhoneFolder | null> {
  if (!folder) return null
  const kv = c.platform.kv
  try {
    const owner = await kv.get(COPY_KEY)
    const other = owner != null && idOf(owner) !== idOf(folder.id)
    // The copy in memory only: the database's copy stays whose it was.
    if (other && !c.db) return folder
    if (other && (await leftOver(c))) return null
    if (owner == null || other) await kv.set(COPY_KEY, folder.id)
  } catch (e) {
    console.warn('nie wiadomo, czyja jest kopia w pamięci telefonu – folder jak dotąd', e)
  }
  return folder
}

async function readFolder(platform: Platform): Promise<PhoneFolder | null> {
  const raw = await platform.kv.get(FOLDER_KEY)
  try {
    return raw ? (JSON.parse(raw) as PhoneFolder) : null
  } catch {
    return null
  }
}

/**
 * The sync of the folder open now stopped – the reading of its state and its run in progress ended first (one engine at a time
 * over the mirror; nothing of it lands in a mirror cleared after this).
 */
async function stopSync(): Promise<void> {
  const c = need()
  const s = c.scheduler
  const ready = c.ready
  c.scheduler = null
  c.engine = null
  c.ready = null
  // Its pull is no measure of the copy any more (another folder, a first copy of the same one): the next sync's run sets it again.
  set({ pulledAt: null })
  await ready
  await s?.stop()
}

/**
 * The sync of the folder: its state read first – every run waits for that (the start, the return to the front, „Synchronizuj
 * teraz”, the background's run – review R1); a failed read is said („błąd” with its cause) and read again by the next run, the
 * phone's storage failing there still sends the changes made here (`sendsUnready`). Stopped before the reading ended (another
 * folder, signed out) – it never starts.
 */
function startSync(folder: PhoneFolder): void {
  const c = need()
  void c.scheduler?.stop()
  // Its own waits for OneDrive (`Retry-After`): cut short when it stops (review R1).
  const sleeper = new Sleeper()
  const graph = c.graph.withSleep(sleeper.sleep)
  const engine = new SyncEngine({ vfs: c.vfs, graph, state: c.state, rootId: folder.id, apply: c.host.applyExternal })
  let reading: Promise<void> | null = null
  // The run under way began then; the last run that went through (its `lastSync`) – ICTTJ read after it (IP15).
  let runAt = 0
  let lastSync: string | null = null
  // The app's turn and the folders found in ICTTJ's when the run under way last passed its check (`checkOutside`; none – not yet in
  // this run): either changed before a push – the folder asked anew (review R2 of G1-5).
  let checked: { turn: number; inside: number } | null = null
  const outside = async (again: boolean): Promise<void> => {
    await checkOutside(c, graph, folder, { again })
    checked = { turn: c.turn, inside: c.inside }
  }
  const init = (): Promise<void> =>
    (reading ??= engine.init().catch((e: unknown) => {
      reading = null
      // The phone's storage in its own (Polish) words.
      if (e instanceof StorageError) throw e
      throw new Error(`Stan synchronizacji nie wczytał się: ${messageOf(e)}`)
    }))
  const scheduler = new SyncScheduler(engine, {
    onStatus: (sync) => {
      // Replaced (another folder, a first copy of the same one, signed out): its runs ending say nothing more (review of the whole phone).
      if (c.scheduler !== scheduler) return
      // A run failed: the copy may fall behind from now on – the background's writes wait for a run that goes through, not for the next
      // one only beginning („syncing”) nor for a sign-in again (`resume` – review of the whole phone).
      set(failedRun(sync) ? { sync, pulledAt: null } : { sync })
      // A run went through: its pull is of when it began (T607) – only with every file fetched (review R1 of 1.24.0); ICTTJ's folder
      // looked for or read with it (IP15) – the app in front only, not in the run before iOS suspends it.
      if (sync.state === 'idle' && sync.lastSync && sync.lastSync !== lastSync) {
        lastSync = sync.lastSync
        if (!sync.pullFailed) set({ pulledAt: runAt })
        if (c.host.foreground) c.ictj.afterSync()
        // The folder the window could not open: what this run brought may be the fix (TEL-3) – never during a first copy (T576).
        c.host.pulled()
      }
    },
    // The storage lost before is tried again; the saves the window sent finish first: their files go up in this run. The folder
    // outside ICT Trade Journal's (T626 – found in it: the run fails before anything is sent, whatever `sendsUnready` says). The
    // sync's state read (once – again after a failure).
    beforeRun: async () => {
      runAt = Date.now()
      checked = null
      c.db?.retry()
      await c.host.store?.idle()
      await outside(false)
      await init()
    },
    sendsUnready: (e) => e instanceof StorageError,
    // Right before each push (T626 – review R2 of G1-5): the pull may have waited minutes for OneDrive – the answer „outside” forgotten
    // meanwhile (another check found the folder in ICTTJ's, the app came back to the front), or the app went to the background or back
    // since this run's check: OneDrive asked again (else nothing asked); found in ICTTJ's – nothing sent, the run fails with the reason.
    beforePush: () => outside(!checked || checked.turn !== c.turn || checked.inside !== c.inside),
    sleeper
  })
  c.engine = engine
  c.scheduler = scheduler
  c.ready = init().then(
    () => {
      // Replaced meanwhile (another folder, signed out): this one never starts.
      if (c.scheduler !== scheduler) return
      set({ sync: { ...scheduler.status, pending: engine.pending() } })
      if (c.host.foreground) scheduler.start()
    },
    (e: unknown) => {
      if (c.scheduler !== scheduler) return
      console.error('stan synchronizacji nie wczytał się', e)
      // Said, never „zsynchronizowano”; the first run reads it again – its failure is tried again after a pause.
      set({ sync: { ...scheduler.status, state: 'error', progress: null, pending: engine.pending(), message: e instanceof Error ? e.message : String(e) }, pulledAt: null })
      if (c.host.foreground) scheduler.start()
    }
  )
}

/** A run that failed – no network, the sign-in, an error (review of the whole phone). */
const failedRun = (sync: SyncStatus): boolean => sync.state === 'offline' || sync.state === 'error' || sync.state === 'auth'

function messageOf(e: unknown): string {
  if (e instanceof NetworkError) return 'Brak połączenia z internetem – połącz się i spróbuj ponownie.'
  if (e instanceof AuthError || e instanceof SignInError) return e.message
  // Polish by its status and code; Graph's own (English) text to the console only (RD 2dd542cf).
  if (e instanceof GraphError) {
    warnGraphError('telefon', e)
    return graphErrorText(e)
  }
  return e instanceof Error ? e.message : String(e)
}

/**
 * The data folder outside ICT Trade Journal's (T626, H-5 – the computer refuses such a folder): no folder from it up to OneDrive's main
 * one holds ICTTJ's journal – else `InsideIctjError` (the computer's words): the choice refused, a sync's run fails before it sends
 * anything (found by its check before the pull – before it pulls too), the copy here stays. Asked once for the app's stay in front and
 * the background after it (`outside`); `again` – whatever was found before (a sending with no sync running); `item` – the folder's item
 * just read. The folder gone from OneDrive – nothing to check: the sync says that
 * (`RootGoneError`), asked again next time. The app gone to the background or back while it was asked (`turn` – iOS suspends it in
 * the middle): the folder may have moved meanwhile – asked again, its answer never kept nor acted on.
 *
 * The review R1 of G1-5: a folder found in ICTTJ's – whichever (the same one chosen again, refused) – forgets the answer „outside”
 * kept (else the sync's runs went on sending into it on that answer) and counts (`inside`); a check asked before that – its answer
 * „outside” may be of before the folder moved: asked again, never kept nor acted on (as with `turn`).
 *
 * The review R2 of G1-5: `again` also for a sync's push when the app's turn or the folders found in ICTTJ's changed since its run's
 * check (`beforePush` in `startSync`); what was found is kept (`found` – the changes left wait for the folder or for ICTTJ's journal
 * to move out, `unsentText`).
 */
async function checkOutside(c: Ctx, graph: GraphClient, folder: PhoneFolder, o: { item?: DriveItem; again?: boolean } = {}): Promise<void> {
  const id = idOf(folder.id)
  if (!o.again && c.outside === id) return
  const turn = c.turn
  const inside = c.inside
  const item = o.item ?? (await graph.item(folder.id))
  if (!item) return
  const found = await ictjOver(graph, item)
  if (found) {
    c.outside = null
    c.inside++
    c.found = found
    throw new InsideIctjError(found)
  }
  if (turn !== c.turn || inside !== c.inside) return checkOutside(c, graph, folder, { again: true })
  c.outside = id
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
    // Who signed in – asked with this token alone, nothing kept yet; its waits `SCREEN_WAIT_MAX_S` in all (review R2 of G5 – nothing cancels them).
    const probe = new GraphClient({ http: c.platform.graphHttp, token: async () => tokens.accessToken, renew: async () => false, base: c.platform.graphBase, maxWaitS: SCREEN_WAIT_MAX_S })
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
    } else if (folder && usePhone.getState().copyGone) {
      // The whole copy gone, found at a start with no sign-in (T682, review R1 of G5): said – fetched again only with „Pobierz ponownie”.
      set({ phase: 'first-sync', busy: false, message: null, sync: IDLE })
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
  // The same folder while OneDrive's wait for its first copy lasts (review R2 of G5): nothing asked – the wait said again (OneDrive's paths
  // are of any case).
  const { folder: kept, throttledUntil: until } = usePhone.getState()
  if (kept && until != null && Date.now() < until && kept.path.toLowerCase() === clean.toLowerCase()) {
    set({ busy: false, message: throttledText(until) })
    return false
  }
  set({ busy: true, message: null })
  try {
    const item = await c.graph.itemByPath(clean)
    if (!item || !item.folder) {
      set({ busy: false, message: clean ? `Na OneDrive nie ma folderu „${clean}”. Sprawdź nazwę (wielkość liter bez znaczenia).` : 'Wpisz nazwę folderu z danymi.' })
      return false
    }
    const fi = await c.graph.itemUnder(item.id, 'fi.json')
    if (!fi) {
      set({ busy: false, message: `W folderze „${clean}” nie ma pliku fi.json – to nie są dane Financial Intel. Budżet startuje na komputerze (Kreator startu) – uruchom go tam i poczekaj, aż OneDrive wyśle folder.` })
      return false
    }
    // ICT Trade Journal's folder or one in it – also FI's data beside ICTTJ's journal (T626): refused with the computer's words,
    // nothing chosen, the copy here as it was.
    await checkOutside(c, c.graph, { path: clean, id: item.id }, { item, again: true })
    const prev = usePhone.getState().folder
    // The folder open now (ids in either case – T573: kept as they came before 1.22.0).
    const same = prev != null && idOf(prev.id) === idOf(item.id)
    // Another folder: the changes made here go up first (as before signing out – `SIGN_OUT_WAIT_MS` at most); those left keep this
    // folder – never lost unseen (review of the whole phone).
    if (prev && !same) {
      const inside = c.inside
      const unsent = await sendFirst(c)
      if (unsent) {
        // Their sending found the folder open now in ICTTJ's (T626 – review R1 of G1-5): no network helps, they wait for it to move out
        // – or, ICTTJ's journal in the folder itself, for ICTTJ's data to move out of it (review R2 of G1-5). fi.json gone from OneDrive
        // (T640): they wait for the computer to write it again (review R3 of G2-4).
        set({ busy: false, message: unsentText(unsent, c.inside !== inside ? c.found : null, settingsWaitingIn(c.vfs)) })
        // Its first copy goes on by itself again at the end of OneDrive's wait (`sendFirst` gave it up).
        replanResume(c)
        return false
      }
    }
    // None chosen while a copy is there with changes not sent (no sign-out gave it up – its copy goes at the start, review R2): never
    // cleared unseen – signing out asks with their number.
    const left = !prev && (await leftOver(c))
    const unsent = left ? pendingIn(c.vfs) : 0
    if (unsent) {
      set({ busy: false, message: leftOverText(unsent) })
      return false
    }
    // Another folder, or a copy left with no folder chosen: the copy goes first, never mixed with this folder's. The copy in memory
    // only: the database's copy is not touched – it stays the copy of its folder (`COPY_KEY`), the next start with the database asks
    // about it (review R3; its changes were never counted here). With it goes the way back to the screen before (U-4, T683).
    if (prev ? !same : left) {
      set({ folderBack: null })
      await forgetMirror()
    }
    const folder = { path: clean, id: item.id }
    // The database's copy this folder's from now – once the old one is gone (a failure above leaves it whose it was).
    if (!usePhone.getState().memoryOnly) await c.platform.kv.set(COPY_KEY, item.id)
    await c.platform.kv.set(FOLDER_KEY, JSON.stringify(folder))
    set({ folder, busy: false })
    // One first copy at a time – also with one going on by itself (`resumeFirstSync`, „Spróbuj ponownie” – review of the whole phone).
    return await runFirstSync(folder)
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

/**
 * A first copy broken off (its screen, failed) goes on by itself – at the return to the app and when the network is back; not before the
 * end of the wait OneDrive asked for (`throttledUntil` – review R1 of G5), and at that end (`planResume` – review R2 of G5).
 */
function resumeFirstSync(): void {
  const s = usePhone.getState()
  if (!ctx || ctx.firstRun || s.phase !== 'first-sync' || !s.folder || s.busy) return
  if (s.sync.state !== 'offline' && s.sync.state !== 'error') return
  if (s.throttledUntil != null && Date.now() < s.throttledUntil) return
  void runFirstSync(s.folder)
}

/**
 * The first copy OneDrive asked to wait goes on by itself at the wait's end (review R2 of G5 – its screen says „wznowi się samo”), not only
 * at the return to the app or the network's; the timer fired early (the clock behind) – planned again for the rest. Cancelled by a new copy
 * and a copy given up – signing out, another folder (`endFirstRun`).
 */
function planResume(c: Ctx, until: number): void {
  unplanResume(c)
  c.resumeTimer = setTimeout(
    () => {
      c.resumeTimer = null
      if (Date.now() < until) planResume(c, until)
      else resumeFirstSync()
    },
    Math.max(0, until - Date.now())
  )
}

function unplanResume(c: Ctx): void {
  if (c.resumeTimer) clearTimeout(c.resumeTimer)
  c.resumeTimer = null
}

/** Signing out or another folder refused (nothing given up): the first copy's wait, if any, ends with its resume again. */
function replanResume(c: Ctx): void {
  const until = usePhone.getState().throttledUntil
  if (until != null) planResume(c, until)
}

/**
 * Beside the first copy's „Spróbuj ponownie” while OneDrive's wait lasts (review R1 of G5): its end in Warsaw's time, up to the full minute
 * (tapped at the time said, it is over).
 */
export function throttledText(until: number): string {
  return `OneDrive prosi o przerwę – spróbuj po ${warsawNow(new Date(Math.ceil(until / 60_000) * 60_000)).time}.`
}

/**
 * The first copy of the folder with its progress; then the app opens it. Broken off (no network, the app killed), it goes on
 * from the files it fetched; the folder opens only once a pull went through (`lastPull`, T576).
 */
async function firstSync(folder: PhoneFolder): Promise<boolean> {
  const c = need()
  const gone = usePhone.getState().copyGone
  set({ phase: 'first-sync', message: null, copyGone: false, folderBack: null, throttledUntil: null, sync: { ...IDLE, state: 'syncing', progress: { done: 0, total: 0 } } })
  unplanResume(c)
  const sleeper = new Sleeper()
  c.firstSleeper = sleeper
  try {
    // „Pobierz ponownie” (T682): the copy gone was said – this copy broken off goes on as any first copy, never said again.
    if (gone) await c.platform.kv.remove(COPIED_KEY).catch((e: unknown) => console.warn('znak pełnej kopii folderu nie zniknął', e))
    // A sync still running over the mirror (the same folder chosen again) ends first.
    await stopSync()
    // A copy whose earlier pull went through without fi.json (the ids in two cases, T573): its delta link would bring nothing
    // again – the folder is listed whole and compared (files of the same version stay).
    if (!(await c.host.hasFolder())) await c.state.set('deltaLink', undefined)
    // In the data store's turn (review of the whole phone): the same folder chosen again keeps its data store open – the window gets
    // what the copy brings (else it shows the data of before, and its next save meets the computer's file as a change from outside).
    // Its waits for OneDrive its own – cut short once the copy is given up (`endFirstRun`).
    const engine = new SyncEngine({ vfs: c.vfs, graph: c.graph.withSleep(sleeper.sleep), state: c.state, rootId: folder.id, apply: c.host.applyExternal })
    await engine.init()
    const res = await engine.pull((done, total) => set({ sync: { ...IDLE, state: 'syncing', progress: { done, total } } }))
    if (!(await c.host.hasFolder())) {
      // fi.json listed, but OneDrive did not give it: its own reason, not „check the folder on the computer”.
      const refused = res.failed.find((f) => f.rel === 'fi.json')
      throw new Error(refused ? `Nie udało się pobrać fi.json: ${refused.message}.` : 'Po pobraniu w folderze nie ma pliku fi.json – sprawdź folder na komputerze.')
    }
    startSync(folder)
    // The whole copy (T682): gone later from the phone's storage – said at the start.
    void noteCopied(c, folder)
    set({ phase: 'ready', sync: { ...IDLE, lastSync: new Date().toISOString() } })
    return true
  } catch (e) {
    // The sign-in refused: „auth” as the scheduler says it – the screen offers „Zaloguj ponownie”, not a retry failing the same way
    // (the phone's settings, which the error's own text names, are not reached from this screen).
    const auth = e instanceof AuthError || e instanceof SignInError
    const message = auth ? SIGN_IN_AGAIN_TEXT : messageOf(e)
    // OneDrive limiting the requests asked to wait (T687 – up to `RETRY_AFTER_MAX_MS`): nothing asks before its end (review R1 of G5); at
    // its end the copy goes on by itself (review R2 of G5) – unless it was given up (`endFirstRun`: signing out, another folder).
    const wait = askedWait(e)
    const until = wait ? Date.now() + wait : null
    set({ sync: { ...IDLE, state: auth ? 'auth' : e instanceof NetworkError ? 'offline' : 'error', message }, message, throttledUntil: until })
    if (until != null && c.firstSleeper === sleeper) planResume(c, until)
    return false
  } finally {
    if (c.firstSleeper === sleeper) c.firstSleeper = null
  }
}

/**
 * The first copy under way given up (signing out, another folder): its waits for OneDrive end now – a run waiting minutes of `Retry-After`
 * fails at once (review of the whole phone); done once it ended (one engine at a time over the mirror). Its resume at the end of OneDrive's
 * wait is cancelled, and its failure now plans none (review R2 of G5).
 */
async function endFirstRun(c: Ctx): Promise<void> {
  unplanResume(c)
  c.firstSleeper?.halt()
  c.firstSleeper = null
  await c.firstRun?.catch(() => undefined)
}

/** Again after a failed first copy. */
export function retryFirstSync(): Promise<boolean> {
  const folder = usePhone.getState().folder
  return folder ? runFirstSync(folder) : Promise.resolve(false)
}

export function syncNow(): Promise<void> {
  return need().scheduler?.syncNow() ?? Promise.resolve()
}

/** What „Synchronizuj teraz” came to (its run ended): done only with the sync idle, else its reason (review of the whole phone). */
export function syncNowText(sync: SyncStatus): { text: string; kind: 'success' | 'error' | 'info' } {
  if (sync.state === 'idle') return { text: 'Synchronizacja zakończona.', kind: 'success' }
  if (sync.state === 'syncing') return { text: 'Synchronizacja trwa…', kind: 'info' }
  const why = sync.state === 'offline' ? 'Brak połączenia z internetem.' : sync.state === 'auth' ? SIGN_IN_AGAIN_TEXT : 'Synchronizacja nie udała się.'
  return { text: sync.message ?? why, kind: 'error' }
}

/** The copy and the sync's state forgotten (another folder; signed out). The sync's run in progress ends first. */
async function forgetMirror(): Promise<void> {
  const c = need()
  // Cleared on purpose (T682): its first copy broken off is never „the copy gone” at the next start.
  await c.platform.kv.remove(COPIED_KEY).catch((e: unknown) => console.warn('znak pełnej kopii folderu nie zniknął', e))
  await stopSync()
  // A first copy under way writes nothing into the cleared mirror after this.
  await endFirstRun(c)
  await c.host.close()
  await c.vfs.reset()
  await c.state.clear()
  // ICTTJ's copy went with the state: written again by its next read (review R1 of 1.24.0).
  c.ictj.stateCleared()
}

/** A copy with no folder chosen (the folder's key lost): files in the mirror, or a pull's state. */
async function leftOver(c: Ctx): Promise<boolean> {
  if (c.vfs.entriesUnder(MIRROR).length) return true
  return (await c.state.get<string>('lastPull').catch(() => null)) != null
}

/** A copy with no folder chosen and changes not sent (`chooseFolder`): what to do with it. */
export function leftOverText(n: number): string {
  const changes = plural(n, 'niewysłaną zmianą', 'niewysłanymi zmianami', 'niewysłanymi zmianami')
  const lost = plural(n, 'zmiana przepadnie', 'zmiany przepadną', 'zmian przepadnie')
  return `Na telefonie została kopia folderu z ${n} ${changes}, a żaden folder nie jest wybrany. Wyloguj się, aby ją usunąć (${n} ${lost}) – potem wybierz folder.`
}

/**
 * Another folder chosen while changes made here did not reach OneDrive (review of the whole phone): the folder stays. `ictj` – their
 * sending found the folder open now in ICT Trade Journal's (T626): no network helps – they wait on a computer for the folder to move out
 * of ICTTJ's (review R1 of G1-5) or, ICTTJ's journal in the folder itself (`inside` false – M-3 a), for ICTTJ's data to move out of it
 * (review R2 of G1-5 – never „removed”: ICTTJ's journal is the user's too). `settings` – fi.json gone from OneDrive, kept here waiting
 * for the computer's new one (`settingsWaitingIn`, T640): a change of the settings is never sent as a new fi.json, and once it is gone
 * too long nothing is – no network helps, the computer writing it does (review R3 of G2-4).
 */
export function unsentText(n: number, ictj: Pick<IctjOver, 'inside'> | null = null, settings = false): string {
  const changes = plural(n, 'zmiana nie dotarła', 'zmiany nie dotarły', 'zmian nie dotarło')
  const them = n === 1 ? 'ją' : 'je'
  if (!ictj && settings) {
    const wait = n === 1 ? 'zmiana czeka' : 'zmiany czekają'
    return `${n} ${changes} na OneDrive – folder się nie zmienił. Na OneDrive brakuje pliku ustawień fi.json: ${wait} na telefonie, aż komputer zapisze go ponownie (otwórz tam Financial Intel z tym folderem danych) – albo wyloguj się, aby ${them} porzucić.`
  }
  if (ictj) {
    const wait = n === 1 ? 'Zmiana czeka' : 'Zmiany czekają'
    const until = ictj.inside
      ? 'folder budżetu zostanie przeniesiony poza folder ICT Trade Journal'
      : 'dane ICT Trade Journal (journal.json) zostaną przeniesione z folderu budżetu'
    return `${n} ${changes} na OneDrive – folder się nie zmienił. ${wait} na telefonie, aż ${until} na komputerze – albo wyloguj się, aby ${them} porzucić.`
  }
  return `${n} ${changes} na OneDrive – folder się nie zmienił. Połącz się z siecią i spróbuj ponownie albo wyloguj się, aby ${them} porzucić.`
}

/**
 * The changes made here sent before the copy goes (another folder – review of the whole phone): as before signing out – a first copy
 * under way ends first, a run of the sync (or one push with none running) waits for OneDrive `SIGN_OUT_WAIT_MS` at most. The changes left.
 */
async function sendFirst(c: Ctx): Promise<number> {
  if (!pendingIn(c.vfs)) return 0
  await c.vfs.flushed().catch(() => undefined)
  await endFirstRun(c)
  if (c.scheduler) await c.scheduler.syncWithin(SIGN_OUT_WAIT_MS)
  else await sendOnce(c, SIGN_OUT_WAIT_MS)
  return pendingIn(c.vfs)
}

/**
 * Changes not on OneDrive yet (signing out would lose them): the data files changed in the copy – also with no sync running (a
 * first copy broken off, the sign-in's screens); the phone's presence is none (review R1).
 */
export function pendingChanges(): number {
  return pendingIn(need().vfs)
}

/**
 * The changes made here sent once with no sync running (a first copy broken off, the sign-in's screens – review R1): what it can;
 * its failure is told in the console only – the question counts what is left. Its waits for OneDrive end after `ms` (review R2).
 */
async function sendOnce(c: Ctx, ms: number): Promise<void> {
  const folder = usePhone.getState().folder
  if (!folder || !pendingIn(c.vfs)) return
  const sleeper = new Sleeper()
  const timer = setTimeout(() => sleeper.halt(), ms)
  const graph = c.graph.withSleep(sleeper.sleep)
  const engine = new SyncEngine({ vfs: c.vfs, graph, state: c.state, rootId: folder.id, apply: c.host.applyExternal })
  try {
    // Never into ICT Trade Journal's folder (T626) – asked now: no sync's run checked it lately.
    await checkOutside(c, graph, folder, { again: true })
    await engine.init()
    await engine.push()
  } catch (e) {
    console.warn('wysłanie zmian przed wylogowaniem nie udało się', e)
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Signed out: the account, the folder and the copy gone from the phone; the app starts afresh. `lose` – the changes the
 * question said would be lost (T576): a run goes first (what it can, it sends – with no sync running, one push); more left
 * after it than said – nothing signed out, their number back to ask again.
 *
 * Review R1: the sync stops first (no renewal of the token lands after the sign-in goes), then the sign-in goes – refused (the
 * keychain, the phone's values) – nothing signed out: the copy, the folder and the sync as they were, the error to the screen.
 * Then the folder and the copy – whatever of them fails, the app starts afresh all the same.
 *
 * Review R2: the run first waits for OneDrive `SIGN_OUT_WAIT_MS` at most (`Retry-After`), then the changes left are counted. A removal
 * of the sign-in that reported a failure while the sign-in is gone (its token removed, whose it was not) – the sign-out goes on. The
 * copy is given up first (`DROP_KEY` – cleared at the next start before it is read, whatever of the clearing here fails); the mark not
 * written – the folder stays chosen unless the copy was cleared (never a copy left with no folder whose it is).
 *
 * Review R3: the copy in memory only – the database's copy is not given up (its changes were never counted): no mark, the folder stays
 * chosen (the next start with the database opens that copy after signing in – or asks about it, when it is another folder's). A sign-in
 * whose removal failed is gone only when read so (`signedIn` – the keychain not readable: kept, the sign-out fails).
 *
 * Review R1 of 1.24.0: ICTTJ's reading stops next (its read in progress ended – none of its requests renews the token after this),
 * then the token source forgets (a renewal begun before writes no sign-in back), and only then the sign-in goes; refused – ICTTJ's
 * folder is read again.
 */
export async function signOut(opts: { lose?: number } = {}): Promise<number | null> {
  const c = need()
  if (opts.lose != null) {
    await c.vfs.flushed().catch(() => undefined)
    // A first copy under way ends first (one engine at a time over the mirror) – its waits for OneDrive cut short.
    await endFirstRun(c)
    if (c.scheduler) await c.scheduler.syncWithin(SIGN_OUT_WAIT_MS)
    else await sendOnce(c, SIGN_OUT_WAIT_MS)
    const pending = pendingChanges()
    if (pending > opts.lose) {
      replanResume(c)
      return pending
    }
  }
  const folder = usePhone.getState().folder
  const running = c.scheduler != null
  await stopSync()
  await endFirstRun(c)
  await c.ictj.stop()
  await c.tokens.forget()
  const auths = authStore(c.platform)
  try {
    await auths.set(null)
  } catch (e) {
    // Gone all the same (the keychain's token removed, the phone's values refused the rest): signed out. Not readable – kept.
    const kept = await auths.signedIn().catch(() => true)
    if (kept) {
      c.ictj.resume()
      if (folder && running) startSync(folder)
      replanResume(c)
      throw e
    }
    console.warn('wylogowanie: logowanie usunięte mimo błędu', e)
  }
  const failed = (e: unknown) => console.error('wylogowanie: folder albo kopia nie zniknęły – start od nowa', e)
  // ICTTJ's folder: nothing more read, its choice forgotten (another account may sign in) – its copy goes with the state.
  await c.ictj.forget().catch(failed)
  // The notifications planned ahead – the payments' names and amounts, up to 7 days, on the lock screen too (H-4, T681): cancelled,
  // none planned again nor shown by the window before the reload (review R2 of G5), their trace in the window's storage forgotten. After a
  // plan under way (review R1 of G5 – its list never lands after the cancelling) – waited for `SIGN_OUT_WAIT_MS` at most, as the
  // cancelling itself (review R2 of G5: a plugin that never answers never holds the sign-out); the ones delivered removed last.
  c.signedOut = true
  c.host.silence()
  // One after the other, each with its own limit (review R3 of G5: a slow plan never eats the cancelling's time).
  await within(c.planning, SIGN_OUT_WAIT_MS)
  const cancelled = c.platform.notifications.plan([])
  c.planning = cancelled.catch(() => undefined)
  await within(
    cancelled.catch((e: unknown) => console.error('wylogowanie: zaplanowane powiadomienia nie zniknęły', e)),
    SIGN_OUT_WAIT_MS
  )
  // The delivered ones now too (review R3 of G5: a storage step that hangs never keeps them) – and again last.
  const clearDelivered = () =>
    within(
      c.platform.notifications.clearDelivered().catch((e: unknown) => console.error('wylogowanie: dostarczone powiadomienia nie zniknęły', e)),
      SIGN_OUT_WAIT_MS
    )
  await clearDelivered()
  forgetNotices()
  // The copy is given up on purpose: never „the copy gone” (T682).
  await c.platform.kv.remove(COPIED_KEY).catch(failed)
  const memoryOnly = usePhone.getState().memoryOnly
  const marked =
    !memoryOnly &&
    (await c.platform.kv.set(DROP_KEY, '1').then(
      () => true,
      (e: unknown) => {
        failed(e)
        return false
      }
    ))
  const forgetFolder = () => c.platform.kv.remove(FOLDER_KEY).catch(failed)
  if (marked) await forgetFolder()
  await c.host.close().catch(failed)
  let cleared = !memoryOnly
  for (const step of [() => c.vfs.reset(), () => c.state.clear()])
    await step().catch((e: unknown) => {
      cleared = false
      failed(e)
    })
  if (!marked && cleared) await forgetFolder()
  // Last before the reload (review R2 of G5): a notification shown meanwhile (one under way when the sign-in went) goes too.
  await clearDelivered()
  location.reload()
  return null
}

/** `p` settled – or `ms` passed (a plugin that never answers – review R2 of G5); never rejected. */
function within(p: Promise<unknown>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const limit = new Promise<void>((resolve) => (timer = setTimeout(resolve, ms)))
  const settled = p.then(
    () => undefined,
    () => undefined
  )
  return Promise.race([settled, limit]).finally(() => clearTimeout(timer))
}

/** A sign-out that failed (the copy not cleared, the sign-in kept): its cause on the screen, never only in the console. */
export function signOutFailed(e: unknown): string {
  console.error('wylogowanie nie udało się', e)
  const message = `Nie udało się wylogować: ${messageOf(e)}`
  set({ message })
  return message
}

/** The plan of the notifications and the keys shown, kept in the window's storage (H-4, T681). */
function forgetNotices(): void {
  for (const key of [NOTICE_PLANNED_KEY, NOTICE_SENT_KEY]) {
    try {
      globalThis.localStorage?.removeItem(key)
    } catch (e) {
      console.warn('powiadomienia: ślad planu nie zniknął', e)
    }
  }
}

/**
 * Another folder: to the folder's screen (the copy goes once another folder is chosen) – with its way back to the screen it came from
 * (U-4, T683: the window or the first copy's screen), no network needed.
 */
export function changeFolder(): void {
  const s = usePhone.getState()
  const back = s.phase === 'ready' || s.phase === 'first-sync' ? s.phase : s.phase === 'folder' ? s.folderBack : null
  set({ phase: 'folder', message: null, folderBack: back })
}

/** „Wróć” of the folder's screen (U-4, T683): the folder, its copy and its sync as they were – not while a folder is being chosen. */
export function backFromFolder(): void {
  const s = usePhone.getState()
  if (s.phase !== 'folder' || !s.folderBack || s.busy) return
  set({ phase: s.folderBack, folderBack: null, message: null })
  // Back to the broken-off first copy (review R3 of G5): the resume OneDrive's pause made due meanwhile goes now.
  if (s.folderBack === 'first-sync' && s.throttledUntil != null && Date.now() >= s.throttledUntil) resumeFirstSync()
}

/** The ICT Trade Journal's folder of this phone (IP15): its screen's search, choice, reading. */
export function phoneIctj(): PhoneIctj {
  return need().ictj
}

export { ICTJ_CHOICE_KEY }

/**
 * The planned notifications replaced (IP0.4) – none once signed out (H-4, T681: the reload follows). One plan at a time, after the ones
 * asked for before (review R1 of G5 – signing out's cancelling comes after it). True – planned and still signed in (the plan is to be
 * kept); false – dropped, or signed out meanwhile (its trace never written: signing out forgot it). A failure once signed out – false.
 */
export function planNotifications(list: Parameters<Platform['notifications']['plan']>[0]): Promise<boolean> {
  const c = need()
  const run = c.planning.then(async () => {
    if (c.signedOut) return false
    try {
      await c.platform.notifications.plan(list)
    } catch (e) {
      // Signed out meanwhile: its cancelling follows – nothing of this plan counted on.
      if (!c.signedOut) throw e
      console.warn('plan powiadomień przerwany wylogowaniem', e)
      return false
    }
    return !c.signedOut
  })
  c.planning = run.then(
    () => undefined,
    () => undefined
  )
  return run
}

export function phoneVersion(): string {
  return need().platform.version
}

export function isNative(): boolean {
  return need().platform.native
}
