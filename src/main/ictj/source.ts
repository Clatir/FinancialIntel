/**
 * The ICTTJ folder of this computer (D60, D72): read at the start and again on every change of its `payouts/` and
 * `forecasts/` (a watcher, and a re-read every half minute for what a sync tool does without events). A snapshot that
 * changed goes to the windows; FI never writes there.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { EMPTY_ICTJ, ICTJ_LAST_READ_FAILED, ictjNewerRead, type IctjSnapshot } from '@shared/ictj'
import { FolderWatcher } from '../datastore/watch'
import { readIctjFolder } from './reader'

const SUBDIRS = ['payouts', 'forecasts'] as const
/** The re-read of the folder (and how long a read finding it not ICTTJ's right after a good one counts as failed – ICT-2). */
export const POLL_MS = 30_000
/** The warning of a read that failed after a good one (B73): the good one stays (the phone's copy says it too – T603). */
const LAST_READ_FAILED = ICTJ_LAST_READ_FAILED

/** What a window needs to know changed (the time of the reading counts only newer enough – `ictjNewerRead`, ICT-1). */
const signature = (s: IctjSnapshot) => JSON.stringify([s.dir, s.status, s.message, s.entries, s.forecasts, s.warnings])

export class IctjSource {
  private snap: IctjSnapshot = EMPTY_ICTJ
  private dir: string | null = null
  private watchers = new Map<string, FolderWatcher>()
  private poll: NodeJS.Timeout | null = null
  private reading: Promise<IctjSnapshot> | null = null
  /** The folder of the read in progress: another folder's read is never reused. */
  private readingDir: string | null = null
  private again = false
  private published = signature(EMPTY_ICTJ)
  /** The snapshot the windows have (the last one sent – ICT-1). */
  private shown: IctjSnapshot = EMPTY_ICTJ
  /**
   * When a read first found the chosen folder not ICTTJ's right after a good one (ICT-2); null – the last read did not. Such
   * reads count as failed for `POLL_MS` from it – a time, not a number of reads: the watchers of payouts/ and forecasts/ read
   * within a second of each other while OneDrive replaces journal.json.
   */
  private notIctjSince: number | null = null

  constructor(private readonly opts: { onSnapshot: (s: IctjSnapshot) => void; log: (level: 'info' | 'warn' | 'error', msg: string, e?: unknown) => void }) {}

  get snapshot(): IctjSnapshot {
    return this.snap
  }

  /** Read another folder (null = none on this computer): the old watchers go, the new snapshot goes out. */
  async setDir(dir: string | null): Promise<IctjSnapshot> {
    this.stop()
    this.dir = dir
    this.notIctjSince = null
    if (!dir) {
      this.publish(EMPTY_ICTJ)
      return this.snap
    }
    this.poll = setInterval(() => void this.refresh(), POLL_MS)
    this.poll.unref?.()
    return this.refresh()
  }

  /**
   * Read the folder again (one reading of a folder at a time; a change during it reads once more after). A read of a
   * folder that is no longer the chosen one (changed, stopped) publishes nothing and watches nothing.
   */
  refresh(): Promise<IctjSnapshot> {
    const dir = this.dir
    if (!dir) return Promise.resolve(this.snap)
    if (this.reading && this.readingDir === dir) {
      this.again = true
      return this.reading
    }
    this.again = false
    this.readingDir = dir
    const reading: Promise<IctjSnapshot> = (async () => {
      let snap = await readIctjFolder(dir)
      while (this.again && this.dir === dir) {
        this.again = false
        snap = await readIctjFolder(dir)
      }
      // A folder no longer chosen (B72): its snapshot is nobody's – the caller gets the chosen folder's (its read in
      // progress, else the last one published).
      if (this.dir !== dir) return (this.readingDir === this.dir ? this.reading : null) ?? this.snap
      const good = this.snap.dir === dir && this.snap.status === 'ok'
      // The folder not ICTTJ's right after a good read (ICT-2): OneDrive replacing journal.json for a moment (a missing
      // file a moment, a stat failing) – a failed read until POLL_MS passed since the first such read (a failed read between
      // them goes on with it; a good one ends it); a read saying so after that says it (a folder that really stopped being
      // ICTTJ's – within two re-reads at most).
      if (snap.status === 'not-ictj') {
        const now = Date.now()
        if (good) {
          this.notIctjSince ??= now
          if (now - this.notIctjSince < POLL_MS) snap = { ...snap, status: 'error' }
        }
      } else if (snap.status === 'ok') this.notIctjSince = null
      // One failed read after a good one (B73 – OneDrive busy with the folder): the good one stays, with a warning.
      if (snap.status === 'error' && good)
        snap = { ...this.snap, warnings: [...this.snap.warnings.filter((w) => !w.startsWith(LAST_READ_FAILED)), `${LAST_READ_FAILED} ${snap.message ?? ''}`.trim()] }
      this.attach(dir)
      this.publish(snap)
      return snap
    })().finally(() => {
      if (this.reading === reading) {
        this.reading = null
        this.readingDir = null
      }
    })
    this.reading = reading
    return reading
  }

  /** Watch `payouts/` and `forecasts/` once they exist (ICTTJ creates them with the first entry). */
  private attach(dir: string): void {
    for (const sub of SUBDIRS) {
      const root = join(dir, sub)
      if (this.watchers.has(root) || !existsSync(root)) continue
      const w = new FolderWatcher(root, () => void this.refresh(), {
        // The half-minute re-read is the source's own (one for both folders).
        pollMs: 24 * 3600_000,
        onError: (e) => this.opts.log('warn', `obserwacja ${sub} ICTTJ`, e)
      })
      w.start()
      this.watchers.set(root, w)
    }
  }

  private publish(snap: IctjSnapshot): void {
    const sig = signature(snap)
    const changed = sig !== this.published
    if (changed && snap.status !== this.snap.status) this.opts.log('info', `ICTTJ: ${snap.status}${snap.dir ? ` (${snap.entries.length} wpisów, ${snap.forecasts.length} scenariuszy)` : ''}`)
    this.snap = snap
    this.published = sig
    // The same content read again goes too once its read is newer enough (ICT-1): the windows tell a docking written since
    // the folder last changed from one of a deleted entry only by the time of a read after it.
    if (!changed && !ictjNewerRead(this.shown, snap)) return
    this.shown = snap
    this.opts.onSnapshot(snap)
  }

  /** No folder any more (another one comes with `setDir`): a read in progress ends without effect. */
  stop(): void {
    this.dir = null
    for (const w of this.watchers.values()) w.stop()
    this.watchers.clear()
    if (this.poll) clearInterval(this.poll)
    this.poll = null
  }
}
