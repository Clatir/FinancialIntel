/**
 * When the phone syncs (T306): a change made here goes up after a moment, OneDrive is asked every half minute while the
 * app is in front, at its return to the front and on demand; one run at a time (pull, then push). Without a connection
 * it waits longer each time; a sign-in needed stops it until the user signs in again.
 *
 * Adapted from RegulatedDay src/mobile/sync/scheduler.ts @ eb54cd3: `stop()` waits for the run in progress (each request has
 * its limit of time – T574); going to the background sends first (T575); a pull that failed still sends the changes made here
 * (`If-Match` keeps OneDrive's newer versions) – not without a connection or a sign-in, into a folder gone, nor while OneDrive
 * limits the requests; the files a pull could not fetch are told in the status (T573).
 *
 * The review R1 of 1.22.0: each run waits for the engine's state first (`beforeRun` – read once, again after a failure); the
 * phone's storage failing there still sends (`sendsUnready`), nothing else is sent on an engine never read; the files a push could
 * not send are told too; `stop()` cuts short the waits OneDrive asked for (`Sleeper` – up to minutes of `Retry-After`).
 *
 * The review R2 of 1.22.0: the run before signing out waits for OneDrive a limited time (`syncWithin`).
 *
 * The review R3 of 1.22.0: `syncWithin` is never waited for past its time (a scheduler given no `Sleeper` has one of its own); the
 * removals a push held back are told in the status.
 *
 * The review R1 of 1.24.0: the status counts the files the latest run's pull could not fetch (`pullFailed`) – a run that went
 * through with one of them is no copy of now (the phone's background writes wait – `phone.ts`, T607).
 *
 * The review R2 of G1-5 (T626): each push of a run asks `beforePush` right before it (the phone: its data folder still outside ICT
 * Trade Journal's – a run held minutes by OneDrive never sends on its check of before); refused – the run fails with its reason,
 * nothing more sent nor pulled in it.
 *
 * The review R3 of G2-4: a pull failing with fi.json gone too long (`SettingsGoneError`) wrote everything first – its copies and the
 * files it could not fetch are told with the error.
 *
 * T686 (review of 1.24.0, S-4): the pause after a failure holds – neither the tick nor a change made here asks OneDrive before it ended
 * (nor a run asked for by them during the failing one); the return to the front, „Synchronizuj teraz”, the background and signing out
 * ask at once. T687: OneDrive's `Retry-After` (429 / 503) is waited for whole – up to `RETRY_AFTER_MAX_MS`, the return to the front
 * too.
 *
 * The review R1 of G5: a run planned keeps the earlier of its times (changes one after another never hold it back; a failed run's pause
 * replaces it); a run that went through and a sign-in again end the pause – a change waiting for its end goes after `debounceMs`.
 *
 * The review R2 of G5: a run failing with the sign-in or the folder gone leaves no run planned either.
 */
import { plural } from '@shared/format'
import { AuthError, GraphError, Sleeper, graphErrorText, isThrottled, warnGraphError } from './graph'
import { NetworkError } from './http'
import { SignInError } from './auth'
import { RootGoneError, SettingsGoneError, type FailedFile, type SyncEngine } from './engine'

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
  /** The files the latest run's pull could not fetch (0 – the copy whole; asked for again in the next run – review R1 of 1.24.0). */
  pullFailed: number
}

export interface SchedulerOptions {
  intervalMs?: number
  debounceMs?: number
  /** Waits after failures (offline, a server's error), the longest last. */
  backoffMs?: number[]
  onStatus?: (s: SyncStatus) => void
  /**
   * Before each run: the data store's saves in flight finish first (their files go up in this run), the engine's state read
   * (review R1). Its failure fails the run – nothing pulled, nothing sent on it, unless `sendsUnready` says otherwise.
   */
  beforeRun?: () => Promise<void>
  /** `beforeRun` failed with this – the changes made here go up all the same (the phone's storage – T570); nothing is pulled. */
  sendsUnready?: (e: unknown) => boolean
  /**
   * Right before each push of a run (the one before the pull and the one after a failed pull too – review R2 of G1-5): its failure
   * fails the run with its reason (never the pull's) – nothing more sent nor pulled in it.
   */
  beforePush?: () => Promise<void>
  /** The waits of the engine's requests (`Retry-After`, a server's hiccup): cut short by `stop()`, allowed again by `start()`. */
  sleeper?: Sleeper
}

/**
 * A failure after which the changes made here still go up (the pull failed, the push could go on) – not fi.json gone from OneDrive
 * too long (`SettingsGoneError`, review R2 of G2-4: nothing is sent till the computer writes it again).
 */
const sendsAnyway = (e: unknown): boolean =>
  !(e instanceof NetworkError || e instanceof AuthError || e instanceof SignInError || e instanceof RootGoneError || e instanceof SettingsGoneError || isThrottled(e))

/**
 * The longest `Retry-After` of OneDrive the scheduler waits for (T687): a header of hours (a fault, a service in trouble) never stops the
 * sync longer – the next run asks again (and waits again, when told so).
 */
export const RETRY_AFTER_MAX_MS = 15 * 60_000

/**
 * The wait OneDrive asked for with the error (429 / 503 – `GraphError.retryAfterMs`), at most `RETRY_AFTER_MAX_MS`; 0 – none. Also the
 * phone's first copy (review R1 of G5).
 */
export const askedWait = (e: unknown): number => (isThrottled(e) && e instanceof GraphError && e.retryAfterMs ? Math.min(e.retryAfterMs, RETRY_AFTER_MAX_MS) : 0)

/** The files a pull could not fetch (or a push could not send), in one line of the status (tried again in the next run). */
export function failedText(failed: readonly FailedFile[], verb: 'pobrać' | 'wysłać' = 'pobrać'): string | null {
  if (!failed.length) return null
  const first = failed[0]!
  const more = failed.length > 1 ? ` (i ${failed.length - 1} więcej)` : ''
  return `Nie udało się ${verb} ${failed.length} ${failed.length === 1 ? 'pliku' : 'plików'}: ${first.rel} – ${first.message}${more}`
}

/** The removals a push held back (a data file's upload refused in it – review R3), in the status line: they go with the next run. */
export function heldText(n: number): string | null {
  return n > 0 ? `${n} ${plural(n, 'usunięcie czeka', 'usunięcia czekają', 'usunięć czeka')}` : null
}

/** A file refused again in the same run (the push before the pull and after it): once, its latest refusal. */
function note(list: FailedFile[], f: FailedFile): void {
  const i = list.findIndex((x) => x.rel === f.rel)
  if (i >= 0) list.splice(i, 1)
  list.push(f)
}

export class SyncScheduler {
  status: SyncStatus = { state: 'idle', pending: 0, lastSync: null, message: null, progress: null, copies: [], pullFailed: 0 }
  private timer: ReturnType<typeof setTimeout> | null = null
  /** When the run planned (`timer`) comes (ms since the epoch): a later ask never moves it back (review R1 of G5). */
  private timerAt = 0
  /** The run planned is a change's (`kick`): a pause gone (a run through, signed in again) brings it to `debounceMs` (review R1 of G5). */
  private kicked = false
  private interval: ReturnType<typeof setInterval> | null = null
  private running: Promise<void> | null = null
  private again = false
  /** The run asked for meanwhile sends first (`syncNow(true)` – the background, T575). */
  private againPushFirst = false
  /** The tick or a change asked for a run meanwhile: one after the run in progress – only if it went through (T686). */
  private againPlanned = false
  private failures = 0
  /** No run asked for by the tick or a change before this (ms since the epoch): the pause after the latest failure (T686). */
  private pauseUntil = 0
  /** OneDrive asked to wait till this (`Retry-After` – T687): the return to the front does not ask before it either. */
  private throttledUntil = 0
  private stopped = true
  private readonly intervalMs: number
  private readonly debounceMs: number
  private readonly backoff: number[]
  /** The engine's waits (`SchedulerOptions.sleeper`); none given – one of its own (`syncWithin`'s limit holds all the same – review R3). */
  private readonly sleeper: Sleeper

  constructor(
    private readonly engine: SyncEngine,
    private readonly o: SchedulerOptions = {}
  ) {
    this.intervalMs = o.intervalMs ?? 30_000
    this.debounceMs = o.debounceMs ?? 1500
    this.backoff = o.backoffMs ?? [10_000, 30_000, 60_000, 120_000]
    this.sleeper = o.sleeper ?? new Sleeper()
  }

  private set(patch: Partial<SyncStatus>): void {
    this.status = { ...this.status, ...patch }
    this.o.onStatus?.(this.status)
  }

  /**
   * Asking OneDrive regularly (the app in front) – at once, also in the pause after a failure (the network may be back), but not
   * before the end of a wait OneDrive asked for (T687): the run then comes at its end.
   */
  start(): void {
    this.stopped = false
    this.sleeper.resume()
    if (!this.interval) this.interval = setInterval(() => this.tick(), this.intervalMs)
    const asked = this.throttledUntil - Date.now()
    if (asked > 0) this.later(asked)
    else void this.syncNow()
  }

  /** The regular asking: not while a run is under way, nor in the pause after a failure (T686). */
  private tick(): void {
    if (this.running || Date.now() < this.pauseUntil) return
    void this.syncNow()
  }

  /**
   * A run planned after `ms` (a change's moment, the pause's end) – the earlier of it and one planned before (review R1 of G5: changes
   * one after another never hold the first one's run back). A failed run's pause replaces what was planned (`run`).
   */
  private later(ms: number): void {
    const at = Date.now() + ms
    if (this.timer && this.timerAt <= at) return
    this.unplan()
    this.timerAt = at
    this.timer = setTimeout(() => {
      this.timer = null
      this.kicked = false
      // A run under way: one after it – only if it went through (else its pause holds and its own run comes at the end).
      if (this.running) this.againPlanned = true
      else void this.syncNow()
    }, ms)
  }

  /** No run planned any more. */
  private unplan(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  /**
   * The pause over (a run went through, signed in again – review R1 of G5): a change waiting for its end goes after `debounceMs`; another
   * run planned (the pause's end, the end of a wait asked) stays as it was – the tick asks again anyway.
   */
  private unpause(): void {
    this.failures = 0
    this.pauseUntil = 0
    this.throttledUntil = 0
    if (this.kicked && !this.stopped) this.later(this.debounceMs)
  }

  /**
   * The app in the background, another folder, signing out: no asking any more; done once the run in progress ended (each
   * request has its limit of time – `fetchHttp`, T574). No run asked for meanwhile follows it.
   */
  async stop(): Promise<void> {
    this.stopped = true
    this.again = false
    this.againPushFirst = false
    this.againPlanned = false
    // A run waiting minutes for OneDrive (`Retry-After`) ends now – the request answers as it was refused (review R1).
    this.sleeper.halt()
    if (this.interval) clearInterval(this.interval)
    this.interval = null
    this.unplan()
    this.kicked = false
    while (this.running) await this.running.catch(() => undefined)
  }

  /**
   * A change made here: up after a moment (several changes at once go together) – in the pause after a failure, with the run at its
   * end (T686).
   */
  kick(): void {
    this.set({ pending: this.engine.pending() })
    if (this.stopped || this.status.state === 'auth') return
    this.later(Math.max(this.debounceMs, this.pauseUntil - Date.now()))
    this.kicked = true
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
      // The tick's or a change's run asked for meanwhile: only after a run that went through – a failed one's pause holds (T686).
      const planned = this.againPlanned && this.failures === 0
      this.againPlanned = false
      if (!this.again && !planned) return
      const first = this.againPushFirst
      this.again = false
      this.againPushFirst = false
      if (!this.stopped) void this.syncNow(first)
    })
    return this.running
  }

  /**
   * One run now (`syncNow`) whose waits for OneDrive (`Retry-After` – up to `RETRY_WAIT_MAX_S` for each try of each request) end after `ms`:
   * the requests then answer as refused and the run ends (signing out – review R2). Done after `ms` at the latest – also when the
   * engine's requests wait otherwise than through this scheduler's `Sleeper` (review R3: the run goes on, `stop()` waits for it).
   * The waits are allowed again once the run ended, unless the scheduler stopped meanwhile (`start()` allows them).
   */
  async syncWithin(ms: number): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined
    const limit = new Promise<void>((resolve) => {
      timer = setTimeout(() => {
        this.sleeper.halt()
        resolve()
      }, ms)
    })
    const run = this.syncNow().finally(() => {
      clearTimeout(timer)
      if (!this.stopped) this.sleeper.resume()
    })
    await Promise.race([run, limit])
  }

  private async run(pushFirst: boolean): Promise<void> {
    if (this.status.state === 'auth') return
    this.set({ state: 'syncing', message: null })
    const copies: string[] = []
    let failed: FailedFile[] = []
    const unsent: FailedFile[] = []
    // The removals the latest push held back (review R3).
    let held = 0
    // `beforePush` refused (review R2 of G1-5): the run fails with its reason, also after a failed pull.
    let refused = false
    const push = async (): Promise<void> => {
      await this.o.beforePush?.().catch((e: unknown) => {
        refused = true
        throw e
      })
      const pushed = await this.engine.push()
      for (const c of pushed.copies) if (!copies.includes(c)) copies.push(c)
      for (const f of pushed.failed) note(unsent, f)
      held = pushed.held
    }
    try {
      // Nothing more may be sent in this run: the engine's state never read (`beforeRun`), or the push before the pull failed.
      let early = false
      try {
        await this.o.beforeRun?.().catch((e: unknown) => {
          if (!this.o.sendsUnready?.(e)) early = true
          throw e
        })
        if (pushFirst)
          await push().catch((e: unknown) => {
            early = true
            throw e
          })
        const pulled = await this.engine.pull((done, total) => this.set({ progress: total > 20 ? { done, total } : null }))
        for (const c of pulled.copies) if (!copies.includes(c)) copies.push(c)
        failed = pulled.failed
      } catch (e) {
        // fi.json gone too long (review R3 of G2-4): the pull wrote everything first – its copies and its files not fetched are told.
        if (e instanceof SettingsGoneError && e.pulled) {
          for (const c of e.pulled.copies) if (!copies.includes(c)) copies.push(c)
          failed = e.pulled.failed
        }
        // The pull failed (OneDrive keeps answering 5xx, the phone's storage refuses – T570) or the engine's state was not read
        // for the storage: the changes made here go up anyway; the run still fails with that error – or the push's, when that one
        // found no connection or sign-in or `beforePush` refused it.
        if (!early && sendsAnyway(e))
          await push().catch((pe: unknown) => {
            if (refused || !sendsAnyway(pe)) throw pe
          })
        throw e
      }
      await push()
      this.unpause()
      const message = [failedText(failed), failedText(unsent, 'wysłać'), heldText(held)].filter(Boolean).join(' · ') || null
      this.set({ state: 'idle', progress: null, lastSync: new Date().toISOString(), pending: this.engine.pending(), copies, message, pullFailed: failed.length })
    } catch (e) {
      this.failures++
      // The pause before the next run the tick or a change asks for: the longer of the backoff and OneDrive's `Retry-After` (T686, T687).
      const asked = askedWait(e)
      const wait = Math.max(this.backoff[Math.min(this.failures - 1, this.backoff.length - 1)]!, asked)
      const now = Date.now()
      this.pauseUntil = now + wait
      this.throttledUntil = asked ? now + asked : 0
      // The copies the push after a failed pull made are told all the same.
      const done = { progress: null, pending: this.engine.pending(), ...(copies.length ? { copies } : {}) }
      if (e instanceof AuthError || e instanceof SignInError) {
        // Nothing planned stays (review R2 of G5): the sign-in again (`resume`) asks at once.
        this.unplan()
        this.set({ state: 'auth', ...done, message: e.message })
        return
      }
      if (e instanceof NetworkError) this.set({ state: 'offline', ...done, message: 'Brak połączenia – zmiany czekają na telefonie i pójdą, gdy wróci sieć.' })
      else if (e instanceof RootGoneError) {
        // No run of its own (T686) – nor a change's planned before it ended (review R2 of G5): the tick asks after the pause.
        this.unplan()
        this.set({ state: 'error', ...done, message: e.message })
        return
      } else if (e instanceof SettingsGoneError) {
        // With the files its pull could not fetch (review R3 of G2-4) – the new fi.json refused said once, in the error's own words.
        const others = failed.filter((f) => f.rel !== e.refused?.rel)
        this.set({ state: 'error', ...done, ...(e.pulled ? { pullFailed: failed.length } : {}), message: [e.message, failedText(others)].filter(Boolean).join(' · ') })
      } else {
        // Graph's error in Polish by its status and code; its own (English) text to the console only (RD 2dd542cf).
        if (e instanceof GraphError) warnGraphError('synchronizacja', e)
        const msg = e instanceof GraphError ? graphErrorText(e) : e instanceof Error ? e.message : String(e)
        this.set({ state: 'error', ...done, message: msg })
      }
      if (this.stopped) return
      // Its pause holds whatever was planned before (a change's moment not passed yet – review R1 of G5): the run comes at its end.
      this.unplan()
      this.later(wait)
    }
  }

  /** Signed in again: the runs resume – the pause of the failures before gone (review R1 of G5). */
  resume(): void {
    if (this.status.state === 'auth') this.set({ state: 'idle', message: null })
    this.unpause()
    if (!this.stopped) void this.syncNow()
  }
}
