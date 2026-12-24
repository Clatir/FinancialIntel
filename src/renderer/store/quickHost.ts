/**
 * The main window's side of the quick entry (main/quick.ts): it answers the quick window with the data it shows
 * (categories, accounts, today's energy, the officer's hints) and saves the operations typed there – the main window
 * owns the data folder's records.
 */
import type { QuickAction, QuickData, QuickLast, QuickResult } from '@shared/api'
import { confirmedChanges } from '@shared/calc/balances'
import { entryAccount, quickTemplates } from '@shared/calc/quick'
import { hashTags, withoutHashTags, withTags } from '@shared/calc/tags'
import { knownTagsOf, lastTagOf } from '../features/tags/state'
import { daysInMonth, warsawNow } from '@shared/calc/dates'
import { loanChoices } from '@shared/calc/loans'
import { categoryIndex } from '@shared/calc/operations'
import { cashDebtOf } from '@shared/calc/repayments'
import type { ShopFill } from '@shared/calc/shops'
import { newId } from '@shared/ids'
import { sameContentAs } from '@shared/merge'
import { foreignOf, lastCurrencyOf } from '@shared/foreign'
import { shareSplits } from '@shared/calc/share'
import { envelopeKind, inflowOf, SCHEMA_VERSION, shareSchema, transactionSchema, ulidSchema, type Share, type Transaction } from '@shared/schema'
import { rememberInflows, sureCoversOf } from '../features/household/actions'
import { plnText } from '../components/fields'
import { api } from '../lib/api'
import { plDate } from '../lib/format'
import { playSound } from '../lib/sounds'
import { addRecord, canWrite, listOf, unsavedOf, updateRecord, useData, writeNow } from './data'
import { recentCategoryIds } from '../features/operations/pick'
import { deleteOperation, dockedIn, newOperation } from '../features/operations/state'
import { draftOf, lastOf } from '../features/quick/draftOf'
import { hintIndexNow, officerNow } from './officer'
import { fleetNow, fleetWithout } from './fleet'
import { shopsNow } from './shops'
import { useMachine } from './machine'
import { eveningDayNow, eveningNow, snoozeFromEntry } from '../features/evening/state'
import { closeToast, toast, useUi } from './ui'
import { asLeft, leftNow } from './undo'

const ACCOUNT_KEY = 'fi.operations.account'

function lastAccount(): string | null {
  try {
    return localStorage.getItem(ACCOUNT_KEY)
  } catch {
    return null
  }
}

export function quickData(): QuickData | null {
  const s = useData.getState()
  const fi = s.fi
  if (!fi || s.phase !== 'ready') return null
  const cats = categoryIndex(fi.settings.categories)
  const categories = fi.settings.categories
    .filter((c) => !c.archived)
    .map((c) => {
      const main = cats.mainOf(c.id)
      return { id: c.id, label: cats.label(c.id), mainId: main?.id ?? c.id, envelope: main ? envelopeKind(main) : null }
    })
  const accounts = fi.settings.accounts.filter((a) => !a.archived).map((a) => ({ id: a.id, name: a.name }))
  // An entry being corrected: the debts and today's amount as if it were not there – its new content is counted over them.
  const corrected = editing ? s.records.transactions[editing]?.record : undefined
  const fleet = corrected ? fleetWithout(corrected.id) : fleetNow()
  const today = warsawNow().date
  const { counterparties } = officerNow()
  const shops = shopsNow()
  // The evening its reminder may still be put off for (T2): the reminder on, no expense of the day yet.
  const eveningOpen = useMachine.getState().prefs.notify.evening && eveningNow()?.done === false
  return {
    categories,
    accounts,
    // The account used last in the folder (AP-20, AP-28: the second computer and a new one too), else on this computer.
    accountId: entryAccount(accounts, lastAccount(), listOf(s.records.transactions), listOf(s.records.scheduled)) ?? '',
    energyLeft: fleet?.daily ? fleet.daily.energy : null,
    monthEnergy: fleet?.started && fleet.salary != null ? fleet.energy : null,
    envelopesLeft: Object.fromEntries((fleet?.envelopes ?? []).map((e) => [e.categoryId, e.left])),
    // As the engine counts today's energy (N3, AP-13): the month's energy caps it, today's refunds of earlier purchases.
    daily: fleet?.daily
      ? {
          today: fleet.today,
          limit: fleet.daily.limit,
          spentBefore: fleet.daily.spentBefore,
          spentToday: fleet.daily.spentToday,
          days: daysInMonth(fleet.month),
          returned: fleet.daily.returnedBy,
          month: fleet.started ? { energy: fleet.energy, spends: fleet.salary != null } : null
        }
      : null,
    quietHours: fi.settings.orders.quietHours,
    impulseThreshold: fi.settings.orders.impulseThreshold,
    lastByBrand: shops.lastByBrand,
    counterparties,
    shopAccounts: shops.accounts,
    usual: shops.usual,
    recentCategories: recentCategoryIds(listOf(s.records.transactions)).slice(0, 20),
    frequentCategories: hintIndexNow().frequent.out.slice(0, 20),
    rules: fi.settings.import.rules,
    aliases: fi.settings.import.aliases,
    members: fi.settings.household.members
      .filter((m) => !m.archived)
      .map((m) => {
        const b = fleet?.receivables.members.find((x) => x.memberId === m.id)
        const back = fleet ? (cashDebtOf(fleet.household, m.id, fi.settings.import.notDuplicates)?.amount ?? null) : null
        return { id: m.id, name: m.name, owed: b?.owed ?? 0, deposit: b?.deposit ?? 0, inflow: inflowOf(m), via: m.via ?? null, back }
      }),
    // The open loans given (D100): any inflow may repay one.
    loans: loanChoices(listOf(s.records.loans), fleet?.loans).map((l) => ({ id: l.id, name: l.name, open: l.open })),
    hideAmounts: useMachine.getState().prefs.hideAmounts,
    // Another folder opening (AF-75): nothing taken until it is open – the lists and the energy are still the old one's.
    readOnly: !!s.status?.readOnly || s.switching,
    readOnlyReason: s.switching ? QUICK_SWITCHING : (s.status?.readOnlyReason ?? null),
    // The folder the lists are of (AF-75): a draft made with another folder's lists is not saved into this one.
    folder: s.status?.dataDir ?? null,
    ...quickTemplates(listOf(s.records.transactions), today, fi.settings.import.aliases, shops.index),
    knownTags: knownTagsOf(listOf(s.records.transactions)),
    lastTag: lastTagOf(listOf(s.records.transactions), today),
    lastCurrency: lastCurrencyOf(listOf(s.records.transactions)),
    evening: eveningOpen ? eveningDayNow() : null,
    lastEntry: lastSaved && asSaved(lastSaved) ? lastOf(s.records.transactions[lastSaved]!.record, fi.settings.household.members, today) : null,
    editing: corrected ? { ...lastOf(corrected, fi.settings.household.members, today), draft: draftOf(corrected) } : null
  }
}

/** What the quick window sends: an expense, an income or a purchase a household member finances, with its lines and the log. */
export interface QuickDraft {
  /** The operation's id, given in the quick window (B51): a draft that comes twice is saved once. */
  id?: string
  /** The saved entry this draft corrects (P5, „Popraw”): the same record changed, never a second one. */
  editOf?: string
  /** The data folder of the lists it was typed with (`QuickData.folder`, AF-75). */
  folder?: string | null
  kind: 'expense' | 'income' | 'refundable'
  /** Grosze, > 0. */
  amount: number
  categoryId: string | null
  accountId: string
  date: string
  time: string | null
  counterparty: string
  note: string
  impulse: 'plan' | 'impulse' | null
  logNote: string
  /** A household member's money: repays what they owe first (D80). */
  household: boolean
  /** The household member (D80): who finances the purchase ('refundable'), whose money the income is (`household`). */
  memberId: string | null
  /** A household member's money: the rest beyond their debt is their advance (else income). */
  advance: boolean
  /** A purchase the member gives ('refundable', D83): nobody owes it. */
  gift?: boolean
  splits: Array<{ amount: number; categoryId: string | null; refundable: boolean; memberId?: string | null; gift?: boolean }>
  /** A purchase financed by several people (D83, „Wspólnie”): its lines made from it. */
  share?: Share | null
  /** A household member's money carrying others' (D81, „w tym za …”): their parts, the rest the sender's. */
  shares?: Array<{ memberId: string; amount: number; advance: boolean; inflowKind?: 'income' | 'advance'; advanceChosen?: boolean }>
  /**
   * The part of an income repaying a loan given (D100, T359 – whoever sent it): its loan and amount (the whole amount –
   * all of it); the rest as the income says (a member's money, income).
   */
  loanPart?: { loanId: string; amount: number } | null
  /** „Zaliczka / przychód” switched by the user (N39): only then remembered for a member still asked (D80 b). */
  advanceChosen?: boolean
  /** Its tags (F17); „#słowo” in the counterparty or the note adds one too. */
  tags?: string[]
  /**
   * Its amount in another currency (AP-48, T493 – information only): open with no amount yet – `amount` 0; saved only
   * with an amount and a currency's code other than PLN.
   */
  foreign?: { amount: number; currency: string } | null
}

/** The operation of a quick draft (or why not); `partial` – without its amount yet („Pełny formularz” takes it as it is). */
export function quickTransaction(d: QuickDraft, now = new Date().toISOString(), partial = false): Transaction | string {
  if (!Number.isInteger(d.amount) || (partial ? d.amount < 0 : d.amount <= 0)) return 'Wpisz kwotę.'
  if (!d.accountId) return 'Wybierz konto.'
  const income = d.kind === 'income'
  const sign = income ? 1 : -1
  const household = income && d.household && !!d.memberId
  const shares = household ? (d.shares ?? []).filter((x) => x.amount > 0) : []
  // A part repaying a loan given (D100): of any inflow, a member's or not.
  const loanPart = income && d.loanPart && ulidSchema.safeParse(d.loanPart.loanId).success && Number.isInteger(d.loanPart.amount) && d.loanPart.amount > 0 ? d.loanPart : null
  if (shares.reduce((a, x) => a + x.amount, 0) > d.amount) return 'Części innych osób przekraczają kwotę wpłaty.'
  if (loanPart && shares.reduce((a, x) => a + x.amount, 0) + loanPart.amount > d.amount) return 'Spłata pożyczki i części innych osób przekraczają kwotę wpłaty.'
  // A shared purchase (D83): a share the schema reads (a window of another version sends what it sends).
  const parsedShare = !income && d.share ? shareSchema.safeParse(d.share) : null
  const share = parsedShare?.success ? parsedShare.data : null
  const splits = income
    ? [
        ...shares.map((x) => ({
          id: newId(),
          amount: x.amount,
          categoryId: null,
          refundable: false,
          memberId: x.memberId,
          advance: x.advance,
          ...(x.inflowKind ? { inflowKind: x.inflowKind } : {}),
          note: ''
        })),
        // No member's money: the loan's (T355).
        ...(loanPart ? [{ id: newId(), amount: loanPart.amount, categoryId: null, refundable: false, memberId: null, advance: false, loanId: loanPart.loanId, note: '' }] : [])
      ]
    : share
      ? shareSplits({ amount: sign * d.amount, categoryId: d.categoryId }, share)
      : d.splits.length > 1
        ? d.splits.map((x) => ({
            id: newId(),
            amount: sign * Math.abs(x.amount),
            categoryId: x.categoryId,
            refundable: x.refundable,
            memberId: x.refundable ? (x.memberId ?? null) : null,
            advance: false,
            ...(x.refundable && x.gift ? { gift: true } : {}),
            note: ''
          }))
        : []
  const refundable = d.kind === 'refundable' && !splits.length
  // AP-48: the amount in a currency – with both its parts only (a code refused is said by its field before).
  const foreign = d.foreign ? foreignOf(d.foreign.amount, d.foreign.currency) : null
  // F17: the tags of the field and the „#słowo” typed in the counterparty (taken out of the name) or the note.
  const counterparty = withoutHashTags(d.counterparty)
  const tags = withTags(Array.isArray(d.tags) ? d.tags.filter((x): x is string => typeof x === 'string') : [], [...hashTags(d.counterparty), ...hashTags(d.note)])
  const parsed = transactionSchema.safeParse({
    schemaVersion: SCHEMA_VERSION,
    id: ulidSchema.safeParse(d.id).success ? d.id : newId(),
    createdAt: now,
    updatedAt: now,
    date: d.date,
    time: d.time,
    accountId: d.accountId,
    kind: income ? 'income' : 'expense',
    amount: sign * d.amount,
    categoryId: income ? null : d.categoryId,
    refundable,
    // Who finances the purchase or whose money it is (D80); the ledger counts what it repays.
    memberId: refundable || household ? d.memberId : null,
    advance: household && d.advance,
    ...(refundable && d.gift ? { gift: true } : {}),
    ...(share ? { share } : {}),
    splits,
    counterparty,
    note: d.note,
    ...(tags.length ? { tags } : {}),
    impulse: income ? null : d.impulse,
    logNote: d.logNote,
    ...(foreign ? { foreign } : {})
  })
  return parsed.success ? parsed.data : 'Nie udało się odczytać wpisu.'
}

let started = false

/** The day of the next opening's fresh draft (`QuickData.draftDay`, `quickOpenOn`) and whether the evening asked for it; null – today and now. */
let nextDay: { day: string; evening: boolean } | null = null

/**
 * An entry saved here (P5), for „Cofnij” and „Popraw” until the app closes: as the store held it then (`left`) and, after
 * a correction, what it was before it.
 */
interface SavedEntry {
  left: Transaction
  before: Transaction | null
}
const savedEntries = new Map<string, SavedEntry>()
/** The entry saved last – the window's „Ostatnio: …”. */
let lastSaved: string | null = null
/** The entry being corrected in the quick window; `editNow` – the next opening starts with it (the phone's toast). */
let editing: string | null = null
let editNow = false

/**
 * Whose entry a toast says („Zapisano: Lidl 86,40 zł” – one toast for two purchases alike: the later one's). It goes once it
 * is no longer so: the entry corrected or taken back in the quick window.
 */
const said = new Map<string, string>()
function unsay(id: string): void {
  for (const [text, of] of said) {
    if (of !== id) continue
    said.delete(text)
    for (const t of useUi.getState().toasts) if (t.text === text) closeToast(t.id)
  }
}

/** Still as it was saved here: only then it is taken back or corrected (`store/undo.ts`). */
const asSaved = (id: string): boolean => asLeft('transactions', id, savedEntries.get(id)?.left)

const CHANGED = 'Ten wpis zmienił się od zapisu i zostaje, jak jest – znajdziesz go w Operacjach.'
const GONE = 'Tego wpisu już nie ma.'

/** „Lidl 86,40 zł”, „Lidl 86,40 zł (22.12.2026)”. */
function entryLabel(t: Transaction): string {
  const e: QuickLast = lastOf(t, useData.getState().fi?.settings.household.members ?? [], warsawNow().date)
  return `${e.name} ${plnText(e.amount)} zł${e.day ? ` (${plDate(e.day)})` : ''}`
}

/** Why nothing is taken now: no folder, another one opening (AF-75), a read-only one. */
function folderRefusal(): string | null {
  const s = useData.getState()
  if (!s.fi || s.phase !== 'ready') return 'Najpierw otwórz folder danych.'
  if (s.switching) return QUICK_SWITCHING
  return s.status?.readOnly ? (s.status.readOnlyReason ?? 'Folder jest tylko do odczytu.') : null
}

const CONFIRMED = 'Saldo konta z tego dnia jest już potwierdzone – popraw ten wpis w Operacjach.'

/**
 * Does the change move a balance confirmed since the entry was saved? That one has the entry in: the change goes through
 * the editor, which asks (F12). One confirmed before does not – a new entry of that day is not asked about either.
 */
const movesConfirmed = (was: Transaction, next: Transaction | null): boolean =>
  confirmedChanges(
    [[was, next]],
    listOf(useData.getState().records.balances).filter((b) => b.kind !== 'confirmation' || (b.confirmedAt ?? b.createdAt) > was.createdAt)
  ).length > 0

/** Why an entry cannot be corrected here: changed since it was saved, or a payout divided on it meanwhile. */
function correctionRefusal(id: string): string | null {
  const why = folderRefusal()
  if (why) return why
  if (!useData.getState().records.transactions[id]) return GONE
  if (!asSaved(id)) return CHANGED
  return dockedIn(useData.getState().records.dockings, id) ? 'Ten wpływ jest już podzielony – popraw go w Operacjach.' : null
}

/**
 * Open the quick entry with a fresh draft for `day`, without an hour – `evening`: from the evening's reminder or its bar's
 * „Dopisz” (T2; after midnight the day that ended – D142); null – today and now, as `api.quickOpen`. The next request of
 * the quick window takes it.
 */
export function quickOpenOn(day: string | null, evening = false): void {
  nextDay = day ? { day, evening } : null
  void api.quickOpen()
}

/** An opening asked for before the folder is read waits for it at most this long – later it would come out of nowhere. */
const OUTSIDE_WAIT_MS = 60_000
/** Gives up the opening that waits. */
let forget: (() => void) | null = null

/**
 * The quick entry opened from outside the app (T2): the evening reminder's tap, the phone's address – also at a cold start,
 * when the folder is still being read: it waits, the last one asked for. A folder that does not open – nothing: the screen
 * says why. It only opens the window; a draft kept there stays.
 */
export function quickOpenOutside(open: () => void): void {
  forget?.()
  const { phase } = useData.getState()
  if (phase === 'ready') return open()
  if (phase !== 'boot') return
  const asked = Date.now()
  const stop = useData.subscribe((s) => {
    if (s.phase === 'boot') return
    forget?.()
    if (s.phase === 'ready' && Date.now() - asked <= OUTSIDE_WAIT_MS) open()
  })
  forget = () => {
    stop()
    forget = null
  }
}

/**
 * „Nowa operacja” (D6 – the page bar, Ctrl+N, the palette): the quick entry over the screen shown; in Operacje itself – a
 * new entry in the editor.
 */
export function newEntry(): void {
  if (useUi.getState().route.page === 'operations') newOperation()
  else if (canWrite()) void api.quickOpen()
}

/** What the quick window asked for: the data, with the day of an opening for another day (`quickOpenOn`) – once. */
function requested(): QuickData | null {
  const data = quickData()
  const day = nextDay
  const now = editNow
  nextDay = null
  editNow = false
  return data && { ...data, ...(day ? { draftDay: day.day, ...(day.evening ? { fromEvening: true } : {}) } : {}), ...(now && data.editing ? { editNow: true } : {}) }
}

/** „Popraw” of a saved entry from outside the quick window (the phone's toast): it opens with the entry. */
function correct(id: string): void {
  const why = correctionRefusal(id)
  if (why) return toast(why, 'info', 7000)
  editing = id
  editNow = true
  void api.quickOpen()
}

/** The entries whose „Cofnij” has not answered yet. */
const undoing = new Set<string>()

/**
 * „Cofnij” once per answer: asked for again before it (a double click) it would take back what stands under it – after the
 * correction the entry itself, unseen. null – nothing done, the first one answers.
 */
async function undoOnce(id: string): Promise<QuickResult | null> {
  if (undoing.has(id)) return null
  undoing.add(id)
  try {
    return await undoEntry(id)
  } finally {
    undoing.delete(id)
  }
}

/**
 * „Cofnij” of an entry saved here (P5): its correction taken back – the entry as it was before it –, else the entry goes
 * (its own „Cofnij” brings it back). Only while it is still as it was saved: a change made since stays.
 */
async function undoEntry(id: string): Promise<QuickResult> {
  const why = folderRefusal()
  if (why) return { ok: false, message: why }
  const e = savedEntries.get(id)
  const t = useData.getState().records.transactions[id]?.record
  if (!e || !t || !asSaved(id)) return { ok: false, message: t ? CHANGED : GONE }
  const label = entryLabel(t)
  if (e.before) {
    const before = e.before
    if (movesConfirmed(t, before)) return { ok: false, message: CONFIRMED }
    if (!updateRecord('transactions', id, () => before)) return { ok: false, message: CHANGED }
    savedEntries.set(id, { left: leftNow('transactions', id)!, before: null })
    unsay(id)
    await writeNow('transactions', id)
    return { ok: true, message: `Cofnięto poprawkę: ${entryLabel(before)}.` }
  }
  if (movesConfirmed(t, null)) return { ok: false, message: CONFIRMED }
  if (editing === id) editing = null
  unsay(id)
  await deleteOperation(t, label)
  // Refused by the disk: the entry is back, and so is what is known of it.
  if (useData.getState().records.transactions[id]) return { ok: false, message: 'Nie udało się cofnąć wpisu – został zapisany.' }
  savedEntries.delete(id)
  if (lastSaved === id) lastSaved = null
  return { ok: true, message: `Cofnięto: ${label}.` }
}

/** The toast's „Cofnij”: a deletion says itself (with its own „Cofnij”), the rest is said here. */
async function undoSaid(id: string): Promise<void> {
  const correction = !!savedEntries.get(id)?.before
  const r = await undoOnce(id)
  if (r && (!r.ok || correction)) toast(r.message, r.ok ? 'success' : 'info', 7000)
}

/** Something else than a save asked for in the quick window (`QuickAction`). */
async function quickAct(action: QuickAction): Promise<void> {
  const answer = (r: QuickResult) => void api.quickResult({ ...r, act: action.do, data: quickData() })
  if (action.do === 'undo') {
    const r = await undoOnce(action.id)
    return r ? answer(r) : undefined
  }
  if (action.do === 'keep') {
    editing = null
    return answer({ ok: true, message: '' })
  }
  if (action.do === 'snooze') return answer({ ok: true, message: snoozeFromEntry(action.day) })
  if (action.do === 'edit') {
    const why = correctionRefusal(action.id)
    if (!why) editing = action.id
    return answer(why ? { ok: false, message: why } : { ok: true, message: '' })
  }
  const why = toFullForm(action.draft as QuickDraft, action.fill as ShopFill)
  answer(why ? { ok: false, message: why } : { ok: true, message: '' })
}

/**
 * „Pełny formularz” (D6): the draft goes on in the editor of Operacje, with who filled its category and account. With
 * something typed it is an operation at once, as anything typed in the editor – leaving the screen never drops it. Returns
 * why not.
 */
function toFullForm(draft: QuickDraft, fill: ShopFill): string | null {
  const why = folderRefusal()
  if (why) return why
  const t = quickTransaction(draft, undefined, true)
  if (typeof t === 'string') return t
  const gone = listsChanged(draft, t)
  if (gone) return gone
  const typed = t.amount !== 0 || !!t.counterparty || !!t.note || !!t.logNote || !!t.tags?.length || t.splits.length > 0 || !!t.foreign
  const id = newOperation(t, fill)
  if (typed) updateRecord('transactions', id, (r) => ({ ...r, ...sureCoversOf(r) }))
  return null
}

/** Listen to the quick window (once, in the main window). */
export function initQuickHost(): void {
  if (started) return
  started = true
  api.onQuickRequest(() => void api.quickData(requested()))
  // The quick window open while the folder changes (B125: another folder, archived categories or accounts, read only,
  // the day's spending): its data follows, its draft stays – at most twice a second, never while it is hidden.
  let visible = false
  let timer: ReturnType<typeof setTimeout> | null = null
  const push = () => {
    if (!visible || timer) return
    timer = setTimeout(() => {
      timer = null
      if (visible) void api.quickUpdate(quickData())
    }, 500)
  }
  api.onQuickVisible((on) => {
    visible = on
  })
  useData.subscribe((s, p) => {
    // `switching` too (AF-75): another folder opening keeps the status of the old one until it is open.
    if (s.fi !== p.fi || s.status !== p.status || s.phase !== p.phase || s.switching !== p.switching || s.records.transactions !== p.records.transactions) push()
  })
  useMachine.subscribe((s, p) => {
    if (s.prefs !== p.prefs) push()
  })
  api.onQuickAdd((raw) => void quickAdd(raw as QuickDraft))
  api.onQuickAct((action) => void quickAct(action))
}

/** Said by the quick entry while another folder opens (AF-75). */
const QUICK_SWITCHING = 'Trwa otwieranie innego folderu – spróbuj za chwilę.'

/**
 * „Zapisano: Lidl 86,40 zł.” only once the operation is on the disk (AP-1, AF-2): a write that did not go (the data folder
 * gone) says so – the operation waits in the main window and is written by itself once the folder is back.
 */
function savedAnswer(id: string, saved: boolean, word = 'Zapisano'): QuickResult {
  const t = useData.getState().records.transactions[id]?.record
  if (saved) return { ok: true, message: t ? `${word}: ${entryLabel(t)}.` : `${word}.` }
  const why = unsavedOf('transactions', id)
  return {
    ok: true,
    pending: true,
    message: `Wpis przyjęty, ale jeszcze niezapisany${why && why !== 'zapis jeszcze trwa' ? ` (${why.replace(/[.\s]+$/, '')})` : ''} – zapisze się sam, gdy będzie można.`
  }
}

/** The lists of the window may be older than the folder's (B125, AF-75): what the draft names that is gone; null – all there. */
function listsChanged(draft: QuickDraft, t: Transaction): string | null {
  const s = useData.getState()
  // Typed with the lists of another folder (opened meanwhile – AF-75): never saved into this one unseen.
  if (draft.folder && s.status && draft.folder !== s.status.dataDir)
    return 'W międzyczasie otwarto inny folder danych – sprawdź wpis (listy i budżet są już z tego folderu) i zapisz ponownie.'
  // An account, a category or a household member the folder no longer has is refused – an archived one is still its.
  const settings = s.fi!.settings
  if (!settings.accounts.some((a) => a.id === t.accountId)) return 'Lista kont się zmieniła – wybierz konto ponownie.'
  const known = new Set(settings.categories.map((c) => c.id))
  if ([t.categoryId, ...t.splits.map((x) => x.categoryId)].some((id) => id && !known.has(id))) return 'Lista kategorii się zmieniła – wybierz kategorię ponownie.'
  const members = new Set(settings.household.members.map((m) => m.id))
  if ([t.memberId, ...t.splits.map((x) => x.memberId), ...(t.share?.lines.map((l) => l.memberId) ?? [])].some((id) => id && !members.has(id)))
    return 'Lista domowników się zmieniła – wybierz domownika ponownie.'
  // A part's loan (D100): a loan given of the Radar, still open – closed or gone meanwhile, the part would be income.
  const usable = (id: string) => {
    const l = s.records.loans[id]?.record
    return !!l && l.direction === 'given' && l.closedAt == null
  }
  return t.splits.some((x) => x.loanId && !usable(x.loanId)) ? 'Lista pożyczek się zmieniła – wybierz pożyczkę ponownie.' : null
}

/**
 * The entry `id` corrected (P5): the same record with what the draft holds – its purchases paid back matched again, its
 * lines' ids kept. Returns why not; null – changed (or nothing to change).
 */
function correctEntry(id: string, t: Transaction): string | null {
  const why = correctionRefusal(id)
  if (why) return why
  const s = useData.getState()
  const was = s.records.transactions[id]!.record
  const bare: Transaction = { ...t, id, createdAt: was.createdAt, splits: t.splits.map((x, i) => ({ ...x, id: was.splits[i]?.id ?? x.id })) }
  const next: Transaction = { ...bare, ...sureCoversOf(bare) }
  // Sent twice (B51) or nothing changed: what „Cofnij” takes back stays as it was.
  if (sameContentAs(next, was)) return null
  if (movesConfirmed(was, next)) return CONFIRMED
  if (!updateRecord('transactions', id, () => next)) return CHANGED
  savedEntries.set(id, { left: leftNow('transactions', id)!, before: was })
  return null
}

/** How long „Zapisano: …” with its „Cofnij” stays (P5): 12 s on the phone after its sheet closes. */
const SAVED_TOAST_MS = 13_000

/** An operation from the quick window (`QuickDraft`): checked against the folder now, saved, answered once on the disk. */
export async function quickAdd(draft: QuickDraft): Promise<void> {
  const answer = (r: QuickResult) => void api.quickResult(r)
  const why = folderRefusal()
  if (why) return answer({ ok: false, message: why })
  const s = useData.getState()
  const editOf = typeof draft.editOf === 'string' ? draft.editOf : null
  // Sent again (a second Enter before the answer came, B51): it is there already – said as it is on the disk.
  if (!editOf && draft.id && s.records.transactions[draft.id] && (!draft.folder || !s.status || draft.folder === s.status.dataDir))
    return answer(savedAnswer(draft.id, await writeNow('transactions', draft.id)))
  const t = quickTransaction(draft)
  if (typeof t === 'string') return answer({ ok: false, message: t })
  const gone = listsChanged(draft, t)
  if (gone) return answer({ ok: false, message: gone })
  const id = editOf ?? t.id
  if (editOf) {
    const refused = correctEntry(editOf, t)
    if (refused) return answer({ ok: false, message: refused })
  } else {
    // A member's money paying back one purchase of theirs surely (D91): named now, else it waits to be assigned.
    if (!addRecord('transactions', { ...t, ...sureCoversOf(t) })) return answer({ ok: false, message: 'Folder jest tylko do odczytu.' })
    savedEntries.set(id, { left: leftNow('transactions', id)!, before: null })
  }
  lastSaved = id
  editing = null
  // A household member's money with the rest chosen here – by the user (N39): asked once, remembered for them (D80 b).
  if (t.kind === 'income' && t.memberId && draft.advanceChosen) rememberInflows([t])
  if (t.kind === 'income' && draft.shares) {
    const chosenShares = draft.shares.filter((s) => s.advanceChosen && s.inflowKind).map((s) => ({ kind: 'income' as const, memberId: s.memberId, advance: s.advance }))
    if (chosenShares.length) rememberInflows(chosenShares)
  }
  try {
    localStorage.setItem(ACCOUNT_KEY, t.accountId)
  } catch {
    /* ignore */
  }
  playSound('entry')
  const saved = await writeNow('transactions', id)
  // „Popraw” with nothing changed: saved as it was – its „Cofnij” is the entry's.
  const word = savedEntries.get(id)?.before ? 'Poprawiono' : 'Zapisano'
  unsay(id)
  const text = saved ? `${word}: ${entryLabel(t)}` : `Czeka na zapis: ${entryLabel(t)}`
  said.set(text, id)
  toast(
    text,
    saved ? 'success' : 'info',
    SAVED_TOAST_MS,
    { label: 'Cofnij', run: () => void undoSaid(id) },
    // On a computer „Popraw” is in the quick window itself („Ostatnio: …”), next to the entry.
    useData.getState().appInfo?.platform === 'ios' ? { label: 'Popraw', run: () => correct(id) } : undefined
  )
  // The data as it is after it (F7): a series goes on with today's energy as it is now.
  answer({ ...savedAnswer(id, saved, word), data: quickData() })
}
