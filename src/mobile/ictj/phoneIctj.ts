/**
 * The ICT Trade Journal's folder of this phone (IP15, D109 – T601–T604): found by the phone itself after its first sync
 * (`find.ts` – a folder of `journal.json` in the main folder of OneDrive or one level below), or chosen by hand in
 * „Telefon”; read with the sync's runs while the app is in front (every `ICTJ_REFRESH_MS`, and at the first run after the
 * app came back – `noteFront`), its snapshot given to the window (`PhoneHost.setIctj` – the computers' `ictjState`,
 * `onIctj`). Without a folder read the docking stays on a computer (the screens say so). Only reading – `copy.ts`.
 *
 * The choice is this phone's (`ICTJ_CHOICE_KEY` in its values: forgotten when signing out); the copy lives in the sync's
 * state (cleared with it). A read of a folder no longer chosen publishes nothing.
 *
 * The review R1 of 1.24.0: stopping (signing out) cuts short the waits OneDrive asked for (`sleeper`) and the read and the search
 * ask nothing more (`IctjStopped`); a read or a search of a choice since replaced stops too and keeps nothing; a sign-out that
 * failed lets the reading go on (`resume`); only a whole read moves `okAt` (`IctjRead.fresh`).
 *
 * The review of the whole phone (1.24.0): a folder typed by hand is checked as a read is – stopping waits for it and it asks nothing
 * more once stopped; after stopping no choice is kept or shown any more (`save` – a choice made just before signing out never comes back
 * after its removal).
 */
import { create } from 'zustand'
import { EMPTY_ICTJ, type IctjSnapshot } from '@shared/ictj'
import type { KeyValue } from '../host/host'
import type { SyncPersistence } from '../sync/state'
import { AuthError, GraphError, graphErrorText, idOf, warnGraphError, type Sleeper } from '../sync/graph'
import { NetworkError } from '../sync/http'
import { IctjCopy, IctjStopped, type IctjDrive, type IctjFolder } from './copy'
import { findIctjFolders, ictjFolderAt, type IctjFinderDrive } from './find'

/** This phone's choice of the ICTTJ folder (Preferences). */
export const ICTJ_CHOICE_KEY = 'fi.phone.ictj'
/** How often the folder is read with the sync's runs (the app in front): a payout comes to the phone within minutes. */
export const ICTJ_REFRESH_MS = 2 * 60_000
/** A search that failed (no connection, OneDrive's trouble) is tried again with a sync after this. */
const SEARCH_RETRY_MS = 10 * 60_000

type Choice = { kind: 'folder'; id: string; path: string; auto: boolean } | { kind: 'none' } | { kind: 'off' }

export type PhoneIctjMode = 'unknown' | 'folder' | 'none' | 'off'

export interface PhoneIctjState {
  /** A folder read; none found ('none'); not to be used ('off'); not looked for yet ('unknown'). */
  mode: PhoneIctjMode
  folder: IctjFolder | null
  /** Found by the phone itself (else chosen by hand). */
  auto: boolean
  searching: boolean
  reading: boolean
  /** Several folders found: the user picks one. */
  candidates: IctjFolder[]
  /** Why the last read or search failed (the snapshot kept meanwhile); null – it went through. */
  problem: string | null
  /** A folder typed by hand refused (not there, not ICTTJ's). */
  message: string | null
  /**
   * When the last read that went through whole began (ms): the background's writes want one since the app came to the front (T607).
   * A read with a file OneDrive refused to give or a folder not listed moves it not (review R1 of 1.24.0).
   */
  okAt: number | null
}

const INITIAL: PhoneIctjState = { mode: 'unknown', folder: null, auto: false, searching: false, reading: false, candidates: [], problem: null, message: null, okAt: null }

export const usePhoneIctj = create<PhoneIctjState>(() => INITIAL)

export interface PhoneIctjDeps {
  kv: KeyValue
  /** The sync's state of the phone (the copy's files – `ICTJ_COPY_KEY`). */
  state: Pick<SyncPersistence, 'get' | 'set'>
  /** OneDrive, reading only (`GraphClient` over `getOnly`). */
  drive: IctjDrive & IctjFinderDrive
  /** The snapshot for the window (`PhoneHost.setIctj`). */
  publish: (snap: IctjSnapshot) => void
  /** The waits of `drive`'s requests (`Retry-After` – up to 120 s each): cut short by `stop()` (review R1 of 1.24.0). */
  sleeper?: Sleeper
  now?: () => number
}

/** An error as the user reads it – Graph's in Polish by its status and code, its own (English) text to the console only. */
function messageOf(e: unknown): string {
  if (e instanceof NetworkError || e instanceof AuthError) return e.message
  if (e instanceof GraphError) {
    warnGraphError('folder ICTTJ', e)
    return graphErrorText(e)
  }
  return e instanceof Error ? e.message : String(e)
}

function choiceOf(raw: string | null): Choice | null {
  if (!raw) return null
  try {
    const c = JSON.parse(raw) as Partial<Choice> & { id?: unknown; path?: unknown; auto?: unknown }
    if (c.kind === 'folder' && typeof c.id === 'string' && typeof c.path === 'string') return { kind: 'folder', id: c.id, path: c.path, auto: c.auto === true }
    if (c.kind === 'none' || c.kind === 'off') return { kind: c.kind }
  } catch {
    /* unreadable – looked for again */
  }
  return null
}

const set = (patch: Partial<PhoneIctjState>) => usePhoneIctj.setState(patch)

export class PhoneIctj {
  private choice: Choice | null = null
  private readonly copy: IctjCopy
  private readonly now: () => number
  /** When the last read began (ms). */
  private readAt = 0
  /** A read wanted with the next sync's run whatever the time (the start, a return to the front). */
  private stale = true
  private reading: Promise<void> | null = null
  /**
   * Every read still running (one of a choice since replaced too), a folder typed by hand being checked, a choice being written: signing
   * out waits for them – none writes the copy or the choice after.
   */
  private readonly inflight = new Set<Promise<void>>()
  private searching: Promise<void> | null = null
  /** Looked for in this run of the app (several found – the user picks; none – „Szukaj ponownie”). */
  private searched = false
  private searchFailedAt = Number.NEGATIVE_INFINITY
  /** Each choice its own: a read or a search of a choice since replaced publishes nothing. */
  private generation = 0
  private stopped = false
  private snapshot: IctjSnapshot = EMPTY_ICTJ

  constructor(private readonly d: PhoneIctjDeps) {
    this.copy = new IctjCopy({ drive: d.drive, state: d.state })
    this.now = d.now ?? Date.now
    usePhoneIctj.setState(INITIAL, true)
  }

  /** The choice kept on this phone and the copy of its folder (shown at once – also with no connection). */
  async load(): Promise<void> {
    this.choice = choiceOf(await this.d.kv.get(ICTJ_CHOICE_KEY).catch(() => null))
    this.show()
    const c = this.choice
    if (c?.kind !== 'folder') return this.publish(EMPTY_ICTJ)
    const kept = await this.copy.load(c).catch(() => null)
    this.publish(kept ?? EMPTY_ICTJ)
  }

  private show(patch: Partial<PhoneIctjState> = {}): void {
    const c = this.choice
    set({ mode: c?.kind ?? 'unknown', folder: c?.kind === 'folder' ? { id: c.id, path: c.path } : null, auto: c?.kind === 'folder' && c.auto, ...patch })
  }

  /** The app back in front: the folder read with the next sync's run (whatever the time since the last). */
  noteFront(): void {
    this.stale = true
  }

  /**
   * A sync's run went through (the app in front): the folder looked for once (not chosen yet), else read when due – the
   * same moment OneDrive answers the data folder's sync.
   */
  afterSync(): void {
    if (this.stopped) return
    const c = this.choice
    if (!c) {
      if (!this.searched && !this.searching && this.now() - this.searchFailedAt >= SEARCH_RETRY_MS) void this.search()
      return
    }
    if (c.kind !== 'folder' || this.reading) return
    if (!this.stale && this.now() - this.readAt < ICTJ_REFRESH_MS) return
    void this.refreshNow()
  }

  /** Still wanted: not stopped, the choice of `generation` not replaced. */
  private live(generation: number): () => boolean {
    return () => !this.stopped && generation === this.generation
  }

  /** The folder read now (one read at a time; none while no folder is chosen). */
  refreshNow(): Promise<void> {
    if (this.reading) return this.reading
    const c = this.choice
    if (this.stopped || c?.kind !== 'folder') return Promise.resolve()
    const generation = this.generation
    const live = this.live(generation)
    const began = this.now()
    this.stale = false
    this.readAt = began
    set({ reading: true })
    const run = (async () => {
      const r = await this.copy.refresh(c, undefined, live)
      if (!live()) return
      this.publish(r.snap)
      set({ problem: r.problem, ...(r.fresh ? { okAt: began } : {}) })
    })()
      .catch((e: unknown) => {
        if (!(e instanceof IctjStopped) && live()) set({ problem: messageOf(e) })
      })
      .finally(() => {
        this.inflight.delete(run)
        if (this.reading === run) this.reading = null
        set({ reading: this.reading != null })
      })
    this.reading = run
    this.inflight.add(run)
    return run
  }

  /**
   * The folders of the account looked for (D109): one – read from now; several – the user picks (`candidates`); none – said.
   * A folder chosen stays when nothing is found (the search's index may lag) or several are.
   */
  search(): Promise<void> {
    if (this.searching) return this.searching
    if (this.stopped) return Promise.resolve()
    const generation = this.generation
    set({ searching: true, message: null })
    const run = (async () => {
      let found: IctjFolder[]
      try {
        found = await findIctjFolders(this.d.drive, this.live(generation))
      } catch (e) {
        // Stopped (signing out, a folder chosen meanwhile): no failure – nothing said, nothing to try again.
        if (e instanceof IctjStopped) return
        this.searchFailedAt = this.now()
        if (generation === this.generation) set({ problem: `Nie udało się poszukać folderu ICT Trade Journal: ${messageOf(e)}` })
        return
      }
      this.searched = true
      if (this.stopped || generation !== this.generation) return
      const c = this.choice
      if (found.length === 1) {
        if (c?.kind === 'folder' && idOf(c.id) === idOf(found[0]!.id)) return set({ candidates: [], problem: null })
        await this.use(found[0]!, true)
        return
      }
      set({ candidates: found, problem: null })
      if (!found.length && c?.kind !== 'folder') await this.save({ kind: 'none' })
    })().finally(() => {
      if (this.searching === run) this.searching = null
      set({ searching: false })
    })
    this.searching = run
    return run
  }

  /**
   * A folder typed by hand: checked (there, holding `journal.json`), then read; false – refused with the reason (`message`), or stopped
   * meanwhile (signing out – nothing asked or kept after: review of the whole phone). The user's choice: a search under way gives way to it.
   */
  choose(typed: string): Promise<boolean> {
    return this.track(this.checkAndUse(typed))
  }

  private async checkAndUse(typed: string): Promise<boolean> {
    const live = () => !this.stopped
    if (!live()) return false
    set({ message: null })
    let r: IctjFolder | { error: string }
    try {
      r = await ictjFolderAt(this.d.drive, typed, live)
    } catch (e) {
      if (!(e instanceof IctjStopped) && live()) set({ message: messageOf(e) })
      return false
    }
    if (!live()) return false
    if ('error' in r) {
      set({ message: r.error })
      return false
    }
    return this.use(r, false)
  }

  /** This folder read from now (found, picked from the list, typed); false – stopped (nothing chosen). */
  async use(folder: IctjFolder, auto = false): Promise<boolean> {
    const c = this.choice
    const same = c?.kind === 'folder' && idOf(c.id) === idOf(folder.id)
    if (!(await this.save({ kind: 'folder', id: folder.id, path: folder.path, auto }))) return false
    set({ candidates: [], message: null, ...(same ? {} : { problem: null, okAt: null }) })
    // Another folder: nothing of the former one shown meanwhile.
    if (!same) this.publish(EMPTY_ICTJ)
    await this.refreshNow()
    return true
  }

  /** „Nie używaj”: no folder read on this phone (the docking stays on a computer). */
  async turnOff(): Promise<void> {
    if (!(await this.save({ kind: 'off' }))) return
    set({ candidates: [], problem: null, message: null, okAt: null })
    this.publish(EMPTY_ICTJ)
  }

  /** The window's choice (`ictjSetDir`): a folder typed – its snapshot; refused – the reason as an error; null – off. */
  async setDir(dir: string | null): Promise<IctjSnapshot> {
    if (dir == null) {
      await this.turnOff()
      return EMPTY_ICTJ
    }
    if (!(await this.choose(dir))) throw new Error(usePhoneIctj.getState().message ?? 'Nie udało się wybrać folderu ICT Trade Journal.')
    return this.current()
  }

  /** The snapshot published last. */
  current(): IctjSnapshot {
    return this.snapshot
  }

  private publish(snap: IctjSnapshot): void {
    this.snapshot = snap
    this.d.publish(snap)
  }

  /** Work signing out waits for (`stop`): none of it writes after the choice is forgotten. */
  private track<T>(work: Promise<T>): Promise<T> {
    const done = work.then(
      () => undefined,
      () => undefined
    )
    this.inflight.add(done)
    void done.then(() => this.inflight.delete(done))
    return work
  }

  /** The choice kept; false – stopped (signing out): nothing chosen, shown or written (review of the whole phone). */
  private async save(c: Choice): Promise<boolean> {
    if (this.stopped) return false
    this.generation++
    // A read of the former choice still running publishes nothing; the new one reads at once.
    this.reading = null
    this.choice = c
    this.show()
    try {
      await this.track(this.d.kv.set(ICTJ_CHOICE_KEY, JSON.stringify(c)))
    } catch (e) {
      // Kept for this run of the app; the next start looks again.
      console.warn('wybór folderu ICTTJ nie zapisał się na telefonie', e)
    }
    return true
  }

  /**
   * Signing out: nothing more read or published – the waits OneDrive asked for cut short, no request more (review R1 of 1.24.0);
   * done once the read and the search in progress ended.
   */
  async stop(): Promise<void> {
    this.stopped = true
    this.generation++
    this.d.sleeper?.halt()
    await Promise.all([...this.inflight, this.searching].map((p) => p?.catch(() => undefined)))
  }

  /** A sign-out that failed (the sign-in kept – review R1 of 1.24.0): read again, at the next sync's run. */
  resume(): void {
    this.stopped = false
    this.stale = true
    this.d.sleeper?.resume()
  }

  /** The sync's state cleared (another data folder): the copy written there again by the next read, changed or not. */
  stateCleared(): void {
    this.copy.forgetKept()
  }

  /** This phone's choice forgotten (signing out). */
  async forget(): Promise<void> {
    await this.stop()
    await this.d.kv.remove(ICTJ_CHOICE_KEY)
  }
}
