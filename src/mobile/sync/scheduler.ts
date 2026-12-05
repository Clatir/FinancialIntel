/**
 * When the phone syncs (T306): a change made here goes up after a moment, OneDrive is asked every half minute while the
 * app is in front, at its return to the front and on demand; one run at a time (pull, then push). Without a connection
 * it waits longer each time; a sign-in needed stops it until the user signs in again.
 *
 * Adapted from RegulatedDay src/mobile/sync/scheduler.ts @ eb54cd3: `stop()` waits for the run in progress (each request has
 * its limit of time – T574); going to the background sends first (T575); a pull that failed still sends the changes made here
 * (`If-Match` keeps OneDrive's newer versions) – not without a connection or a sign-in, into a folder gone, nor while OneDrive
 * limits the requests; the files a pull could not fetch are told in the status (T573).
 */
import { AuthError, GraphError, isThrottled } from './graph'
import { NetworkError } from './http'
import { SignInError } from './auth'
import { RootGoneError, type FailedFile, type SyncEngine } from './engine'

export type SyncState = 'idle' | 'syncing' | 'offline' | 'auth' | 'error'

export interface SyncStatus {
  state: SyncState
  /** Local changes not on OneDrive yet. */
  pending: number
  /** The last run that went through (ISO). */
  lastSync: string | null
  message: string | null
  /** The first copy of the folder: files read of all. */
  progress: { done: number; total: number } | null
  /** Copies made of this phone's changes that met a computer's – the latest run's. */
  copies: string[]
}

export interface SchedulerOptions {
  intervalMs?: number
  debounceMs?: number
  /** Waits after failures (offline, a server's error), the longest last. */
  backoffMs?: number[]
  onStatus?: (s: SyncStatus) => void
  /** Before each run: the data store's saves in flight finish first (their files go up in this run). */
  beforeRun?: () => Promise<void>
}

/** A failure after which the changes made here still go up (the pull failed, the push could go on). */
const sendsAnyway = (e: unknown): boolean => !(e instanceof NetworkError || e instanceof AuthError || e instanceof SignInError || e instanceof RootGoneError || isThrottled(e))

/** The files a pull could not fetch, in one line of the status (they are asked for again in the next run). */
export function failedText(failed: readonly FailedFile[]): string | null {
  if (!failed.length) return null
  const first = failed[0]!
  const more = failed.length > 1 ? ` (i ${failed.length - 1} więcej)` : ''
  return `Nie udało się pobrać ${failed.length} ${failed.length === 1 ? 'pliku' : 'plików'}: ${first.rel} – ${first.message}${more}`
}

export class SyncScheduler {
  status: SyncStatus = { state: 'idle', pending: 0, lastSync: null, message: null, progress: null, copies: [] }
  private timer: ReturnType<typeof setTimeout> | null = null
  private interval: ReturnType<typeof setInterval> | null = null
  private running: Promise<void> | null = null
  private again = false
  /** The run asked for meanwhile sends first (`syncNow(true)` – the background, T575). */
  private againPushFirst = false
  private failures = 0
  private stopped = true
  private readonly intervalMs: number
  private readonly debounceMs: number
  private readonly backoff: number[]

  constructor(
    private readonly engine: SyncEngine,
    private readonly o: SchedulerOptions = {}
  ) {
    this.intervalMs = o.intervalMs ?? 30_000
    this.debounceMs = o.debounceMs ?? 1500
    this.backoff = o.backoffMs ?? [10_000, 30_000, 60_000, 120_000]
  }

  private set(patch: Partial<SyncStatus>): void {
    this.status = { ...this.status, ...patch }
    this.o.onStatus?.(this.status)
  }

  /** Asking OneDrive regularly (the app in front). */
  start(): void {
    this.stopped = false
    if (!this.interval) this.interval = setInterval(() => void this.syncNow(), this.intervalMs)
    void this.syncNow()
  }

  /**
   * The app in the background, another folder, signing out: no asking any more; done once the run in progress ended (each
   * request has its limit of time – `fetchHttp`, T574). No run asked for meanwhile follows it.
   */
  async stop(): Promise<void> {
    this.stopped = true
    this.again = false
    this.againPushFirst = false
    if (this.interval) clearInterval(this.interval)
    this.interval = null
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    while (this.running) await this.running.catch(() => undefined)
  }

  /** A change made here: up after a moment (several changes at once go together). */
  kick(): void {
    this.set({ pending: this.engine.pending() })
    if (this.stopped || this.status.state === 'auth') return
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      this.timer = null
      void this.syncNow()
    }, this.debounceMs)
  }

  /**
   * One run now; a run in progress – another right after it, and this is done once that one ended (what changed meanwhile went
   * up). None follows a stopped scheduler's run. `pushFirst` – the app going to the background (T575): the changes made here
   * go up before the pull (iOS may suspend the app any moment; `If-Match` keeps OneDrive's newer versions), then the pull and
   * the push of what it left.
   */
  syncNow(pushFirst = false): Promise<void> {
    if (this.running) {
      this.again = true
      if (pushFirst) this.againPushFirst = true
      // The run started after this one (in its end, below) – or none (stopped).
      return this.running.then(() => this.running ?? undefined)
    }
    this.running = this.run(pushFirst).finally(() => {
      this.running = null
      if (!this.again) return
      const first = this.againPushFirst
      this.again = false
      this.againPushFirst = false
      if (!this.stopped) void this.syncNow(first)
    })
    return this.running
  }

  private async run(pushFirst: boolean): Promise<void> {
    if (this.status.state === 'auth') return
    this.set({ state: 'syncing', message: null })
    const copies: string[] = []
    let failed: FailedFile[] = []
    const push = async (): Promise<void> => {
      for (const c of (await this.engine.push()).copies) if (!copies.includes(c)) copies.push(c)
    }
    try {
      await this.o.beforeRun?.()
      let pushedFirst = false
      try {
        if (pushFirst) {
          await push()
          pushedFirst = true
        }
        const pulled = await this.engine.pull((done, total) => this.set({ progress: total > 20 ? { done, total } : null }))
        for (const c of pulled.copies) if (!copies.includes(c)) copies.push(c)
        failed = pulled.failed
      } catch (e) {
        // The pull failed (OneDrive keeps answering 5xx, the phone's storage refuses – T570): the changes made here go up
        // anyway; the run still fails with the pull's error – or the push's, when that one found no connection or sign-in.
        if ((!pushFirst || pushedFirst) && sendsAnyway(e))
          await push().catch((pe: unknown) => {
            if (!sendsAnyway(pe)) throw pe
          })
        throw e
      }
      await push()
      this.failures = 0
      this.set({ state: 'idle', progress: null, lastSync: new Date().toISOString(), pending: this.engine.pending(), copies, message: failedText(failed) })
    } catch (e) {
      this.failures++
      const wait = this.backoff[Math.min(this.failures - 1, this.backoff.length - 1)]!
      // The copies the push after a failed pull made are told all the same.
      const done = { progress: null, pending: this.engine.pending(), ...(copies.length ? { copies } : {}) }
      if (e instanceof AuthError || e instanceof SignInError) {
        this.set({ state: 'auth', ...done, message: e.message })
        return
      }
      if (e instanceof NetworkError) this.set({ state: 'offline', ...done, message: 'Brak połączenia – zmiany czekają na telefonie i pójdą, gdy wróci sieć.' })
      else if (e instanceof RootGoneError) {
        this.set({ state: 'error', ...done, message: e.message })
        return
      } else {
        const msg = e instanceof GraphError ? `OneDrive: ${e.message}` : e instanceof Error ? e.message : String(e)
        this.set({ state: 'error', ...done, message: msg })
      }
      if (!this.stopped) {
        if (this.timer) clearTimeout(this.timer)
        this.timer = setTimeout(() => {
          this.timer = null
          void this.syncNow()
        }, wait)
      }
    }
  }

  /** Signed in again: the runs resume. */
  resume(): void {
    if (this.status.state === 'auth') this.set({ state: 'idle', message: null })
    this.failures = 0
    if (!this.stopped) void this.syncNow()
  }
}
