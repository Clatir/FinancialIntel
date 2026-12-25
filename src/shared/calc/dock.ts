/**
 * Deliveries from the trading account (E5, D56, D72): the ICTTJ payouts paired with the operations of the bank, and the
 * XTB inflows still to be docked. Pure, from the records and the ICTTJ snapshot:
 * - an ICTTJ withdrawal pairs with an inflow from XTB of the same amount (in grosze) dated from 3 days before its date
 *   to 3 working days after it (Polish holidays are no working days – F42); a return pairs with an outflow to XTB the
 *   same way; each entry and each operation at most once – the nearest, yet never an entry left without its pair that
 *   another assignment would give it (DOK-1);
 * - an entry without such a pair takes an operation of nearly its amount (≤ max(5 zł, 1%)) a few days further on as its
 *   possible pair (B22): never Portfel XTB then – the window offers it, the bank's amount counts; never one the user said
 *   is not its pair („to nie ta para” – D146, the operation's `notPairOf`, before the start too);
 * - an entry without a pair after 3 working days – the bank's file of the account the money comes to reaching past them
 *   (B18) – went to Portfel XTB (no export): the docking proposes that account, the user confirms;
 * - an XTB inflow without an ICTTJ entry docks the usual way (the window proposes the order), with a reminder to add the
 *   entry in ICTTJ – never the pair of a skipped entry (N45), exact or of nearly the amount (B22);
 * - a withdrawal typed on Portfel XTB as an ordinary inflow (the quick entry – B69) is its pair too, after the bank's
 *   operations: the docking makes it the payout it is (`asPayout`), never a second operation;
 * - the budget's start is decided by the date of the money in the bank (B19): an entry whose pair came before the start
 *   is in the opening balances (and so is its pair); an entry from before the start with its pair after it docks; an
 *   entry of the budget's first days whose window begins before the start waits for the import (AF-47, T435) – Portfel
 *   XTB only when the bank's history reaches back to the window's first day (a pair before the start would be in it);
 *   money before its account's opening balance is in that balance as well (T106 – DOK-3);
 * - an entry docks at most once (`dockings/*` with its id – T15); a docking whose operation is gone (B15) docks nothing,
 *   one whose entry was deleted in ICTTJ (read whole, `ENTRY_GONE_GRACE_MS` after this device first saw the docking – B21,
 *   ICT-1) leaves its operation free to pair again – an inflow and a top-up alike (DOK-2); two dockings of one entry (two
 *   computers – B17) are shown, the extra one to remove.
 */
import type { IctjEntry } from '../ictj'
import { plDate } from '../format'
import { MBANK_ACCOUNT_ID, XTB_WALLET_ACCOUNT_ID } from '../schema/budget'
import type { Balance, Docking, Transaction } from '../schema/records'
import { openingsOf } from './balances'
import { addDays, isWorkingDay } from './dates'
import { computeFleet, dockingsByTx, type FleetInput, type FleetState, type Moves, type PendingPair } from './fleet'

/** Working days an inflow may take after the ICTTJ entry (D72: Friday's withdrawal comes on Monday or Tuesday). */
export const PAIR_WORKING_DAYS = 3
/** An entry dated a little after the bank's day (written in ICTTJ later): still its pair. */
export const PAIR_DAYS_BEFORE = 3
/** Days after the window a possible pair of another amount may come (B22: a transfer after the holidays). */
export const NEAR_EXTRA_DAYS = 4
/**
 * How long after this device first saw a docking the payouts must be read without its entry for the entry to be taken for
 * deleted in ICTTJ (ICT-1): the entry's file was on OneDrive before the docking (one docks only an entry seen), yet OneDrive
 * may bring it here after the docking's – a laptop woken after hours, a phone's copy of before. Ten minutes: a few reads
 * (the computer's every 30 s, sent to the windows every 2 min; the phone's every 2 min).
 */
export const ENTRY_GONE_GRACE_MS = 10 * 60_000

/** `n` working days (Monday–Friday, no public holidays – F42) after `date`. */
export function addWorkingDays(date: string, n: number): string {
  let d = date
  for (let left = n; left > 0; ) {
    d = addDays(d, 1)
    if (isWorkingDay(d)) left--
  }
  return d
}

/** An amount of the bank close to the entry's (B22): a conversion, a fee, a typo – max(5 zł, 1%). */
export const nearAmount = (bank: number, entry: number): boolean => bank !== entry && Math.abs(bank - entry) <= Math.max(500, Math.round(entry / 100))

/**
 * The user said this operation is not the entry's pair (D146 – „to nie ta para” of a pair of nearly the amount, B22): it is
 * never that entry's possible pair again. An exact pair is not refused so – the same amount in the window is the pair
 * (an amount corrected in ICTTJ afterwards joins them again).
 */
export const notPairOf = (t: Pick<Transaction, 'notPairOf'>, e: Pick<IctjEntry, 'id'>): boolean => !!t.notPairOf?.includes(e.id)

/**
 * - 'pending' – to dock now (an entry with its operation, an entry without a pair past the window – Portfel XTB, an XTB
 *   inflow without a docking, an inflow or a top-up docked with an entry deleted in ICTTJ);
 * - 'waiting' – an entry waiting for the import from mBank (the window has not passed; Portfel XTB can be chosen anyway);
 * - 'docked', 'before-start' (left out), 'skipped' (the user said it is not the budget's).
 */
export type DeliveryState = 'pending' | 'waiting' | 'docked' | 'before-start' | 'skipped'

export interface Delivery {
  /** `ictj:<entry id>` or `tx:<operation id>`. */
  key: string
  state: DeliveryState
  /** Money into the budget (a withdrawal, an XTB inflow) or out of it (a return to the trading capital). */
  direction: 'in' | 'out'
  date: string
  /** Grosze, positive. */
  amount: number
  entry: IctjEntry | null
  /** The operation of the bank (paired or docked); null = none yet. */
  transaction: Transaction | null
  docking: Docking | null
  /** No pair in the bank past the window: the money went to (came from) Portfel XTB – to confirm. */
  wallet: boolean
  /**
   * An XTB inflow without an entry in ICTTJ (the reminder, D56) – or a top-up whose entry was deleted there (DOK-2); only
   * when ICTTJ is read on this computer.
   */
  missingEntry: boolean
  /** The entry and its operation disagree: an amount changed in ICTTJ afterwards, or a possible pair of another amount. */
  mismatch: boolean
  /** The pair is one of nearly the amount (B22): to confirm in the window. */
  near: boolean
  /** The entry's pool changed in ICTTJ after the docking (B16): dock again to take the new one. */
  poolChanged: boolean
  /** More dockings of this entry with operations of their own (two computers before the sync – B17): to remove. */
  extra: Array<{ docking: Docking; transaction: Transaction }>
  /** Dockings of this entry whose operation is gone (B15): removed when it docks again. */
  orphans: Docking[]
  /** Docked with an ICTTJ entry deleted since (B21): its pool no longer holds – dock again. */
  entryGone: boolean
  /** The pair is an inflow typed on Portfel XTB (B69): the docking makes it the payout (`asPayout`). */
  walletTyped: boolean
  /**
   * Waiting past its window (DO sp. 3, T436): the last day the bank's file reaches – the import of a newer one decides
   * (absent – the window has not passed yet).
   */
  fileTo?: string
  /**
   * Past its window without a pair, the bank's history not reaching the window's first day before the budget's start
   * (AF-47, T435): Portfel XTB or the opening balances – the user says (dock on Portfel XTB, or skip the entry).
   */
  unseen?: true
  /** Docked with an entry ICTTJ does not show now (switched off, not read – DO sp. 13, T437): `entry` is the docking's. */
  fromDocking?: true
  /**
   * 'before-start' after the budget's start: the money came before its account's opening balance – it is in that balance
   * (T106, DOK-3), the list says so rather than „sprzed startu”.
   */
  opening?: true
  /**
   * 'skipped' without a pair, dated where Portfel XTB counts nothing (DOK-3): before the budget's start ('start') or before
   * that account's opening balance ('opening') – its money is in the opening balance, never split on Portfel XTB.
   */
  walletUncounted?: 'start' | 'opening'
  /**
   * 'skipped' with its operation before the budget's start ('start') or before its account's opening balance ('opening' –
   * B19, DOK-3): in the opening balances, never split.
   */
  pairInOpenings?: 'start' | 'opening'
  /**
   * 'skipped' whose operation has a docking of its own (docked without an entry, its entry deleted – DOK-2): already split –
   * the operation is its own row's (`transaction` null here), never split again from this one, never on Portfel XTB.
   */
  pairDocked?: true
}

/**
 * The day of a delivery's money (MO.7, T437): its operation's in the bank – the day the layers count it and the bridge's
 * „ostatnia dostawa” says – else the ICTTJ entry's.
 */
export const deliveryDay = (d: Pick<Delivery, 'date' | 'transaction'>): string => d.transaction?.date ?? d.date

/**
 * The toast of a docking saved (DO sp. 5, T437): a new one – „Zadokowano”, a docked one saved again („Zapisz podział”) –
 * „Zmieniono podział”; the amount the layers took – the operation's (the bank's when it differs from the entry's, B22).
 */
export function dockedText(d: Pick<Delivery, 'state' | 'amount'>, tx: Pick<Transaction, 'amount'> | null, onWallet: boolean, money: (grosze: number) => string): string {
  const amount = tx ? Math.abs(tx.amount) : d.amount
  if (d.state === 'docked') return `Zmieniono podział wpływu ${money(amount)}.`
  return `Podzielono ${money(amount)}${onWallet ? ' na Portfelu XTB' : ''}.`
}

/** How a delivery's money goes into the layers (grosze, positive). */
export interface DockSplit {
  shields: number
  hull: number
  /** By the goal's id, in the docking order; only those that get something. */
  goals: Record<string, number>
  taxHold: number
}

/**
 * The split the engine made of an operation (its moves in the log), the rest of the money to the shields: what the docking
 * window proposes and „Podziel” in the list of matters confirms (A2) – one reading of it, nothing counted again.
 */
export function splitOf(moves: Moves, amount: number): DockSplit {
  const goals = Object.fromEntries(Object.entries(moves.goals ?? {}).filter(([, v]) => v > 0))
  const hull = Math.max(0, moves.hull ?? 0)
  const taxHold = Math.max(0, moves.taxHold ?? 0)
  return { shields: amount - hull - taxHold - Object.values(goals).reduce((a, b) => a + b, 0), hull, goals, taxHold }
}

/** „320,00 zł do bufora, 2 180,00 zł na Wakacje” – each part of a split that takes something. */
export function splitText(s: DockSplit, goalName: (id: string) => string, money: (grosze: number) => string): string {
  const parts: Array<[number, string]> = [
    [s.shields, 'do bufora'],
    [s.hull, 'do funduszu awaryjnego'],
    ...Object.entries(s.goals).map(([id, v]): [number, string] => [v, `na ${goalName(id)}`]),
    [s.taxHold, 'na podatek (PIT-38)']
  ]
  return parts.filter(([v]) => v > 0).map(([v, where]) => `${money(v)} ${where}`).join(', ')
}

/**
 * A payout to split without a question (A2): an ICTTJ withdrawal and the bank's inflow of the same amount, in the days of
 * the pair, docked by nothing yet – the engine counts it as the docking will, so nothing about it is left to look at in the
 * window. An inflow without its entry, one of nearly the amount, Portfel XTB, a top-up or a docking to put right (the
 * engine still counts the old one) are the window's.
 */
export const surePair = (d: Delivery): boolean =>
  d.state === 'pending' &&
  d.direction === 'in' &&
  !!d.entry &&
  !!d.transaction &&
  d.transaction.accountId !== XTB_WALLET_ACCOUNT_ID &&
  !d.docking &&
  !d.wallet &&
  !d.near &&
  !d.mismatch &&
  !d.walletTyped &&
  !d.entryGone &&
  !d.missingEntry &&
  !d.poolChanged &&
  !d.extra.length &&
  !d.orphans.length

/**
 * What a delivery waiting for the bank waits for (DO sp. 3, T436): the import until the window's last day – or, past it,
 * a newer file than the one imported (never „czeka na import do” a day gone by).
 */
export function waitingText(d: Pick<Delivery, 'fileTo'>, until: string | null): string {
  if (d.fileTo) return `ostatni plik z mBanku kończy się ${plDate(d.fileTo)} – zaimportuj nowszy`
  return `FI czeka na import do ${until ? plDate(until) : '…'}`
}

export interface DeliveriesInput {
  entries: readonly IctjEntry[]
  transactions: readonly Transaction[]
  dockings: readonly Docking[]
  /** The budget's first day (null = not started: nothing docks). */
  start: string | null
  today: string
  /** `settings.ictj.skipped`. */
  skipped: readonly string[]
  /** ICTTJ is read on this computer (else an inflow cannot be told to have no entry). */
  ictjOn: boolean
  /** ICTTJ's payouts listed whole: an entry missing from them was deleted there (B21). */
  entriesComplete?: boolean
  /** Payouts of ICTTJ not read (a file still syncing, a broken one): never taken for deleted. */
  unreadEntries?: readonly string[]
  /**
   * When the payouts were read (the snapshot's `readAt` – kept after a failed read, the phone's copy from its storage): a
   * docking is of an entry deleted in ICTTJ only for a read `ENTRY_GONE_GRACE_MS` after this device first saw it (B21,
   * ICT-1). Absent – any.
   */
  entriesReadAt?: string | null
  /**
   * When this device first saw each docking with its entry (ms – the window's memory, `store/deliveries.ts`; after a start
   * the moment its records were first counted). Absent – the docking's `updatedAt`.
   */
  dockingSeenAt?: (d: Docking) => number
  /**
   * The day each account's opening balance counts from (`openingsOf` – the engine's, in force today): an operation before
   * it is in that balance (B19, T106), never to dock (DOK-3). Absent – none.
   */
  openings?: ReadonlyMap<string, string>
  /**
   * The last day the bank's files cover on the account the XTB money comes to (B18: the file's period, not the moment
   * of the import); null = never imported – the time alone decides.
   */
  coveredTo: string | null
  /**
   * The first day of the bank's history on those accounts (AF-47, T435): an entry of the budget's first days whose
   * window begins before the start goes to Portfel XTB only when it reaches the window's first day. Absent – unknown.
   */
  bankFrom?: string | null
  /**
   * Those accounts – the ones the XTB money comes to, whose files `coveredTo` and `bankFrom` are of (B18, AF-47): a window
   * beginning before the opening balance of one of them may hide its pair in that balance (DOK-3). Absent – mBank.
   */
  pairAccounts?: readonly string[]
}

/** `DeliveriesInput.openings` of the balances: each account's opening in force today – as the engine counts (DOK-3). */
export const openingDaysOf = (balances: readonly Balance[], today: string): Map<string, string> => new Map([...openingsOf(balances, today)].map(([id, b]) => [id, b.date]))

const STATE_ORDER: Record<DeliveryState, number> = { pending: 0, waiting: 1, docked: 2, skipped: 3, 'before-start': 4 }

type Flags = Pick<Delivery, 'wallet' | 'missingEntry' | 'mismatch' | 'near' | 'poolChanged' | 'extra' | 'orphans' | 'entryGone' | 'walletTyped'>
const nothing = (): Flags => ({ wallet: false, missingEntry: false, mismatch: false, near: false, poolChanged: false, extra: [], orphans: [], entryGone: false, walletTyped: false })

/**
 * An inflow typed on Portfel XTB by hand (B69): no member's money, no parts – what a payout from the trading account
 * typed in the quick entry is. Not docked yet.
 */
export const isWalletTyped = (t: Transaction): boolean =>
  t.kind === 'income' && t.accountId === XTB_WALLET_ACCOUNT_ID && t.amount > 0 && !t.memberId && !t.advance && !t.splits.length && !t.covers.length

/** The payout an inflow typed on Portfel XTB is (B69): the trading account's operation, as the docking keeps it. */
export function asPayout(t: Transaction): Transaction {
  if (!isWalletTyped(t)) return t
  return { ...t, kind: 'trading', categoryId: null, counterparty: t.counterparty || 'XTB', repaid: 0 }
}

export function deliveries(o: DeliveriesInput): Delivery[] {
  const dockingByTx = dockingsByTx(o.dockings)
  // Only the operations a delivery can be about (W13): the trading account's and the docked ones – never a map of all.
  const txById = new Map<string, Transaction>()
  const typed = (t: Transaction) => isWalletTyped(t) && !dockingByTx.has(t.id)
  for (const t of o.transactions) if (t.kind === 'trading' || dockingByTx.has(t.id) || typed(t)) txById.set(t.id, t)
  // The budget's money (B19): from its start – on an account from its opening balance too (T106: the money of an account
  // that joined later is in that balance, the engine never runs an operation before it – DOK-3).
  const counted = (date: string, accountId?: string) => o.start != null && date >= o.start && (accountId == null || date >= (o.openings?.get(accountId) ?? date))
  // The accounts a pair in the bank comes to (B18): the window's first day is seen only from all their opening balances.
  const moneyAccounts = o.pairAccounts?.length ? o.pairAccounts : [MBANK_ACCOUNT_ID]
  // The operations of an entry's exact pair: its amount, from 3 days before it to 3 working days after (D72).
  const exactFits = (e: IctjEntry) => {
    const sign = e.kind === 'withdrawal' ? 1 : -1
    const from = addDays(e.date, -PAIR_DAYS_BEFORE)
    const until = addWorkingDays(e.date, PAIR_WORKING_DAYS)
    return (t: Transaction) => t.amount === sign * e.amount && t.date >= from && t.date <= until
  }
  // An entry deleted in ICTTJ (its payouts listed whole; a file still syncing or unreadable deletes nothing – B21), read
  // without it the grace after this device first saw its docking: the entry's file, older than the docking, may come from
  // OneDrive after it – a read before that is no deletion (ICT-1). The grace is only for that: a docking whose operation is
  // the exact pair of an entry ICTTJ shows and no docking holds (deleted and written again) gives it up at once – never
  // „Portfel XTB?” for that entry with its money in the bank (DOK-1).
  const entryIds = new Set(o.entries.map((e) => e.id))
  const unread = new Set(o.unreadEntries ?? [])
  const readAt = o.entriesReadAt ? Date.parse(o.entriesReadAt) : null
  const seenAt = o.dockingSeenAt ?? ((d: Docking) => Date.parse(d.updatedAt))
  const readLater = (d: Docking) => readAt == null || readAt - seenAt(d) >= ENTRY_GONE_GRACE_MS
  let undockedFits: Array<(t: Transaction) => boolean> | null = null
  const pairOfUndocked = (d: Docking): boolean => {
    const t = txById.get(d.transactionId)
    if (!t) return false
    // A skipped entry holds no money of its own (N45): never a reason to take a docking's entry for deleted before the grace.
    undockedFits ??= o.entries.filter((e) => !dockedByEntry.has(e.id) && !o.skipped.includes(e.id)).map(exactFits)
    return undockedFits.some((fits) => fits(t))
  }
  const gone = (d: Docking) =>
    !!d.ictjEntryId && !!o.entriesComplete && o.ictjOn && !entryIds.has(d.ictjEntryId) && !unread.has(d.ictjEntryId) && (readLater(d) || pairOfUndocked(d))
  // An entry is docked by the dockings that count for their operations (the engine's) – an operation still there (B15).
  const dockedByEntry = new Map<string, Docking[]>()
  const orphansByEntry = new Map<string, Docking[]>()
  for (const d of o.dockings) {
    if (!d.ictjEntryId) continue
    if (!txById.has(d.transactionId)) orphansByEntry.set(d.ictjEntryId, [...(orphansByEntry.get(d.ictjEntryId) ?? []), d])
    else if (dockingByTx.get(d.transactionId)?.id === d.id) dockedByEntry.set(d.ictjEntryId, [...(dockedByEntry.get(d.ictjEntryId) ?? []), d])
  }
  // Operations of the trading account not docked with an entry yet (a docking without an entry, or with one deleted in
  // ICTTJ, can still get one).
  const free = new Set(
    [...txById.values()]
      .filter((t) => {
        const d = dockingByTx.get(t.id)
        return (t.kind === 'trading' && t.amount !== 0 && (!d?.ictjEntryId || gone(d))) || typed(t)
      })
      .map((t) => t.id)
  )
  const out: Delivery[] = []
  const base = (e: IctjEntry) => ({
    ...nothing(),
    key: `ictj:${e.id}`,
    direction: e.kind === 'withdrawal' ? ('in' as const) : ('out' as const),
    date: e.date,
    amount: e.amount,
    entry: e,
    orphans: orphansByEntry.get(e.id) ?? []
  })
  const dist = (t: Transaction, e: IctjEntry) => Math.abs(Date.parse(t.date) - Date.parse(e.date))
  // Of two as near the entry the older operation – of one moment (one import's rows share it) the lower id, never the
  // order of the list (W-H4, T897: another computer, „Cofnij” – the same entry takes the same operation).
  const earlier = (a: Transaction, b: Transaction) => a.createdAt < b.createdAt || (a.createdAt === b.createdAt && a.id < b.id)
  const closest = (e: IctjEntry, fits: (t: Transaction) => boolean, better: (a: Transaction, b: Transaction) => boolean): Transaction | null => {
    let pair: Transaction | null = null
    for (const id of free) {
      const t = txById.get(id)!
      if (fits(t) && (!pair || better(t, pair))) pair = t
    }
    return pair
  }
  const paired = (e: IctjEntry, pair: Transaction, near: boolean): Delivery => {
    free.delete(pair.id)
    // What the pair is – one of nearly the amount (B22), an inflow typed on Portfel XTB (B69) – before the start too
    // (W-H3, T893): the list says the amounts differ wherever it shows the pair.
    const flags = { mismatch: near, near, walletTyped: pair.kind !== 'trading' }
    // The money came before the budget's start: in the opening balances – and the pair with it (B19); after it, but before
    // its account's opening balance – in that one (T106, DOK-3).
    if (!counted(pair.date, pair.accountId)) return { ...base(e), state: 'before-start', transaction: pair, docking: null, ...flags, ...(counted(pair.date) ? { opening: true as const } : {}) }
    return { ...base(e), state: 'pending', transaction: pair, docking: dockingByTx.get(pair.id) ?? null, ...flags }
  }

  const entries = [...o.entries].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
  const unpaired: IctjEntry[] = []
  const placed = new Map<string, Delivery>()
  // The bank's operation first; an inflow typed on Portfel XTB only when the bank has none (B69).
  const typedLast = (t: Transaction) => (t.kind === 'trading' ? 0 : 1)
  const exactBetter = (e: IctjEntry) => (a: Transaction, b: Transaction) =>
    typedLast(a) < typedLast(b) || (typedLast(a) === typedLast(b) && (dist(a, e) < dist(b, e) || (dist(a, e) === dist(b, e) && earlier(a, b))))
  const exact = (e: IctjEntry, only?: (t: Transaction) => boolean) => {
    const fits = exactFits(e)
    return closest(e, (t) => fits(t) && (!only || only(t)), exactBetter(e))
  }
  const skippedEntries: IctjEntry[] = []
  const toPair: IctjEntry[] = []
  for (const e of entries) {
    // Two computers docked it (B17): the operation of the bank counts before one made up on Portfel XTB, then the older.
    const made = (d: Docking) => (txById.get(d.transactionId)?.bank ? 0 : 1)
    const docked = [...(dockedByEntry.get(e.id) ?? [])].sort((a, b) => made(a) - made(b) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    const first = docked[0]
    if (first) {
      const t = txById.get(first.transactionId)!
      placed.set(e.id, {
        ...base(e),
        state: 'docked',
        transaction: t,
        docking: first,
        mismatch: Math.abs(t.amount) !== e.amount,
        poolChanged: first.pool !== e.pool,
        extra: docked.slice(1).map((d) => ({ docking: d, transaction: txById.get(d.transactionId)! }))
      })
      continue
    }
    // A skipped entry looks for its operation once every other entry has its own (N45, review).
    if (o.skipped.includes(e.id)) {
      skippedEntries.push(e)
      continue
    }
    toPair.push(e)
  }
  // The exact pairs (D72, T63 – each entry and each operation at most once): an entry takes the nearest free operation of
  // its window (T897); one whose window has none free takes one an earlier entry holds, when that entry can take another
  // of its own (an augmenting path, DOK-1) – never „Portfel XTB?” for an entry whose operation is in the bank, nor that
  // operation „without an entry”, as long as some pairing gives each its own. Entries by date, then id: no list order.
  const candidates = new Map<string, Transaction[]>()
  const candidatesOf = (e: IctjEntry): Transaction[] => {
    let list = candidates.get(e.id)
    if (!list) {
      const fits = exactFits(e)
      const better = exactBetter(e)
      list = [...free].map((id) => txById.get(id)!).filter(fits)
      list.sort((a, b) => (better(a, b) ? -1 : better(b, a) ? 1 : 0))
      candidates.set(e.id, list)
    }
    return list
  }
  const holder = new Map<string, IctjEntry>()
  const pairOf = new Map<string, Transaction>()
  const hold = (e: IctjEntry, t: Transaction): true => {
    holder.set(t.id, e)
    pairOf.set(e.id, t)
    return true
  }
  const take = (e: IctjEntry, seen: Set<string>): boolean => {
    const list = candidatesOf(e)
    const open = list.find((t) => !holder.has(t.id) && !seen.has(t.id))
    if (open) {
      seen.add(open.id)
      return hold(e, open)
    }
    for (const t of list) {
      if (seen.has(t.id)) continue
      seen.add(t.id)
      if (take(holder.get(t.id)!, seen)) return hold(e, t)
    }
    return false
  }
  for (const e of toPair) take(e, new Set())
  for (const e of toPair) {
    const pair = pairOf.get(e.id)
    if (pair) placed.set(e.id, paired(e, pair, false))
    else unpaired.push(e)
  }
  // A possible pair of nearly the amount (B22): of the bank, the nearest amount, then day; never an operation the user said
  // is not this entry's pair (D146 – `notPairOf`, before the start too): the entry looks further, the operation is an XTB
  // inflow of its own.
  const nearOf = (e: IctjEntry, only?: (t: Transaction) => boolean): Transaction | null => {
    const sign = e.kind === 'withdrawal' ? 1 : -1
    const from = addDays(e.date, -PAIR_DAYS_BEFORE)
    const until = addWorkingDays(e.date, PAIR_WORKING_DAYS)
    const diff = (t: Transaction) => Math.abs(Math.abs(t.amount) - e.amount)
    return closest(
      e,
      (t) =>
        t.kind === 'trading' &&
        (!only || only(t)) &&
        !notPairOf(t, e) &&
        Math.sign(t.amount) === sign &&
        nearAmount(Math.abs(t.amount), e.amount) &&
        t.date >= from &&
        t.date <= addDays(until, NEAR_EXTRA_DAYS),
      (a, b) => diff(a) < diff(b) || (diff(a) === diff(b) && (dist(a, e) < dist(b, e) || (dist(a, e) === dist(b, e) && earlier(a, b))))
    )
  }
  // The rest: a pair of nearly the amount – after every exact pair is taken.
  for (const e of unpaired) {
    const until = addWorkingDays(e.date, PAIR_WORKING_DAYS)
    const near = nearOf(e)
    if (near) {
      placed.set(e.id, paired(e, near, true))
      continue
    }
    // An entry before the budget's start: its money is in the opening balances, not on Portfel XTB (B19).
    if (!counted(e.date)) {
      placed.set(e.id, { ...base(e), state: 'before-start', transaction: null, docking: null })
      continue
    }
    // Portfel XTB's opening balance later than the entry (T106, DOK-3): money that went there is in that balance – an
    // operation of the entry's day would count nowhere, so none is offered, waiting for the bank or not (a pair the bank
    // brings still pairs the entry above).
    if (!counted(e.date, XTB_WALLET_ACCOUNT_ID)) {
      placed.set(e.id, { ...base(e), state: 'before-start', transaction: null, docking: null, opening: true })
      continue
    }
    // Past the window, and the bank's file reaches past it too: the money is not on mBank – Portfel XTB. A file not
    // reaching it: still waiting for it (a wallet docking now could count the inflow twice). A window beginning before the
    // start (AF-47) or before the opening balance of an account the XTB money comes to (DOK-3): Portfel XTB only with the
    // bank's history from the window's first day – a pair before them (in the opening balances) would be there; else it
    // waits (the window still offers it).
    const from = addDays(e.date, -PAIR_DAYS_BEFORE)
    const fileReaches = o.coveredTo == null || o.coveredTo > until
    const seenFrom = moneyAccounts.every((id) => counted(from, id)) || (o.bankFrom != null && o.bankFrom <= from)
    const passed = o.today > until && fileReaches
    const late = passed && seenFrom
    const stale = o.today > until && !fileReaches && o.coveredTo ? { fileTo: o.coveredTo } : passed && !seenFrom ? { unseen: true as const } : {}
    placed.set(e.id, { ...base(e), state: late ? 'pending' : 'waiting', transaction: null, docking: null, wallet: late, ...stale })
  }
  // A skipped entry keeps the bank's operation left for it (N45): never an inflow „without an entry in ICTTJ” to add again –
  // the money counts in the usual order; brought back, the entry docks it with its pool. Only what no other entry took, in one
  // order: the exact pairs of all skipped entries first, then one of nearly the amount for the rest (B22 – the user's answer
  // of 23.12.2026: „Pomiń wpis” on such a pair stops its reminder too) – never one said not to be its pair (`notPairOf`).
  // One with a docking (docked without an entry, its entry deleted in ICTTJ – DOK-2) is only recognized, never taken: its row
  // stays (the engine counts its docking), without the reminder to add the payout (D162); the skipped row names it.
  const skippedPair = new Map<string, Transaction>()
  const skippedDocked = new Set<string>()
  const keepPair = (e: IctjEntry, t: Transaction | null) => {
    if (!t) return
    skippedPair.set(e.id, t)
    if (dockingByTx.has(t.id)) skippedDocked.add(t.id)
    else free.delete(t.id)
  }
  const unheld = (t: Transaction) => !skippedDocked.has(t.id)
  for (const e of skippedEntries) keepPair(e, exact(e, (t) => t.kind === 'trading' && unheld(t)))
  for (const e of skippedEntries) if (!skippedPair.has(e.id)) keepPair(e, nearOf(e, unheld))
  for (const e of skippedEntries) {
    const held = skippedPair.get(e.id) ?? null
    // Its operation with a docking of its own (DOK-2): already split – never again from this row (`splitRefusal`), never on
    // Portfel XTB; the operation stays its own row's (an operation in one delivery – D72), this row says it with the flag.
    const pairDocked = !!held && skippedDocked.has(held.id)
    const pair = pairDocked ? null : held
    // Of nearly the amount: said as the pair's row says it (the amounts differ – B22, W-H3).
    const near = !!pair && Math.abs(pair.amount) !== e.amount
    // Its operation before the budget's start or its account's opening balance: in the opening balances (B19, DOK-3).
    const pairInOpenings = !pair || counted(pair.date, pair.accountId) ? null : counted(pair.date) ? ('opening' as const) : ('start' as const)
    // Without its operation, dated where Portfel XTB counts nothing (DOK-3): never split there, skipped or brought back.
    const walletUncounted = held || counted(e.date, XTB_WALLET_ACCOUNT_ID) ? null : counted(e.date) ? ('opening' as const) : ('start' as const)
    placed.set(e.id, {
      ...base(e),
      state: 'skipped',
      transaction: pair,
      docking: null,
      ...(near ? { near, mismatch: near } : {}),
      ...(pairInOpenings ? { pairInOpenings } : {}),
      ...(pairDocked ? { pairDocked } : {}),
      ...(walletUncounted ? { walletUncounted } : {})
    })
  }
  for (const e of entries) out.push(placed.get(e.id)!)
  // Docked with an entry ICTTJ does not show now (DO sp. 13, T437) – switched off, not read, a file still syncing: the
  // docking is still the budget's (its pool counts), so it stays on the list – an entry made of the docking.
  for (const [id, list] of dockedByEntry) {
    if (entryIds.has(id)) continue
    const made = (d: Docking) => (txById.get(d.transactionId)?.bank ? 0 : 1)
    const docked = [...list].filter((d) => !gone(d)).sort((a, b) => made(a) - made(b) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    const first = docked[0]
    if (!first) continue
    const t = txById.get(first.transactionId)!
    const e: IctjEntry = { id, kind: t.amount < 0 ? 'return' : 'withdrawal', date: first.entryDate ?? t.date, amount: Math.abs(t.amount), pool: first.pool ?? 'current', note: '', updatedAt: null }
    out.push({
      ...base(e),
      state: 'docked',
      transaction: t,
      docking: first,
      extra: docked.slice(1).map((d) => ({ docking: d, transaction: txById.get(d.transactionId)! })),
      fromDocking: true
    })
  }

  // XTB inflows without an entry: to dock the usual way (a top-up without an entry is the firewall's matter only); one
  // docked with an entry deleted in ICTTJ – to dock again (B21), a top-up as well (DOK-2): the engine counts its docking's
  // pool until it docks again, so it never leaves the list.
  for (const id of free) {
    const t = txById.get(id)!
    // An inflow typed on Portfel XTB without its entry is an ordinary income (B69): nothing to dock.
    if (t.kind !== 'trading' || t.amount === 0 || !counted(t.date, t.accountId)) continue
    const d = dockingByTx.get(t.id) ?? null
    const entryGone = !!d && gone(d)
    if (t.amount < 0 && !entryGone) continue
    out.push({
      ...nothing(),
      key: `tx:${t.id}`,
      state: d && !entryGone ? 'docked' : 'pending',
      direction: t.amount > 0 ? 'in' : 'out',
      date: t.date,
      amount: Math.abs(t.amount),
      entry: null,
      transaction: t,
      docking: d,
      // The pair of a skipped entry (N45, D162): no reminder to add it in ICTTJ.
      missingEntry: o.ictjOn && !skippedDocked.has(t.id),
      entryGone
    })
  }
  return out.sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state] || (a.state === 'docked' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)) || a.key.localeCompare(b.key))
}

/**
 * The operations before the budget's start paired with a payout of the pool „Podatek” (N38): in the opening balances,
 * never docked – their money is no income (D81), as a docked one's is not. Before their account's opening balance too
 * (`openings` – DOK-3: such a pair is no pair to dock any more). Operation id → its amount (grosze).
 */
export function preStartTaxOf(o: Pick<DeliveriesInput, 'entries' | 'transactions' | 'dockings' | 'start' | 'skipped' | 'openings'>): Map<string, number> {
  const out = new Map<string, number>()
  if (!o.start || !o.entries.some((e) => e.pool === 'tax')) return out
  for (const d of deliveries({ ...o, today: o.start, ictjOn: true, coveredTo: null }))
    if (d.state === 'before-start' && d.transaction && d.entry?.pool === 'tax') out.set(d.transaction.id, Math.abs(d.transaction.amount))
  return out
}

/**
 * The pairs of ICTTJ payouts not docked yet (AP-12, T341): operation id → the entry's pool and day. The engine counts
 * them by the pool at once (`FleetInput.pendingPairs`) – the docking confirms that or changes the split. A pair of nearly
 * the amount (B22) too (the bank's amount counts, as docked); a skipped entry's operation is the budget's in the usual
 * order (N45), one with a docking of its own keeps it.
 */
export function pendingPairsOf(list: readonly Delivery[]): Map<string, PendingPair> {
  const out = new Map<string, PendingPair>()
  for (const d of list) if (d.state === 'pending' && d.entry && d.transaction && !d.docking) out.set(d.transaction.id, { pool: d.entry.pool, entryDate: d.entry.date })
  return out
}

/** The days the game must not freeze yet (B20): a paired payout not docked – its pool decides where the money goes. */
export function pendingPairDays(list: readonly Delivery[]): string[] {
  return [...new Set(list.filter((d) => d.state === 'pending' && d.entry && d.transaction).map((d) => d.transaction!.date))].sort()
}

/** The ship computed with this operation (and its docking) in – what a docking would do. */
export function withDocking(input: FleetInput, tx: Transaction, docking: Docking | null): FleetState {
  const dockings = (input.dockings ?? []).filter((d) => d.transactionId !== tx.id && (!docking?.ictjEntryId || d.ictjEntryId !== docking.ictjEntryId))
  return computeFleet({
    ...input,
    transactions: [...input.transactions.filter((t) => t.id !== tx.id), tx],
    dockings: docking ? [...dockings, docking] : dockings
  })
}

/** The operation's moves in the layers after such a docking. */
export function previewDocking(input: FleetInput, tx: Transaction, docking: Docking | null): Moves {
  return withDocking(input, tx, docking).log.find((e) => e.txId === tx.id)?.moves ?? {}
}
