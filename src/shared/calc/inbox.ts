/**
 * „Meldunki do rozpatrzenia” (F6, D86): one inbox of what waits for the captain's decision – the deliveries from XTB to
 * dock, the top-ups of XTB against the firewall to confirm, the data folder's conflicts and files with errors, the expenses without a category, the possible duplicates, the
 * bank's operations come back after their deletion (AF-1), the refunds still owed, the balances unconfirmed for over 30 days, the loot undecided,
 * the fees overdue (UX-31). Pure; no notifications of its own –
 * the side menu counts the reports, the inbox lists them.
 */
import { formatPln, plDate, plural } from '../format'
import { derivedId } from '../ids'
import { isUncategorized, uncategorizedAmount } from '../operationsView'
import { SCHEMA_VERSION } from '../schema/common'
import { dockingSchema, type Container, type Docking, type Transaction } from '../schema/records'
import { daysBetween, warsawNow } from './dates'
import { againstFirewall, deliveryItem, dm, lateFeeText, lateFees, type AccountConfirmation } from './briefing'
import type { CargoStatus } from './cargoStatus'
import type { Delivery } from './dock'
import type { Alarm } from './fleet'
import { isOpeningItem, openText, type MemberBalance } from './household'
import type { TransferIssue } from './transfers'
import { deadText, priceText, type DeadContainer, type PriceChange } from './cargoWatch'
import { anomalyText, type Anomaly } from './anomalies'
import { lateReturnText, type AwaitedReturn } from './returns'

export type InboxKind = 'dock' | 'firewall' | 'loot' | 'fees' | 'folder' | 'uncategorized' | 'duplicates' | 'returned' | 'transfers' | 'corrections' | 'anomalies' | 'repayments' | 'advances' | 'refunds' | 'returns' | 'cargo' | 'balances'

/** The inbox's sections in their order: a deadline first, the data's health, then what can wait a day. */
export const INBOX_KINDS: readonly InboxKind[] = ['dock', 'firewall', 'loot', 'fees', 'folder', 'uncategorized', 'duplicates', 'returned', 'transfers', 'corrections', 'anomalies', 'repayments', 'advances', 'refunds', 'returns', 'cargo', 'balances']

export const INBOX_TITLE: Record<InboxKind, string> = {
  dock: 'Podział wpływu',
  firewall: 'Firewall',
  loot: 'Nadwyżka miesiąca',
  fees: 'Zaległe opłaty',
  folder: 'Folder danych',
  uncategorized: 'Bez kategorii',
  duplicates: 'Możliwe duplikaty',
  returned: 'Wróciły po usunięciu',
  transfers: 'Przelewy między kontami',
  corrections: 'Podwójne korekty',
  anomalies: 'Nietypowe operacje',
  repayments: 'Zwroty do przypisania',
  advances: 'Zaliczki przy długu',
  refunds: 'Do zwrotu',
  returns: 'Zwroty w drodze',
  cargo: 'Stałe koszty',
  balances: 'Salda kont'
}

/** A report: one line of the inbox, one in the menu's counter. */
export interface InboxItem {
  kind: InboxKind
  /** Unique in the inbox. */
  key: string
  text: string
  /** Its button. */
  action: string
  /**
   * The delivery's key ('dock'), the member's id ('refunds', 'advances'), the account's id ('balances'), the operation's
   * ('corrections', the member's money waiting to be assigned – 'repayments', one come back after its deletion –
   * 'returned'), the container's ('fees', 'cargo'); a transfer's report – its key (`transferKey`, none for all the pairs
   * together).
   */
  ref?: string
  /**
   * A container's fees overdue ('fees'): its latest due of an earlier month – „Zapłacone poza budżetem” settles it and the
   * ones before it (Ładownia's `settleDue`); none – this month's due only, paid in the budget (T375: never settled so).
   */
  due?: string
}

/** A balance not confirmed for longer is a report (D86). */
export const INBOX_BALANCE_DAYS = 30

/** A top-up of XTB against the firewall waits this long for its confirmation (DO sp. 12, T438) – an older one is history. */
export const TOPUP_CONFIRM_DAYS = 30

/** A top-up of XTB against the firewall to confirm (DO sp. 12, T438): the engine's alarm of its operation. */
export interface TopUpToConfirm {
  txId: string
  date: string
  amount: number
}

/**
 * The top-ups of XTB against the firewall found only in the bank (DO sp. 12, T438 – spec: „czerwony alarm, potwierdzenie
 * i poważne naruszenie”): the engine's alarm, no ICTTJ entry of it (one with its entry is confirmed in the docking window),
 * not confirmed yet (`confirmed` – the operations with a docking record), of the last `TOPUP_CONFIRM_DAYS` days.
 */
export function topUpsToConfirm(
  alarms: readonly Pick<Alarm, 'kind' | 'txId' | 'date' | 'amount'>[],
  deliveries: readonly Pick<Delivery, 'entry' | 'transaction' | 'state'>[],
  confirmed: (txId: string) => boolean,
  today: string
): TopUpToConfirm[] {
  const withEntry = new Set(deliveries.filter((d) => d.entry && d.transaction && (d.state === 'pending' || d.state === 'waiting' || d.state === 'docked')).map((d) => d.transaction!.id))
  return alarms
    .filter((a) => a.kind === 'firewall' && a.txId && !withEntry.has(a.txId) && !confirmed(a.txId) && daysBetween(a.date, today) <= TOPUP_CONFIRM_DAYS)
    .map((a) => ({ txId: a.txId!, date: a.date, amount: a.amount }))
}

/**
 * „Potwierdź” of such a top-up (DO sp. 12, T438): the docking record of its operation – no ICTTJ entry, pool or split;
 * one id per operation (two computers write one file). Counted from the operation's arrival (`countedFrom`, as a pair's
 * docking – T363; przegląd N5 5): the engine's moment of the operation (`cameIn`) stays its own, so a goal's transfer or
 * a hull top-up of its day made between the operation and the click keeps its place after it (T340, T373) – the
 * confirmation changes no money, no alarm and no day of the game.
 */
export function topUpConfirmation(t: Pick<Transaction, 'id' | 'date' | 'createdAt'>, now: string): Docking {
  return dockingSchema.parse({ schemaVersion: SCHEMA_VERSION, id: derivedId(t.id, `topup:${t.id}`), createdAt: now, updatedAt: now, date: t.date, transactionId: t.id, ictjEntryId: null, pool: null, split: null, countedFrom: t.createdAt })
}

/** The advances of a member a report lists by name (AP-4); the rest – their number. */
const ADVANCES_SHOWN = 4

/** The expenses without a category (the operations' mark „bez kategorii”) from `from` on, drafts aside. */
export interface Uncategorized {
  count: number
  /** Their cost (a return of goods takes off). */
  amount: number
  from: string | null
}

export function uncategorizedOf(transactions: readonly Transaction[], from: string | null, drafts: Readonly<Record<string, unknown>> = {}): Uncategorized {
  let count = 0
  let amount = 0
  for (const t of transactions) {
    if (!isUncategorized(t) || (from && t.date < from) || drafts[t.id]) continue
    count++
    // A receipt's lines without a category only (N50): its other lines have theirs.
    amount -= uncategorizedAmount(t)
  }
  return { count, amount, from }
}

/**
 * A bank's operation that came back after the user deleted it (AF-1, `shared/import/deleted.ts` `returnedOf`): imported
 * again from the other format of the file before 1.15.5 – it counts in the balance again.
 */
export interface ReturnedOperation {
  id: string
  accountId: string
  date: string
  amount: number
  name: string
  /** When the user deleted it (ISO). */
  deletedAt: string
  /** The format of the file it came back with (`Returned.format`). */
  cameWith: 'lista' | 'historia' | 'csv' | 'zrzut'
}

/** What an operation came back with (AF-1, T787): the file's format in the report's words. */
const CAME_WITH_TEXT: Readonly<Record<ReturnedOperation['cameWith'], string>> = { lista: 'listy operacji', historia: 'historii rachunku', csv: 'pliku CSV', zrzut: 'zrzutu ekranu' }

export interface InboxInput {
  today: string
  /** The budget started: before it only the data folder reports. */
  started: boolean
  deliveries: readonly Delivery[]
  /** The engine's alarms (`FleetState.alarms`): a return to dock said against the firewall only then (DO sp. 6). */
  alarms?: readonly Pick<Alarm, 'kind' | 'txId' | 'date' | 'amount'>[]
  /** The top-ups of XTB against the firewall to confirm (DO sp. 12 – `topUpsToConfirm`). */
  topUps?: readonly TopUpToConfirm[]
  conflicts: number
  problems: number
  uncategorized: Uncategorized
  duplicates: number
  members: readonly MemberBalance[]
  memberName: (id: string) => string
  /** Each account's last confirmed balance, and its opening balance's day (an account without either keeps no balance). */
  confirmations: ReadonlyArray<AccountConfirmation & { opened: string | null }>
  loot: { month: string | null; amount: number }
  /** A balance confirmed twice on two computers (B129 – `doubleCorrections`): the later correction of each pair. */
  corrections?: ReadonlyArray<{ later: Pick<Transaction, 'id' | 'date' | 'amount' | 'accountId'>; earlier: Pick<Transaction, 'date' | 'updatedBy'> }>
  accountName?: (id: string) => string
  money?: (grosze: number) => string
  /** Transfers of before 1.7.0 (F10, `calc/transfers.ts`) with the key each is said „zostaw tak” under. */
  transfers?: ReadonlyArray<{ issue: TransferIssue; key: string }>
  /** The radar of anomalies (F31): unusual expenses, a possible double charge – until said „w porządku”. */
  anomalies?: readonly Anomaly[]
  /** The purchases awaiting a return (F34): a late one is a report. */
  returns?: readonly AwaitedReturn[]
  /** The bank's operations come back after their deletion (AF-1): each one a report – „Usuń” or „zostaw”. */
  returned?: readonly ReturnedOperation[]
  /**
   * A member's explicit advances for the future that repaid nothing of their debt (AP-4 – the option „reszta jako
   * zaliczka” of 1.15.3–1.15.5 saved them so; D99 S4 lets one skip it): one report a member while they owe – „Spłać”
   * or „zostaw”. Those said „zostaw” left out by the caller.
   */
  advances?: ReadonlyArray<{ memberId: string; owed: number; repays?: number; items: ReadonlyArray<{ txId: string; date: string; amount: number }> }>
  /**
   * Folders of FI's records without fi.json among this computer's data folders of before (AP-1): a „folder-widmo” a write
   * of 1.15.4 or older made while the data folder was away – its records are in no budget.
   */
  ghosts?: ReadonlyArray<{ dir: string; files: number }>
  /**
   * The fees' dues (`cargoStatuses` – this month's and the earlier ones still unpaid): a container's overdue ones are one
   * report (UX-31, D106 pkt 5 – as the briefing says them, `lateFees`).
   */
  fees?: readonly CargoStatus[]
  /** The cargo hold's watch (F9): containers at a new price, containers gone quiet. */
  cargo?: { prices: readonly PriceChange[]; dead: readonly DeadContainer[]; containers: ReadonlyArray<Pick<Container, 'id' | 'cycleMonths' | 'schedule'>> }
}

/**
 * The budget's reports wait for its start by the wizard (AP-25, ME sp. 3): a folder with an opening balance and the old
 * history runs the engine already, but its tasks (uncategorized, balances, duplicates…) come once the budget starts –
 * before it, only the data folder reports. `budgetStart` – `settings.budget.start`.
 */
export const inboxStarted = (engineStarted: boolean, budgetStart: string | null | undefined): boolean => engineStarted && !!budgetStart

const dmy = plDate
const zlotych = (g: number) => `${formatPln(g)} zł`

export function inboxItems(o: InboxInput): InboxItem[] {
  const zl = o.money ?? zlotych
  const out: InboxItem[] = []
  if (o.started)
    for (const d of o.deliveries) {
      if (d.state !== 'pending') continue
      const line = deliveryItem(d, o.today, zl, againstFirewall(o.alarms ?? [], d))
      if (line) out.push({ kind: 'dock', key: `dock:${d.key}`, ref: d.key, text: line.text, action: 'Podziel' })
    }
  // A top-up of XTB against the firewall found only in the bank (DO sp. 12): confirmed here – the violation stays.
  if (o.started)
    for (const t of o.topUps ?? [])
      out.push({
        kind: 'firewall',
        key: `firewall:${t.txId}`,
        ref: t.txId,
        text: `Dopłata do XTB ${zl(t.amount)} z ${dm(t.date)} wbrew regule firewall (bufor albo fundusz awaryjny niepełne) – potwierdź, że to Twoja decyzja.`,
        action: 'Potwierdź'
      })
  if (o.started && o.loot.month && o.loot.amount > 0)
    out.push({ kind: 'loot', key: `loot:${o.loot.month}`, text: `Nadwyżka z poprzedniego miesiąca: ${zl(o.loot.amount)} – podział do 7. dnia, potem trafi do bufora płynności.`, action: 'Plan miesiąca' })
  // The fees overdue (UX-31, D106 pkt 5): one report a container – its dues of the fees' state, never a rule of their own.
  if (o.started)
    for (const f of lateFees(o.fees ?? [])) {
      const settle = f.dues.filter((s) => s.carried).at(-1)?.due
      out.push({ kind: 'fees', key: `fees:${f.containerId}`, ref: f.containerId, text: lateFeeText(f, zl, o.today), action: 'Pokaż w Stałych kosztach', ...(settle ? { due: settle } : {}) })
    }
  if (o.conflicts || o.problems) {
    const parts = [
      o.conflicts ? `${o.conflicts} ${plural(o.conflicts, 'konflikt kopii', 'konflikty kopii', 'konfliktów kopii')}` : '',
      o.problems ? `${o.problems} ${plural(o.problems, 'plik z błędem', 'pliki z błędem', 'plików z błędem')}` : ''
    ].filter(Boolean)
    out.push({ kind: 'folder', key: 'folder', text: `${parts.join(', ')} – do rozstrzygnięcia w Synchronizacji.`, action: 'Synchronizacja' })
  }
  for (const g of o.ghosts ?? [])
    out.push({
      kind: 'folder',
      key: `ghost:${g.dir}`,
      ref: g.dir,
      text: `Folder-widmo ${g.dir}: ${g.files} ${plural(g.files, 'plik wpisu', 'pliki wpisów', 'plików wpisów')} bez fi.json – zapisane przez starszą wersję aplikacji, gdy folder danych był niedostępny, nie ma ich w budżecie. Przenieś je do folderu danych (te same podfoldery) – aplikacja wczyta je sama; potem usuń ten folder.`,
      action: 'Pokaż folder'
    })
  if (!o.started) return out
  const u = o.uncategorized
  if (u.count)
    out.push({
      kind: 'uncategorized',
      key: 'uncategorized',
      text: `${u.count} ${plural(u.count, 'wydatek', 'wydatki', 'wydatków')} bez kategorii${u.from ? ` od ${dmy(u.from)}` : ''} – razem ${zl(u.amount)}.`,
      action: 'Pokaż w Operacjach'
    })
  if (o.duplicates)
    out.push({ kind: 'duplicates', key: 'duplicates', text: `${o.duplicates} ${plural(o.duplicates, 'możliwy duplikat', 'możliwe duplikaty', 'możliwych duplikatów')} – ta sama operacja dwa razy.`, action: 'Scal na ekranie Import' })
  // An operation the user deleted back with the other format of the file (AF-1): it counts in the balance again.
  for (const r of o.returned ?? [])
    out.push({
      kind: 'returned',
      key: `returned:${r.id}`,
      ref: r.id,
      text: `${o.accountName?.(r.accountId) ?? 'Konto'}: „${r.name || 'bez nazwy'}” z ${dmy(r.date)}, ${zl(Math.abs(r.amount))} – usunięta przez Ciebie ${dmy(warsawNow(r.deletedAt).date)}, wróciła z importem ${CAME_WITH_TEXT[r.cameWith] ?? CAME_WITH_TEXT.lista} i znowu liczy się w saldzie.`,
      action: 'Usuń'
    })
  // Transfers of before 1.7.0 (F10): the pairs together – joining them changes no balance –, each of the others apart.
  const transfers = o.transfers ?? []
  const pairs = transfers.filter((x) => x.issue.kind === 'pair').length
  const name = (id: string | null) => (id ? (o.accountName?.(id) ?? 'konto') : 'konto spoza budżetu')
  if (pairs)
    out.push({
      kind: 'transfers',
      key: 'transfers:pairs',
      text: `${pairs} ${plural(pairs, 'przelew', 'przelewy', 'przelewów')} między kontami ${pairs === 1 ? 'zapisany' : 'zapisane'} dawniej jako dwie osobne operacje – połączenie w jedną operację nie zmienia żadnego salda.`,
      // The list of the pairs first (the S review): a pair by the amount and the day only is checked.
      action: 'Połącz…'
    })
  for (const { issue, key } of transfers) {
    if (issue.kind === 'double') {
      const t = issue.keep
      out.push({
        kind: 'transfers',
        key: `transfers:${key}`,
        ref: key,
        text: `${name(t.accountId)} → ${name(t.counterAccountId)} ${dm(t.date)}, ${zl(Math.abs(t.amount))}: strona konta ${name(t.counterAccountId)} zapisana też osobno (${dm(issue.drop.date)}) – liczy się dwa razy.`,
        action: 'Połącz'
      })
    } else if (issue.kind === 'lone') {
      const t = issue.tx
      const [from, to] = t.amount < 0 ? [t.accountId, t.counterAccountId] : [t.counterAccountId, t.accountId]
      out.push({
        kind: 'transfers',
        key: `transfers:${key}`,
        ref: key,
        text: `${name(from)} → ${name(to)} ${dm(t.date)}, ${zl(Math.abs(t.amount))}: zapisany tylko na koncie ${name(t.accountId)} – saldo konta ${name(t.counterAccountId)} go nie ma.`,
        action: 'Dopisz drugą stronę'
      })
    }
  }
  for (const c of o.corrections ?? [])
    out.push({
      kind: 'corrections',
      key: `corrections:${c.later.id}`,
      ref: c.later.id,
      text: `${o.accountName?.(c.later.accountId) ?? 'Konto'}: korekta salda ${zl(c.later.amount)} z ${dm(c.later.date)} wygląda na powtórzoną – taka sama z ${dm(c.earlier.date)}${c.earlier.updatedBy ? ` (${c.earlier.updatedBy})` : ''}; saldo potwierdzone dwa razy, zanim OneDrive przyniósł pierwszą.`,
      action: 'Pokaż korektę'
    })
  // The radar of anomalies (F31): each until „w porządku” – its operation to look at (a category: its month in Operacje).
  for (const a of o.anomalies ?? []) out.push({ kind: 'anomalies', key: `anomalies:${a.key}`, ref: a.key, text: anomalyText(a, zl), action: a.txIds.length ? 'Pokaż operację' : 'Pokaż w Operacjach' })
  // A member's money repaid but not assigned to a purchase (D91): which purchases it pays back – its operation's editor.
  // The balance at the settlements' start is no purchase (SW sp. 9): said apart; a member whose debt the money paid off
  // is said settled – as the bridge and the radar have it.
  for (const m of o.members)
    for (const u of m.unassigned) {
      const open = openText(m.open)
      out.push({
        kind: 'repayments',
        key: `repayments:${u.txId}:${m.memberId}`,
        ref: u.txId,
        text:
          m.owed > 0
            ? `${o.memberName(m.memberId)}: zwrot ${zl(u.amount)} z ${dm(u.date)} – wskaż, co spłaca${open ? ` (do oddania: ${open})` : ''}.`
            : `${o.memberName(m.memberId)}: zwrot ${zl(u.amount)} z ${dm(u.date)} wyrównał dług – wskaż, co spłaca${open ? `: ${open}` : ''}.`,
        action: 'Przypisz'
      })
    }
  // A member's advances for the future that left their debt unpaid (AP-4): repay it now, or keep them as they are.
  for (const a of o.advances ?? []) {
    if (a.owed <= 0 || !a.items.length) continue
    const n = a.items.length
    const list = a.items.slice(0, ADVANCES_SHOWN).map((x) => `${dm(x.date)} ${zl(x.amount)}`).join(', ') + (n > ADVANCES_SHOWN ? ` i ${n - ADVANCES_SHOWN} więcej` : '')
    // „Spłać” repays what is still owed because of them (review 2 of N2) – said when less than they and the debt could.
    const partly = a.repays != null && a.repays < Math.min(a.owed, a.items.reduce((s, x) => s + x.amount, 0))
    out.push({
      kind: 'advances',
      key: `advances:${a.memberId}`,
      ref: a.memberId,
      text: `${o.memberName(a.memberId)}: ${n === 1 ? 'wpłata' : `${n} ${plural(n, 'wpłata', 'wpłaty', 'wpłat')}`} jako zaliczka na przyszłość nie ${n === 1 ? 'spłaciła' : plural(n, 'spłaciła', 'spłaciły', 'spłaciło')} długu (${list}) – ma oddać ${zl(a.owed)}${partly ? `; ${n === 1 ? 'ta wpłata spłaci' : 'te wpłaty spłacą'} z tego ${zl(a.repays!)}` : ''}. Spłacić?`,
      action: 'Spłać'
    })
  }
  for (const m of o.members) {
    if (m.owed <= 0) continue
    const days = m.since ? Math.max(0, daysBetween(m.since, o.today)) : null
    // The oldest still owed: a purchase, or the balance at the settlements' start (D81).
    const oldest = m.open[0] && isOpeningItem(m.open[0].txId) ? 'saldo na start rozliczeń' : 'najstarszy zakup'
    const since = m.since && days != null ? ` – ${oldest} z ${dm(m.since)} (${days} ${plural(days, 'dzień', 'dni', 'dni')})` : ''
    out.push({ kind: 'refunds', key: `refunds:${m.memberId}`, ref: m.memberId, text: `${o.memberName(m.memberId)}: do oddania ${zl(m.owed)}${since}.`, action: 'Pokaż zakupy' })
  }
  // A return not come by its day (F34): its purchase – the money came another way, or it will not.
  for (const r of o.returns ?? []) if (r.state === 'late') out.push({ kind: 'returns', key: `returns:${r.tx.id}`, ref: r.tx.id, text: lateReturnText(r, zl), action: 'Pokaż zakup' })
  // The cargo hold's watch (F9): a new price to take or refuse, a container to drop or keep.
  for (const p of o.cargo?.prices ?? []) {
    const c = o.cargo!.containers.find((x) => x.id === p.containerId)
    if (c) out.push({ kind: 'cargo', key: p.key, ref: p.containerId, text: `Stała opłata ${p.to > p.from ? 'wyższa' : 'niższa'} niż zapisana – ${priceText(p, c, zl)}.`, action: 'Zaktualizuj w Stałych kosztach' })
  }
  for (const d of o.cargo?.dead ?? []) out.push({ kind: 'cargo', key: d.key, ref: d.containerId, text: deadText(d), action: 'Pokaż w Stałych kosztach' })
  for (const a of o.confirmations) {
    const since = a.last ?? a.opened
    if (!since) continue
    const days = daysBetween(since, o.today)
    if (days <= INBOX_BALANCE_DAYS) continue
    out.push({
      kind: 'balances',
      key: `balances:${a.accountId}`,
      ref: a.accountId,
      text: a.last ? `${a.name}: saldo potwierdzone ${days} dni temu – sprawdź z bankiem.` : `${a.name}: saldo bez potwierdzenia od salda otwarcia z ${dmy(since)} (${days} dni) – sprawdź z bankiem.`,
      action: 'Potwierdź saldo'
    })
  }
  return out
}
