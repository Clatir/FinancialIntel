/**
 * Docking a delivery (E5, D72): the docking record (each ICTTJ entry at most once – T15) and, for a payout without a
 * pair in the bank, its operation on Portfel XTB. Undone with „Cofnij”; taken back later with „Wycofaj dokowanie”
 * (AP-9 – `undockDelivery`).
 */
import { asPayout, dockedText, notPairOf, type Delivery } from '@shared/calc/dock'
import { countsByPool } from '@shared/calc/fleet'
import { topUpConfirmation } from '@shared/calc/inbox'
import { dockingIdOf, undockingOf, walletOperationId } from '@shared/calc/undock'
import { ICTJ_POOL_LABEL } from '@shared/ictj'
import { newId } from '@shared/ids'
import { deepEqual } from '@shared/merge'
import { dockingSchema, SCHEMA_VERSION, transactionSchema, XTB_WALLET_ACCOUNT_ID, type Docking, type Transaction } from '@shared/schema'
import { addRecord, canWrite, deleteOrSay, listOf, NEWER_RECORD_MESSAGE, updateRecord, updateSettings, useData } from '../../store/data'
import { toast, undoKept } from '../../store/ui'
import { asLeft, leftNow, movesConfirmed, undoable } from '../../store/undo'
import { playSound } from '../../lib/sounds'
import { plnText } from '../../components/fields'
import { plDate } from '../../lib/format'

/** A split changed in the window (grosze); null = the docking order, as proposed. */
export interface SplitDraft {
  hull: number
  goals: Record<string, number>
  taxHold: number
}

/** The operation of a payout without a pair in the bank: on Portfel XTB (D56 – no export there), on the entry's day. */
export function walletOperation(d: Delivery, now: string): Transaction {
  const pool = d.entry ? ` (pula ${ICTJ_POOL_LABEL[d.entry.pool]})` : ''
  return transactionSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    // One id per payout (B17): docked on two computers before the sync, it is one file – never twice the money.
    id: d.entry ? walletOperationId(d.entry.id) : newId(),
    createdAt: now,
    updatedAt: now,
    date: d.date,
    accountId: XTB_WALLET_ACCOUNT_ID,
    kind: 'trading',
    amount: d.direction === 'in' ? d.amount : -d.amount,
    counterparty: 'XTB',
    // The names of the docking window and the bridge (N43).
    title: d.direction === 'in' ? `Wypłata z ICTTJ${pool}` : `Dopłata do konta maklerskiego z ICTTJ${pool}`,
    note: d.entry?.note ?? ''
  })
}

/** The docking record of a delivery with its operation (the pool of its ICTTJ entry, the split of the window). */
export function dockingOf(d: Delivery, tx: Transaction, split: SplitDraft | null, now: string): Docking {
  const others = split ? split.hull + split.taxHold + Object.values(split.goals).reduce((a, b) => a + b, 0) : 0
  // A payout's docking has one id too (B17); one whose entry was deleted in ICTTJ leaves its pool behind (B21).
  const kept = d.entryGone ? null : d.docking
  // A pair counted by its entry's pool already (T341): its money counts from its operation's arrival, as until now (T363) –
  // only a pair the engine counts so (`countsByPool`, przegląd N2 3.2), else from the docking as any.
  const pair = d.state === 'pending' && d.entry && d.transaction && countsByPool(d.transaction) ? d.transaction : null
  return dockingSchema.parse({
    ...(d.docking ?? { schemaVersion: SCHEMA_VERSION, id: d.entry ? dockingIdOf(d.entry.id) : newId(), createdAt: now, ...(pair ? { countedFrom: pair.createdAt } : {}) }),
    updatedAt: now,
    date: tx.date,
    transactionId: tx.id,
    ictjEntryId: d.entry?.id ?? kept?.ictjEntryId ?? null,
    entryDate: d.entry?.date ?? kept?.entryDate ?? null,
    pool: d.entry?.pool ?? kept?.pool ?? null,
    // The engine splits the operation's amount – the bank's when it differs from the entry's (B22, B59).
    split: split ? { shields: Math.max(0, Math.abs(tx.amount) - others), hull: split.hull, goals: Object.fromEntries(Object.entries(split.goals).filter(([, v]) => v > 0)), taxHold: split.taxHold } : null
  })
}

/**
 * Why a delivery is never split (DOK-3 – the window opened from a notification of before): one before the budget's start or
 * its account's opening balance, with its operation or without, and a skipped entry without one dated where Portfel XTB
 * counts nothing, or with its operation in the opening balances (`pairInOpenings`) – its money is in that balance; a skipped
 * entry whose operation has a docking of its own (`pairDocked`, DOK-2) – split already, never again on Portfel XTB (the money
 * twice); null – it may be. The direction's own word (N43): a return goes out of the bank.
 */
export function splitRefusal(d: Pick<Delivery, 'state' | 'transaction' | 'opening' | 'walletUncounted' | 'pairInOpenings' | 'pairDocked'> & Partial<Pick<Delivery, 'direction'>>): string | null {
  const money = d.direction === 'out' ? 'Wypływ' : 'Wpływ'
  if (d.state === 'skipped' && d.transaction && d.pairInOpenings)
    return d.pairInOpenings === 'opening'
      ? `${money} w banku tego wpisu jest sprzed salda otwarcia konta – te pieniądze są już w tym saldzie, FI ich nie dzieli.`
      : `${money} w banku tego wpisu jest sprzed startu budżetu – te pieniądze są już w saldach otwarcia, FI ich nie dzieli.`
  if (d.state === 'skipped' && d.pairDocked) return `${money} w banku tego wpisu jest już podzielony – przywróć wpis, żeby podzielić go z pulą wpisu.`
  const why = d.state === 'before-start' ? (d.opening ? 'opening' : 'start') : d.state === 'skipped' && !d.transaction ? d.walletUncounted : undefined
  if (!why) return null
  return why === 'opening' ? 'Ten wpis jest sprzed salda otwarcia konta – te pieniądze są już w tym saldzie, FI ich nie dzieli.' : 'Ten wpis jest sprzed startu budżetu – te pieniądze są już w saldach otwarcia, FI ich nie dzieli.'
}

/** What a docking wrote, and its way back (`Written` of the month's decision, the same shape). */
export interface WrittenDocking {
  /** „Podzielono 2 500,00 zł.” */
  text: string
  /** 'confirmed' – its operation on Portfel XTB is in a balance confirmed since: it stays, as one changed. */
  state: () => 'left' | 'changed' | 'confirmed'
  /** Take it back (only in the state 'left'); `done` – once all of it is back. */
  back: (done?: () => void) => void
}

const SPLIT_CONFIRMED = 'Nic nie cofnięto – saldo Portfela XTB z tego dnia jest już potwierdzone. Podział cofniesz w jego oknie („Cofnij podział”).'

/** The splits whose „Cofnij” waits for the disk (their ids): the same payout is not split again until it is done. */
const takingBack = new Set<string>()

/** Whether the split of this payout is being taken back (`writeDocking` would refuse it). */
export const isTakenBack = (d: Delivery): boolean => !!d.entry && takingBack.has(dockingIdOf(d.entry.id))

/**
 * A delivery docked, without a word of success (`dockDelivery` says it, the card „Nowy miesiąc” says all it saved at once);
 * null = nothing written (why – said).
 */
export function writeDocking(d: Delivery, split: SplitDraft | null): WrittenDocking | null {
  if (!canWrite()) return null
  // Before the start or its account's opening balance (DOK-3): never a split of money in that balance.
  const refused = splitRefusal(d)
  if (refused) {
    toast(refused, 'error', 6000)
    return null
  }
  // A docked delivery whose operation is not here (not synced yet, deleted): never a second operation for it.
  if (!d.transaction && d.state === 'docked') {
    toast('Operacji tego podziału nie ma w folderze (może jeszcze się synchronizuje) – podział zostaje bez zmian.', 'error', 6000)
    return null
  }
  const now = new Date().toISOString()
  const records = useData.getState().records
  // The payout's wallet operation already here (written on another computer – B17): docked with it, not again.
  const wallet = d.transaction ? null : walletOperation(d, now)
  const existing = wallet ? (records.transactions[wallet.id]?.record ?? null) : null
  const created = existing ? null : wallet
  // An inflow typed on Portfel XTB (B69): it becomes the payout – never a second operation for the same money. The
  // record as it is now (an edit since the window opened stays); „Cofnij” gives back only what the docking changed.
  const typed = d.walletTyped && d.transaction ? (records.transactions[d.transaction.id]?.record ?? d.transaction) : null
  const payout: Transaction | null = typed ? { ...asPayout(typed), updatedAt: now } : null
  const tx = payout ?? d.transaction ?? existing ?? created!
  const stored = records.dockings?.[dockingOf(d, tx, split, now).id]?.record
  const docking = dockingOf(stored && !d.docking ? { ...d, docking: stored } : d, tx, split, now)
  // Taken back a moment ago, the disk not done with it: the same files – nothing written over a „Cofnij” on its way.
  if (takingBack.has(docking.id)) {
    toast('Cofanie tego podziału jeszcze trwa – podziel za chwilę.', 'info', 5000)
    return null
  }
  const before = d.docking ?? stored ?? null
  if (created) addRecord('transactions', created)
  if (payout) updateRecord('transactions', payout.id, (cur) => ({ ...asPayout(cur), updatedAt: now }))
  if (before) updateRecord('dockings', before.id, () => docking)
  else addRecord('dockings', docking)
  // Dockings of this payout whose operation is gone (B15): they dock nothing – out of the folder.
  const orphans = d.orphans.filter((o) => o.id !== docking.id)
  for (const o of orphans) deleteOrSay('dockings', o.id)
  // As this left them: „Cofnij” takes the split back only while nothing of it changed since (T418).
  const leftDocking = leftNow('dockings', docking.id)
  const leftCreated = created ? leftNow('transactions', created.id) : null
  return {
    text: dockedText(d, tx, !!created, (g) => `${plnText(g)} zł`),
    state: () => {
      if (!asLeft('dockings', docking.id, leftDocking) || (created && !asLeft('transactions', created.id, leftCreated))) return 'changed'
      return created && movesConfirmed(created, null) ? 'confirmed' : 'left'
    },
    back: async (done) => {
      if (takingBack.has(docking.id)) return
      takingBack.add(docking.id)
      /** Nothing came in its place while the disk was asked: a split of another device has the same id (B17) and stays. */
      const free = () => (before ? asLeft('dockings', before.id, before) : !leftNow('dockings', docking.id))
      try {
        // Each file after the one before it, so nothing is taken back by halves: a docking the disk refused to delete (said)
        // keeps its operation; an operation the disk refused, changed meanwhile or counted in a balance confirmed meanwhile
        // gets its docking back – not when it is a payout no more (T657).
        if (!(before ? updateRecord('dockings', before.id, () => before) : await deleteOrSay('dockings', docking.id))) return
        if (!free()) return undoKept(0, 1)
        const op = created && leftNow('transactions', created.id)
        if (created && op) {
          const changed = !asLeft('transactions', created.id, leftCreated)
          const confirmed = !changed && movesConfirmed(created, null)
          const deleted = !changed && !confirmed && (await deleteOrSay('transactions', created.id))
          if (deleted && !free()) addRecord('transactions', op)
          else if (!deleted && free() && op.kind === created.kind) {
            if (before) updateRecord('dockings', before.id, () => docking)
            else addRecord('dockings', docking)
          }
          if (changed || (deleted && !free())) undoKept(0, 1)
          if (confirmed) toast(SPLIT_CONFIRMED, 'info', 7000)
          if (!deleted || !free()) return
        }
      } finally {
        takingBack.delete(docking.id)
      }
      // What the docking changed in the typed inflow, as it was – a field edited since stays.
      if (typed && payout)
        updateRecord('transactions', typed.id, (cur) => {
          const was = <K extends keyof Transaction>(k: K): Transaction[K] => (deepEqual(cur[k], payout[k]) ? typed[k] : cur[k])
          return { ...cur, kind: was('kind'), categoryId: was('categoryId'), counterparty: was('counterparty'), repaid: was('repaid') }
        })
      for (const o of orphans) addRecord('dockings', o)
      done?.()
    }
  }
}

export function dockDelivery(d: Delivery, split: SplitDraft | null): boolean {
  const written = writeDocking(d, split)
  if (!written) return false
  playSound('docking')
  toast(written.text, 'success', 6000, {
    label: 'Cofnij',
    run: () => {
      if (!canWrite()) return
      const state = written.state()
      if (state === 'changed') return undoKept(0, 1)
      if (state === 'confirmed') return toast(SPLIT_CONFIRMED, 'info', 7000)
      written.back()
    }
  })
  return true
}

/**
 * The extra dockings of one payout (two computers before the sync – B17): each goes, and its operation too when it is
 * one on Portfel XTB made by the docking (a bank's operation stays – an inflow to dock again). „Cofnij” brings them back.
 */
export function removeExtraDockings(d: Delivery): void {
  if (!d.extra.length || !canWrite()) return
  const ops = d.extra.filter((x) => x.transaction.accountId === XTB_WALLET_ACCOUNT_ID && !x.transaction.bank).map((x) => x.transaction)
  for (const x of d.extra) deleteOrSay('dockings', x.docking.id)
  for (const t of ops) deleteOrSay('transactions', t.id)
  toast(`Usunięto podwójny podział${ops.length ? ` i ${ops.length === 1 ? 'jego operację' : 'ich operacje'} na Portfelu XTB` : ''}.`, 'success', 8000, {
    label: 'Cofnij',
    run: () => {
      for (const t of ops) addRecord('transactions', t)
      for (const x of d.extra) addRecord('dockings', x.docking)
    }
  })
}

/**
 * „Wycofaj dokowanie” (AP-9, N-PC-2): a docked delivery taken back – its docking (with the extra ones of its entry – B17)
 * and the Portfel XTB operation the docking made go; an operation of the bank stays and waits to be docked again
 * (`calc/undock.ts`, T360). „Cofnij” brings them back. Never a write to ICTTJ's folder.
 */
export function undockDelivery(d: Delivery): boolean {
  const plan = undockingOf(d)
  if (!plan || !canWrite()) return false
  const { records } = useData.getState()
  // A record a newer version of the app wrote (B67): this one never deletes it – nothing taken back by halves.
  if (plan.dockings.some((x) => records.dockings?.[x.id]?.readOnly) || plan.transactions.some((t) => records.transactions[t.id]?.readOnly)) {
    toast(NEWER_RECORD_MESSAGE, 'error', 8000)
    return false
  }
  // The records as they are now (an edit since the list was counted is what „Cofnij” brings back).
  const dockings = plan.dockings.map((x) => records.dockings?.[x.id]?.record ?? x)
  const ops = plan.transactions.map((t) => records.transactions[t.id]?.record ?? t)
  for (const x of dockings) deleteOrSay('dockings', x.id)
  for (const t of ops) deleteOrSay('transactions', t.id)
  const what = ops.length ? ' i jego operację na Portfelu XTB' : ''
  const then = ops.length ? 'wpływ z XTB znowu czeka na podział' : 'operacja z banku zostaje i czeka na ponowny podział'
  // The amount the layers took (DO sp. 5): the operation's – the bank's when it differs from the entry's.
  toast(`Cofnięto podział ${plnText(d.transaction ? Math.abs(d.transaction.amount) : d.amount)} zł${what} – ${then}.`, 'success', 8000, {
    label: 'Cofnij',
    run: () => {
      // Docked again meanwhile – the same ids (B17), or another docking of its entry or its operation (one without a fixed
      // id: an XTB inflow without an entry, one docked before B17 – przegląd N2): that docking stays and nothing comes
      // back – else a second docking (and operation) for the same money.
      const now = useData.getState().records
      const entries = new Set(dockings.flatMap((x) => (x.ictjEntryId ? [x.ictjEntryId] : [])))
      const operations = new Set(dockings.map((x) => x.transactionId))
      if (listOf(now.dockings ?? {}).some((x) => (x.ictjEntryId != null && entries.has(x.ictjEntryId)) || operations.has(x.transactionId))) return
      for (const t of ops) if (!now.transactions[t.id]) addRecord('transactions', t)
      for (const x of dockings) if (!now.dockings?.[x.id]) addRecord('dockings', x)
    }
  })
  return true
}

/**
 * A top-up of XTB against the firewall found only in the bank, confirmed (DO sp. 12, T438): a docking record of its
 * operation without an ICTTJ entry (`topUpConfirmation` – one id per operation, counted from the operation's arrival).
 * It changes no money – the alert stays; the report goes. „Cofnij” takes it back.
 */
export function confirmTopUp(txId: string): boolean {
  if (!canWrite()) return false
  const t = useData.getState().records.transactions[txId]?.record
  if (!t) return false
  const docking = topUpConfirmation(t, new Date().toISOString())
  if (!addRecord('dockings', docking)) return false
  toast(`Potwierdzono dopłatę do XTB ${plnText(Math.abs(t.amount))} zł – wbrew firewallowi; alert zostaje.`, 'success', 8000, {
    label: 'Cofnij',
    run: () => {
      if (!canWrite()) return
      for (const x of undoable([docking], (r) => asLeft('dockings', r.id, r), 'potwierdzenia')) void deleteOrSay('dockings', x.id)
    }
  })
  return true
}

/**
 * „To nie ta para” (D146, B22): the bank's operation of nearly the amount paired with an ICTTJ payout is not its pair – one
 * to split and one before the budget's start alike (the payout's money came elsewhere, e.g. on Portfel XTB after the
 * start). The entry's id goes into the operation's `notPairOf` – never anything into ICTTJ's folder: the payout looks for
 * its money further (another operation, the bank's import, Portfel XTB), the operation is an inflow from XTB of its own.
 * „Cofnij” takes it back while the operation is as it left it. false = nothing written.
 */
export function notThePair(d: Pick<Delivery, 'entry' | 'transaction' | 'near'>): boolean {
  const e = d.entry
  const t = d.transaction
  if (!e || !t || !d.near || !canWrite()) return false
  const current = useData.getState().records.transactions[t.id]?.record
  if (!current || notPairOf(current, e)) return false
  if (!updateRecord('transactions', t.id, (r) => ({ ...r, notPairOf: [...(r.notPairOf ?? []), e.id].slice(-50) }))) return false
  const left = leftNow('transactions', t.id)
  const what = e.kind === 'withdrawal' ? 'wypłata' : 'dopłata'
  toast(`To nie ta para: ${what} z ICTTJ ${plnText(e.amount)} zł z ${plDate(e.date)} i operacja w banku ${plnText(Math.abs(t.amount))} zł z ${plDate(t.date)} – FI nie połączy ich znowu.`, 'success', 8000, {
    label: 'Cofnij',
    run: () => {
      for (const id of undoable([t.id], (x) => asLeft('transactions', x, left), 'operacje'))
        updateRecord('transactions', id, (r) => {
          const rest = (r.notPairOf ?? []).filter((x) => x !== e.id)
          const { notPairOf: _gone, ...without } = r
          return rest.length ? { ...r, notPairOf: rest } : without
        })
    }
  })
  return true
}

/** An ICTTJ entry that is not the budget's money (it went elsewhere): left out of the docking, until brought back. */
export function skipEntry(id: string, skip: boolean): boolean {
  return updateSettings((f) => {
    const list = f.settings.ictj.skipped.filter((x) => x !== id)
    return { ...f, settings: { ...f.settings, ictj: { ...f.settings.ictj, skipped: skip ? [...list, id] : list } } }
  })
}

/**
 * What „Pomiń wpis” leaves of the delivery's money (the button's hint and its toast): its operation in the bank counted in the
 * usual order – or already in the opening balances (one before the budget's start or its account's opening, B19, DOK-3:
 * never counted again); none – nothing to split. The direction's own word (N43): a return goes out of the bank.
 */
export function skipOutcome(d: Pick<Delivery, 'transaction' | 'direction'> & Partial<Pick<Delivery, 'state' | 'pairInOpenings'>>): string {
  if (!d.transaction) return 'FI nie będzie go dzielić'
  const money = `${d.direction === 'out' ? 'wypływ' : 'wpływ'} w banku`
  return d.state === 'before-start' || d.pairInOpenings ? `${money} jest już w saldach otwarcia` : `${money} zostaje w budżecie zwykłą kolejnością podziału`
}

/**
 * „Pomiń wpis” in the docking window (UX-9): the delivery's entry left out of the docking, with „Cofnij” bringing it back
 * (`skipEntry(id, false)`) – while it is still skipped (brought back meanwhile: nothing written). false = nothing written.
 */
export function skipDelivery(d: Pick<Delivery, 'entry' | 'transaction' | 'direction'> & Partial<Pick<Delivery, 'state' | 'pairInOpenings'>>): boolean {
  const e = d.entry
  if (!e || !canWrite() || !skipEntry(e.id, true)) return false
  toast(`Pominięto wpis z ICTTJ: ${plnText(e.amount)} zł z ${plDate(e.date)} – ${skipOutcome(d)}.`, 'success', 8000, {
    label: 'Cofnij',
    run: () => {
      if (useData.getState().fi?.settings.ictj.skipped.includes(e.id)) skipEntry(e.id, false)
    }
  })
  return true
}
