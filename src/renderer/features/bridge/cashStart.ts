/**
 * „Saldo Gotówki na start: 0 zł” (D143 – WAR-2 in a budget started before 1.27.1): a one-time proposal on the Pulpit, only
 * where it applies (`cashStartGaps`: the cash without its opening balance, its history before the start counted in the
 * start's money), with the preview of what it changes (`cashStartEffect`) and „Cofnij”. Nothing is counted again by itself
 * (R7, R11 – the history from the start only on the user's word): taken – the openings of 0 zł at the start's day are
 * written ('set'); refused – nothing changes ('kept'). Either answer is the budget's (`settings.budget.cashStart` in
 * fi.json – every computer and the phone) and the proposal never comes back.
 */
import { useMemo } from 'react'
import { computeFleet, type FleetState } from '@shared/calc/fleet'
import { cashStartEffect, type LayersLine } from '@shared/calc/effect'
import { warsawNow } from '@shared/calc/dates'
import { cashStartGaps, type CashStartGap } from '@shared/calc/start'
import { newId } from '@shared/ids'
import { balanceSchema, SCHEMA_VERSION, type Balance, type CashStartAnswer, type SettingsFile, type Transaction } from '@shared/schema'
import { addRecord, canWrite, deleteOrSay, listOf, updateSettings, useData, useFolderLocked } from '../../store/data'
import { fleetInputNow, fleetNow, useToday } from '../../store/fleet'
import { toast } from '../../store/ui'
import { asLeft, leftNow, undoable } from '../../store/undo'
import { plnText, signedPln } from '../../components/fields'
import { plDate } from '../../lib/format'

/** The proposal's case: the cash accounts it sets and the budget's start. */
export interface CashStartOffer {
  gaps: CashStartGap[]
  start: string
}

/** The proposal now, or null: not answered yet, the budget's start set, a cash account it applies to (D143). */
export function cashStartOfferOf(fi: SettingsFile | null, transactions: readonly Transaction[], balances: readonly Balance[], today: string): CashStartOffer | null {
  const start = fi?.settings.budget.start ?? null
  if (!fi || !start || fi.settings.budget.cashStart != null) return null
  const gaps = cashStartGaps(fi.settings.accounts, start, today, transactions, balances)
  return gaps.length ? { gaps, start } : null
}

/** The Pulpit's proposal (D143): none in a folder that cannot be written (nothing could be set or refused there). */
export function useCashStartOffer(): CashStartOffer | null {
  const fi = useData((s) => s.fi)
  const transactions = useData((s) => s.records.transactions)
  const balances = useData((s) => s.records.balances)
  const locked = useFolderLocked()
  const today = useToday()
  return useMemo(() => (locked ? null : cashStartOfferOf(fi, listOf(transactions), listOf(balances ?? {}), today)), [locked, fi, transactions, balances, today])
}

/** One cash account named as the budget's own („Gotówka”), else by its name; several – together. */
const isCash = (gaps: readonly CashStartGap[]) => gaps.length === 1 && gaps[0]!.name.trim().toLowerCase() === 'gotówka'

/** The proposal's button and the dialog's title: „Saldo Gotówki na start: 0 zł” (D143). */
export function cashStartLabel(gaps: readonly CashStartGap[]): string {
  if (isCash(gaps)) return 'Saldo Gotówki na start: 0 zł'
  return gaps.length === 1 ? `Saldo konta „${gaps[0]!.name}” na start: 0 zł` : 'Salda kont gotówkowych na start: 0 zł'
}

/** The Pulpit's line: what the start's money counts now (the hidden amounts masked). */
export function cashStartText(o: CashStartOffer): string {
  const before = o.gaps.reduce((a, g) => a + g.before, 0)
  const who = isCash(o.gaps) ? 'Gotówka nie ma' : o.gaps.length === 1 ? `Konto „${o.gaps[0]!.name}” nie ma` : 'Konta gotówkowe nie mają'
  const whose = o.gaps.length > 1 ? 'ich' : 'jego'
  return `${who} salda na start – do pieniędzy startu (${plDate(o.start)}) liczy się ${isCash(o.gaps) ? 'jej' : whose} historia sprzed startu: ${signedPln(before)} zł.`
}

/** The openings of 0 zł at the start's day the proposal writes (one per cash account it applies to). */
export function cashStartOpenings(o: CashStartOffer, now: string): Balance[] {
  return o.gaps.map((g) => balanceSchema.parse({ schemaVersion: SCHEMA_VERSION, id: newId(), createdAt: now, updatedAt: now, date: o.start, accountId: g.accountId, kind: 'opening', amount: 0 }))
}

/** The ship's state with the proposal taken – the engine's input now with the openings of 0 zł (the history counted again). */
export function fleetWithCashStart(o: CashStartOffer): FleetState | null {
  const input = fleetInputNow()
  return input ? computeFleet({ ...input, balances: [...(input.balances ?? []), ...cashStartOpenings(o, new Date().toISOString())] }) : null
}

/** What the proposal changes (the dialog's preview): only the lines that change. */
export function cashStartPreview(o: CashStartOffer): LayersLine[] | null {
  const before = fleetNow()
  const after = before ? fleetWithCashStart(o) : null
  return before && after ? cashStartEffect(before, after, o.gaps.map((g) => g.accountId)) : null
}

/** The answer written into fi.json (absent – not answered). */
function answer(value: CashStartAnswer | undefined): boolean {
  return updateSettings((f) => {
    const { cashStart: _was, ...budget } = f.settings.budget
    return { ...f, settings: { ...f.settings, budget: value ? { ...budget, cashStart: value } : budget } }
  })
}

/**
 * „Ustaw” (D143): the openings of 0 zł at the start's day for the cash accounts and the answer 'set' – the history counted
 * again from the start. „Cofnij” deletes the openings still as written and the answer (an opening changed since stays,
 * said). false = nothing written.
 */
export function takeCashStart(o: CashStartOffer): boolean {
  if (!canWrite()) return false
  // As the folder holds it now: another computer (or the phone) may have answered or set the cash's opening meanwhile.
  const s = useData.getState()
  const fresh = cashStartOfferOf(s.fi, listOf(s.records.transactions), listOf(s.records.balances ?? {}), warsawNow().date)
  if (!fresh || fresh.start !== o.start) return false
  const openings = cashStartOpenings(fresh, new Date().toISOString())
  const written: Balance[] = []
  for (const b of openings) {
    if (!addRecord('balances', b)) break
    written.push(b)
  }
  if (!written.length) return false
  answer('set')
  const left = written.map((b) => ({ id: b.id, left: leftNow('balances', b.id) }))
  toast(`${cashStartLabel(fresh.gaps)} – ustawione; budżet policzony od startu od nowa.`, 'success', 10000, {
    label: 'Cofnij',
    run: () => {
      const back = undoable(left, (x) => asLeft('balances', x.id, x.left), 'salda otwarcia')
      for (const x of back) void deleteOrSay('balances', x.id)
      if (back.length && useData.getState().fi?.settings.budget.cashStart === 'set') answer(undefined)
    }
  })
  return true
}

/**
 * „Zostaw bez zmian” and the banner's „×” (D143): the answer 'kept' – the proposal never comes back; the cash's opening can
 * still be set in Ustawienia → Konta. „Cofnij” brings the proposal back while the answer is still that one.
 */
export function keepCashStart(): boolean {
  if (!canWrite()) return false
  const fi = useData.getState().fi
  if (!fi || fi.settings.budget.cashStart != null || !answer('kept')) return false
  toast('Saldo Gotówki na start zostaje puste – ta propozycja nie wróci (saldo otwarcia ustawisz w Ustawieniach → Konta).', 'info', 8000, {
    label: 'Cofnij',
    run: () => {
      if (useData.getState().fi?.settings.budget.cashStart === 'kept') answer(undefined)
    }
  })
  return true
}

/** A line of the preview: „Bufor płynności 12 000,00 zł → 11 100,00 zł” (the hidden amounts masked). */
export const previewAmount = (v: number | null): string => (v == null ? '—' : `${plnText(v)} zł`)
