/**
 * When the phone writes on its own (1.24.0, IP24 – T607): ICTTJ's goals followed as on a computer in use (D86; the game's
 * days are frozen no more – B3, T729), never otherwise than a computer would – so only over a copy of now: a sync's run
 * begun since the app came to the front (what a computer wrote meanwhile is there) and the sync not failing now; with
 * ICTTJ in the budget also its folder read since then (a payout still to dock counts by its pool; a phone without it would
 * count it otherwise). The rest is the computers' own rule (in use, settled – T199).
 */
import type { RecordEntry } from '@shared/api'
import { isWalletTyped } from '@shared/calc/dock'
import type { IctjStatus } from '@shared/ictj'
import type { Docking, Goal, IctjSettings, Transaction } from '@shared/schema'
import type { SyncState } from './sync/scheduler'

export interface PhoneWritesInput {
  /** When the app came to the front last (ms). */
  frontAt: number
  /** When the latest sync's run that went through began (ms); null – none yet. */
  pulledAt: number | null
  syncState: SyncState
  /** The budget follows ICTTJ (`ictjUsed`). */
  ictjUsed: boolean
  ictjStatus: IctjStatus
  /** When the latest read of ICTTJ's folder that went through began (ms); null – none (or only a kept copy). */
  ictjOkAt: number | null
}

/**
 * The phone's copy of the folder is of now: a sync's run begun since the app came to the front went through with every file
 * fetched, and the sync not failing now. Also the window's `copyIsNow` (D143 – no second opening of the start's cash over a
 * copy still missing a computer's).
 */
export function phoneCopyNow(o: Pick<PhoneWritesInput, 'frontAt' | 'pulledAt' | 'syncState'>): boolean {
  if (o.pulledAt == null || o.pulledAt < o.frontAt) return false
  return o.syncState === 'idle' || o.syncState === 'syncing'
}

export function phoneWritesReady(o: PhoneWritesInput): boolean {
  if (!phoneCopyNow(o)) return false
  if (!o.ictjUsed) return true
  return o.ictjStatus === 'ok' && o.ictjOkAt != null && o.ictjOkAt >= o.frontAt
}

type Entries<T> = Readonly<Record<string, RecordEntry<T>>>

/**
 * The budget follows ICTTJ: a scenario chosen or an entry skipped (fi.json), a docking of an entry, a goal of a scenario, an
 * operation of the trading account (its payouts are ICTTJ's entries), or an inflow typed on Portfel XTB by hand (a payout the
 * docking pairs with an entry – B69, review R1 of 1.24.0) – then the phone writes only with its folder read.
 */
export function ictjUsed(settings: IctjSettings | undefined, dockings: Entries<Docking>, goals: Entries<Goal>, transactions: Entries<Transaction>): boolean {
  if (settings?.forecastId || (settings?.skipped.length ?? 0) > 0) return true
  for (const e of Object.values(dockings)) if (e.record.ictjEntryId) return true
  for (const e of Object.values(goals)) if (e.record.source === 'ictj') return true
  for (const e of Object.values(transactions)) if (e.record.kind === 'trading' || isWalletTyped(e.record)) return true
  return false
}
