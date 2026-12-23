/**
 * „Saldo Gotówki na start: 0 zł” (D143 – WAR-2 in a budget started before 1.27.1): a one-time proposal on the Pulpit, only
 * where it applies (`cashStartGaps`: an account without its opening balance – the cash, an archived one, any (the user's
 * answer of 23.12.2026, D161) – its history before the start counted in the start's money), with the preview of what it changes
 * (`cashStartEffect`) and „Cofnij”. One proposal for all those accounts, one answer (T986). Nothing is counted again by
 * itself (R7, R11 – the history from the start only on the user's word): taken – the openings of 0 zł at the start's day
 * are written ('set'); refused – nothing changes ('kept'). Either answer is the budget's (`settings.budget.cashStart` in
 * fi.json – every computer and the phone) and the proposal never comes back; a budget the wizard starts since 1.28.0 has
 * 'wizard' there from its start (T928 – every account's opening written by the start).
 */
import { useMemo } from 'react'
import { computeFleet, type FleetState } from '@shared/calc/fleet'
import { cashStartEffect, type CashStartLine } from '@shared/calc/effect'
import { warsawNow } from '@shared/calc/dates'
import { cashStartGaps, type CashStartGap } from '@shared/calc/start'
import { cashStartOpeningId } from '@shared/calc/balances'
import { balanceSchema, SCHEMA_VERSION, type Balance, type CashStartAnswer, type SettingsFile, type Transaction } from '@shared/schema'
import { copyIsNow, useCopyIsNow } from '../../store/copyNow'
import { addRecord, canWrite, deleteOrSay, listOf, updateSettings, useData, writesInBackground } from '../../store/data'
import { fleetInputNow, fleetNow, useToday } from '../../store/fleet'
import { toast } from '../../store/ui'
import { asLeft, leftNow, undoable } from '../../store/undo'
import { plnText, signedPln } from '../../components/fields'
import { plDate } from '../../lib/format'
import { countLabel } from '@shared/format'

/** The proposal's case: the accounts it sets and the budget's start. */
export interface CashStartOffer {
  gaps: CashStartGap[]
  start: string
}

/**
 * The day 1.27.1 came out (22.12.2026, T928): its wizard writes every account's opening (an empty field – the cash, an
 * archived account – 0 zł). A budget started that day or later has all of them – WAR-2 is not there, so nothing is
 * proposed, even without the mark (a start of 1.27.1, before 1.28.0, has none).
 */
export const CASH_WIZARD_SINCE = '2026-12-22'

/**
 * The proposal now, or null (D143, T961): a budget the problem may be in – its start set, nothing in `cashStart` (no answer,
 * and not started by the wizard since 1.28.0: 'wizard' – the start set every account), started before 1.27.1 came out
 * (`CASH_WIZARD_SINCE`) and before today (a start's records on their way get a day to come) – and an account it applies
 * to. The start's openings of other accounts say nothing (B8: none for an account that had one; a date changed in
 * Ustawienia → Konta).
 */
export function cashStartOfferOf(fi: SettingsFile | null, transactions: readonly Transaction[], balances: readonly Balance[], today: string): CashStartOffer | null {
  const start = fi?.settings.budget.start ?? null
  if (!fi || !start || fi.settings.budget.cashStart != null || start >= CASH_WIZARD_SINCE || start >= today) return null
  const gaps = cashStartGaps(fi.settings.accounts, start, today, transactions, balances)
  return gaps.length ? { gaps, start } : null
}

type DataNow = ReturnType<typeof useData.getState>

/**
 * A record file of the balances the folder cannot read now (a file only online, damaged, of a newer version): an account's
 * opening may be in it. A file whose name is no record's (`unknown-file`) is read by no device – no opening.
 */
const balancesUnread = (s: DataNow): boolean => s.problems.some((p) => p.relPath.startsWith('balances/') && p.kind !== 'unknown-file')

/**
 * Not now (D143, T446): the start's records of this computer not all in the folder yet (`startLeft` – „Dokończ”), or the
 * folder not as the app writes on its own (`writesInBackground`: shown in full, not read only, not switching, nothing
 * being written) – a start's opening may come with them; a file of the opening balances unread now (`balancesUnread` –
 * every account, an active bank account too: its opening may be the file). The phone's copy not of now – `copyIsNow`.
 */
const notNow = (s: DataNow): boolean => !!s.startLeft || !writesInBackground(s) || balancesUnread(s)

/** Why „Ustaw 0 zł” waits now (`notNow`, `copyIsNow`), or null. */
function heldText(s: DataNow): string | null {
  if (s.startLeft || !writesInBackground(s)) return 'rekordy startu budżetu albo zmiany jeszcze się zapisują'
  if (balancesUnread(s)) return 'plik salda otwarcia w folderze jest teraz nieczytelny (Synchronizacja)'
  return copyIsNow() ? null : 'telefon jeszcze pobiera zmiany z OneDrive'
}

/** The proposal as the store holds it now (`notNow`, a phone's copy not of now – none). */
export function cashStartOfferIn(s: DataNow, today: string): CashStartOffer | null {
  return notNow(s) || !copyIsNow() ? null : cashStartOfferOf(s.fi, listOf(s.records.transactions), listOf(s.records.balances ?? {}), today)
}

/**
 * The Pulpit's proposal (D143): none while it is not the time (`notNow` – also a folder that cannot be written; on the phone
 * until a sync's run since the app came to the front went through – a computer's start may be on its way in it).
 */
export function useCashStartOffer(): CashStartOffer | null {
  const fi = useData((s) => s.fi)
  const transactions = useData((s) => s.records.transactions)
  const balances = useData((s) => s.records.balances)
  const held = useData(notNow)
  const copy = useCopyIsNow()
  const today = useToday()
  return useMemo(() => (held || !copy ? null : cashStartOfferOf(fi, listOf(transactions), listOf(balances ?? {}), today)), [held, copy, fi, transactions, balances, today])
}

/**
 * One cash account named as the budget's own („Gotówka” – an archived namesake is „Gotówka (zarchiwizowane)”, never it),
 * else by its name; several – together, by their names.
 */
const isCash = (gaps: readonly CashStartGap[]) => gaps.length === 1 && gaps[0]!.kind === 'cash' && gaps[0]!.label.trim().toLowerCase() === 'gotówka'
const several = (gaps: readonly CashStartGap[]) => gaps.length > 1

/** The accounts' names: „„Gotówka” i „Stare konto””, „„A”, „B” i „C””; an archived namesake – „„Gotówka” (zarchiwizowane)”. */
function namesOf(gaps: readonly CashStartGap[]): string {
  const names = gaps.map((g) => (g.label === g.name ? `„${g.name}”` : `„${g.name}”${g.label.slice(g.name.length)}`))
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} i ${names.at(-1)!}` : (names[0] ?? '')
}

/** The accounts after „saldo” – by the account's own name: „Gotówki”, „konta „Stare konto””, „kont „Gotówka” i „Stare konto””. */
export function cashStartWhose(gaps: readonly CashStartGap[]): string {
  if (isCash(gaps)) return 'Gotówki'
  return several(gaps) ? `kont ${namesOf(gaps)}` : `konta ${namesOf(gaps)}`
}

/** „Saldo Gotówki” – „Salda kont „Gotówka” i „Stare konto”” (the proposal's words wherever it speaks). */
export const cashStartBalance = (gaps: readonly CashStartGap[]): string => `${several(gaps) ? 'Salda' : 'Saldo'} ${cashStartWhose(gaps)}`

/** „bez zapisanego salda Gotówki” – „bez zapisanych sald kont „Gotówka” i „Stare konto””. */
export const cashStartWithout = (gaps: readonly CashStartGap[]): string => `${several(gaps) ? 'bez zapisanych sald' : 'bez zapisanego salda'} ${cashStartWhose(gaps)}`

/** Whose history: „jej” (Gotówka), „jego” (an account), „ich” (several). */
export const cashStartTheir = (gaps: readonly CashStartGap[]): string => (several(gaps) ? 'ich' : isCash(gaps) ? 'jej' : 'jego')

/** A cash account among them: the ATM withdrawals imported as transfers to it are the history's usual part (T422). */
export const cashStartHasCash = (gaps: readonly CashStartGap[]): boolean => gaps.some((g) => g.kind === 'cash')

/** Each one the wizard before 1.27.1 read as 0 zł without writing it (T158): the cash, an archived account. */
const wizardZero = (gaps: readonly CashStartGap[]): boolean => gaps.every((g) => g.kind === 'cash' || g.archived)

/**
 * Why the proposal (the dialog's first words; the hidden amounts masked): the cash or an archived account – the wizard read
 * its empty field as 0 zł yet wrote nothing; another (added after the start, or its start's opening still on its way from
 * OneDrive) – it has no opening, and a start's opening coming later takes over the proposal's (T989).
 */
export function cashStartWhy(o: CashStartOffer): string {
  const count = o.gaps.reduce((a, g) => a + g.count, 0)
  const before = o.gaps.reduce((a, g) => a + g.before, 0)
  const atm = cashStartHasCash(o.gaps) ? ' (np. wypłaty z bankomatu zapisane jako przelew własny)' : ''
  const history = `do pieniędzy startu (${plDate(o.start)}) liczy się ${cashStartTheir(o.gaps)} historia sprzed startu: ${countLabel(count, 'operacja', 'operacje', 'operacji')}, razem ${plnText(before)} zł${atm}`
  if (wizardZero(o.gaps)) return `Kreator startu bierze puste saldo za 0 zł, ale ten budżet wystartował ${cashStartWithout(o.gaps)} – dlatego ${history}.`
  if (several(o.gaps)) return `Konta ${namesOf(o.gaps)} nie mają salda otwarcia – ${history}. Jeśli ich salda są jeszcze w drodze z OneDrive, salda z propozycji im ustąpią.`
  return `Konto ${namesOf(o.gaps)} nie ma salda otwarcia – ${history}. Jeśli jego saldo jest jeszcze w drodze z OneDrive, saldo z propozycji mu ustąpi.`
}

/** The proposal's name: „Saldo Gotówki na start: 0 zł” (D143). */
export const cashStartLabel = (gaps: readonly CashStartGap[]): string => `${cashStartBalance(gaps)} na start: 0 zł`

/** The Pulpit's line: what the start's money counts now (the hidden amounts masked). */
export function cashStartText(o: CashStartOffer): string {
  const before = o.gaps.reduce((a, g) => a + g.before, 0)
  const who = isCash(o.gaps) ? 'Gotówka nie ma' : several(o.gaps) ? `Konta ${namesOf(o.gaps)} nie mają` : `Konto ${namesOf(o.gaps)} nie ma`
  return `${who} salda na start – do pieniędzy startu (${plDate(o.start)}) liczy się ${cashStartTheir(o.gaps)} historia sprzed startu: ${signedPln(before)} zł.`
}

/**
 * The openings of 0 zł at the start's day the proposal writes (one per account it applies to), each with its id derived
 * from the account and the start (`derivedId`): two devices taking it write one record (the same id) – at most a sync copy of
 * the same content (their stamps differ; its card in Synchronizacja), never a second opening. The account in the seed too:
 * fixed accounts' ids share their time.
 */
export function cashStartOpenings(o: CashStartOffer, now: string): Balance[] {
  return o.gaps.map((g) =>
    balanceSchema.parse({ schemaVersion: SCHEMA_VERSION, id: cashStartOpeningId(g.accountId, o.start), createdAt: now, updatedAt: now, date: o.start, accountId: g.accountId, kind: 'opening', amount: 0 })
  )
}

/** The ship's state with the proposal taken – the engine's input now with the openings of 0 zł (the history counted again). */
export function fleetWithCashStart(o: CashStartOffer): FleetState | null {
  const input = fleetInputNow()
  return input ? computeFleet({ ...input, balances: [...(input.balances ?? []), ...cashStartOpenings(o, new Date().toISOString())] }) : null
}

/** What the proposal changes (the dialog's preview): only the lines that change; an account by the proposal's name of it. */
export function cashStartPreview(o: CashStartOffer): CashStartLine[] | null {
  const before = fleetNow()
  const after = before ? fleetWithCashStart(o) : null
  if (!before || !after) return null
  const labels = new Map(o.gaps.map((g) => [`account:${g.accountId}`, `${g.label} – saldo teraz`]))
  return cashStartEffect(before, after, o.gaps.map((g) => g.accountId)).map((l) => (labels.has(l.key) ? { ...l, label: labels.get(l.key)! } : l))
}

/** The answer written into fi.json (absent – not answered). */
function answer(value: CashStartAnswer | undefined): boolean {
  return updateSettings((f) => {
    const { cashStart: _was, ...budget } = f.settings.budget
    return { ...f, settings: { ...f.settings, budget: value ? { ...budget, cashStart: value } : budget } }
  })
}

/**
 * The proposal now has an account the shown one did not (come since – an import of an archived account's history): said,
 * true – the answer waits for the window showing it (`what` – „ustaw” / „zdecyduj” jeszcze raz).
 */
function refusedUnseen(o: CashStartOffer, now: CashStartOffer, what: 'ustaw' | 'zdecyduj'): boolean {
  const seen = new Set(o.gaps.map((g) => g.accountId))
  const unseen = now.gaps.filter((g) => !seen.has(g.accountId))
  if (!unseen.length) return false
  toast(`Propozycja obejmuje teraz także ${several(unseen) ? 'konta' : 'konto'} ${namesOf(unseen)} – sprawdź skutek i ${what} jeszcze raz.`, 'info', 8000)
  return true
}

/**
 * „Ustaw” (D143): the openings of 0 zł at the start's day for the accounts and the answer 'set' – the history counted
 * again from the start. „Cofnij” deletes the openings still as written and the answer (an opening changed since stays,
 * said). false = nothing written.
 */
export function takeCashStart(o: CashStartOffer): boolean {
  if (!canWrite()) return false
  const s = useData.getState()
  const why = heldText(s)
  if (why) {
    toast(`${cashStartBalance(o.gaps)} na start ustawisz za chwilę – ${why}.`, 'error', 6000)
    return false
  }
  // As the folder holds it now: another computer (or the phone) may have answered or set an account's opening meanwhile.
  // An account the preview did not show (come since – an import of an archived account's history): nothing written, the
  // proposal not answered for it unseen – the window shows it now, taken again („Ustaw” with it in the preview).
  const now = cashStartOfferIn(s, warsawNow().date)
  if (!now || now.start !== o.start || refusedUnseen(o, now, 'ustaw')) return false
  const openings = cashStartOpenings(now, new Date().toISOString())
  const written: Balance[] = []
  for (const b of openings) {
    if (!addRecord('balances', b)) break
    written.push(b)
  }
  if (!written.length) return false
  answer('set')
  const left = written.map((b) => ({ id: b.id, left: leftNow('balances', b.id) }))
  toast(`${cashStartLabel(now.gaps)} – ustawione; budżet policzony od startu od nowa.`, 'success', 10000, {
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
 * „Zostaw bez zmian” and the banner's „×” (D143): the answer 'kept' – the proposal never comes back; an account's opening can
 * still be set in Ustawienia → Konta. „Cofnij” brings the proposal back while the answer is still that one. An account the
 * shown proposal did not have – nothing written (as „Ustaw”): never refused for it unseen.
 */
export function keepCashStart(o: CashStartOffer): boolean {
  if (!canWrite()) return false
  const s = useData.getState()
  const fi = s.fi
  if (!fi || fi.settings.budget.cashStart != null) return false
  const now = cashStartOfferOf(fi, listOf(s.records.transactions), listOf(s.records.balances ?? {}), warsawNow().date)
  if (now && refusedUnseen(o, now, 'zdecyduj')) return false
  if (!answer('kept')) return false
  toast(`${cashStartBalance(o.gaps)} na start ${several(o.gaps) ? 'zostają puste' : 'zostaje puste'} – ta propozycja nie wróci (saldo otwarcia ustawisz w Ustawieniach → Konta).`, 'info', 8000, {
    label: 'Cofnij',
    run: () => {
      if (useData.getState().fi?.settings.budget.cashStart === 'kept') answer(undefined)
    }
  })
  return true
}

/** A line of the preview: „Bufor płynności 12 000,00 zł → 11 100,00 zł” (the hidden amounts masked). */
export const previewAmount = (v: number | null): string => (v == null ? '—' : `${plnText(v)} zł`)
