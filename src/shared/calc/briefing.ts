/**
 * The morning briefing (spec, „Rytuały” – odprawa; „Mostek”): the Daily Bias, today's energy and the alerts – the
 * engine's alarms of this month, the asteroids (periodic fees) within 14 days, a fixed fee overdue (F1), an overdue
 * import, the balances to confirm, the loot waiting for a decision. Pure; the bridge, the notifications and the spoken
 * briefing use it.
 */
import { DateTime } from 'luxon'
import { countLabel, dm, formatPln, plural } from '../format'
import { ICTJ_POOL_LABEL } from '../ictj'
import { IMPORT_REMIND_DEFAULT, type Account, type HouseholdMember } from '../schema/budget'
import type { Balance, Container } from '../schema/records'
import type { Settings } from '../schema/settings'
import { lastConfirmation } from './balances'
import { nextDueOf, type CargoStatus } from './cargoStatus'
import { daysBetween, firstDayOf, warsawNow } from './dates'
import { deliveryDay, type Delivery } from './dock'
import { isOpeningItem, memberName, type MemberBalance } from './household'
import { HOUSE_DAYS } from './loans'
import { lastPaymentOf, pit38Deadline } from './radar'
import { activeIn, amountIn, monthlyWeight, nextPaymentOf, type Alarm, type FleetState } from './fleet'
import type { AccountAhead } from './ahead'
import { remindStep, type ScheduledDay } from './scheduled'
import { cycleText, deadText, priceText, SHORT_MONTHS, type DeadContainer, type PriceChange } from './cargoWatch'
import { anomalyText, SIGNAL_DAYS, signalsOf, type Anomaly } from './anomalies'
import { lateReturnText, type AwaitedReturn } from './returns'
import type { RecurringPayment } from './plan'
import type { BankFile } from '../api'
import { bankFallbackAccount, bankFilePlace, bankFileText, filePeriodText, MBANK_EXPORT_HINT, ownerOfFile } from '../import/bankFiles'

/** The Daily Bias (spec, „Wywiad”): Bullish – today's energy at least the base allowance and the envelopes on plan;
 * Bearish – the energy under half the base or the shields under their minimum; else Neutral. */
export type DailyBias = 'bullish' | 'bearish' | 'neutral'

export function dailyBias(f: Pick<FleetState, 'daily' | 'envelopes' | 'shields' | 'started'>): DailyBias | null {
  if (!f.daily || !f.started) return null
  const base = f.daily.base
  const belowMin = f.shields.min != null && f.shields.amount < f.shields.min
  // Today's energy as shown – never more than the month's energy left (AP-13, MO sp. 5: no Neutral at 0 zł of the month).
  const energy = f.daily.energy
  if (energy < base / 2 || belowMin) return 'bearish'
  // The planned envelopes on plan; the daily ones are the energy itself (N102 – D16: their pool decides).
  if (energy >= base && f.envelopes.every((e) => e.kind !== 'planned' || e.spent <= e.limit)) return 'bullish'
  return 'neutral'
}

export const BIAS_LABEL: Record<DailyBias, string> = { bullish: 'dobry', bearish: 'trudny', neutral: 'spokojny' }

/** A matter's short words in its row of the list (W1): what it is about and its amount in the first line, the rest under it. */
export interface MatterWords {
  name: string
  /** Grosze; null – none. */
  amount: number | null
  detail: string
}

export interface BriefingItem extends MatterWords {
  level: 'red' | 'yellow' | 'info'
  /** What the item is about (the screen it leads to; 'dock' – the docking window of the delivery in `key`). */
  kind:
    | 'alarm'
    | 'asteroid'
    | 'cargo'
    | 'import'
    | 'balances'
    | 'loot'
    | 'start'
    | 'dock'
    | 'ictj'
    | 'loan'
    | 'pit38'
    | 'house'
    | 'mission'
    | 'plan'
    | 'end'
    | 'account'
    | 'price'
    | 'dead'
    | 'recurring'
    | 'anomaly'
    | 'return'
  text: string
  /** A second line under the text (a bank's file: its name and folder). */
  note?: string
  /** Stable key (the notifications send each once). */
  key: string
  /**
   * What it is about: the category of an envelope's alarm, the operation of a correction, a top-up or a return, else the
   * account, the container, the loan, the planned item, the member, the history's payee (`RecurringPayment.key`).
   */
  ref?: string
  /** An alarm's kind (kind 'alarm'). */
  alarm?: Alarm['kind']
  /** The day it comes or came: a planned item's, a periodic fee's, a fee's last payment, PIT-38's. */
  day?: string
  /** A planned item still ahead: only announced. */
  ahead?: boolean
  /** An installment of a loan taken – paid here; none – a loan given, paid by the other side. */
  taken?: boolean
  /** The account the missing money can be moved from ('account'). */
  source?: string
}

const zlotych = (grosze: number) => `${formatPln(grosze)} zł`

/** One line of an alarm of the engine (`money` formats the amounts – the hidden amounts mask them). */
export function alarmText(a: Alarm, label: (id: string) => string = () => '', zl: (grosze: number) => string = zlotych): string {
  switch (a.kind) {
    case 'salary-from-hull':
      return `Pensja z funduszu awaryjnego: ${zl(a.amount)} – za mało w buforze płynności.`
    case 'salary-partial':
      return `Pensja częściowa: brakuje ${zl(a.amount)} – bufor płynności i fundusz awaryjny puste.`
    case 'energy-exhausted':
      return `Budżet miesiąca wyczerpany: ${zl(a.amount)} ponad budżet miesiąca (pensja po ratach odkładek) poszło z bufora płynności.`
    case 'firewall':
      return `Firewall: dopłata do XTB ${zl(a.amount)} wbrew regule.`
    case 'sinking-short':
      return `Za mało w odkładce ${a.ref ? label(a.ref) : ''}: ${zl(a.amount)} z budżetu miesiąca.`.replace('  ', ' ')
    case 'deficit':
      return `Deficyt: bufor płynności poniżej zera o ${zl(a.amount)}.`
    case 'shields-below-min':
      return `Bufor płynności poniżej minimum o ${zl(a.amount)}.`
    case 'correction':
      return `Rozbieżność salda: korekta ${zl(a.amount)} do wyjaśnienia.`
    case 'daily-over':
      return `Przydział dnia przekroczony o ${zl(a.amount)}.`
    case 'envelope-over':
      return `Koperta ${a.ref ? label(a.ref) : ''} ponad limit o ${zl(a.amount)}.`.replace('  ', ' ')
    case 'cargo-over':
      return `Stałe koszty (${zl(a.amount)}/mies.) ponad limitem stałych kosztów.`
    case 'salary-above-income':
      return `Pensja wyższa niż średni przychód (do 6 ostatnich mies.) o ${zl(a.amount)} – bufor płynności będzie się kurczyć.`
  }
}

/** An alarm in the list's short words. */
function alarmWords(a: Alarm, label: (id: string) => string, zl: (grosze: number) => string): MatterWords {
  const row = (name: string, detail: string): MatterWords => ({ name: name.replace('  ', ' ').trim(), amount: a.amount, detail })
  // By how much: said in the sentence – an amount beside „ponad limit” would read as the limit.
  const by = (name: string, detail = ''): MatterWords => ({ ...row(`${name} o ${zl(a.amount)}`, detail), amount: null })
  const of = a.ref ? label(a.ref) : ''
  switch (a.kind) {
    case 'salary-from-hull':
      return row('Pensja z funduszu awaryjnego', 'za mało w buforze płynności')
    case 'salary-partial':
      return row('Brakuje na pensję', 'pensja częściowa, bufor płynności i fundusz awaryjny puste')
    case 'energy-exhausted':
      return row('Budżet miesiąca wyczerpany', 'tyle ponad budżet miesiąca poszło z bufora płynności')
    case 'firewall':
      return row('Dopłata do XTB', `${dm(a.date)}, wbrew regule firewall`)
    case 'sinking-short':
      return row(`Za mało w odkładce ${of}`, 'tyle dopłacił budżet miesiąca')
    case 'deficit':
      return row('Deficyt', 'bufor płynności poniżej zera')
    case 'shields-below-min':
      return by('Bufor płynności poniżej minimum')
    case 'correction':
      return row('Korekta salda', `${dm(a.date)}, do wyjaśnienia`)
    case 'daily-over':
      return by('Przydział dnia przekroczony')
    case 'envelope-over':
      return by(`Koperta ${of} ponad limit`)
    case 'cargo-over':
      return row('Stałe koszty ponad limitem', 'razem na miesiąc')
    case 'salary-above-income':
      return by('Pensja wyższa niż średni przychód', 'bufor płynności będzie się kurczyć')
  }
}

export { nextPaymentOf }

export interface BriefingInput {
  fleet: FleetState
  containers: readonly Container[]
  /** Accounts with the mBank import and their last import (ISO time; null = never); `importsOf` reads them from the settings. */
  imports: ReadonlyArray<{ id?: string; name: string; last: string | null }>
  /** An import is recalled from this day without one (`settings.import.remindDays`); none – the default. */
  importDays?: number
  /** The account a new file of mBank is of (`ownerOfFile`): with the file waiting its reminder to take one is left out. */
  fileAccount?: (f: BankFile) => string | null
  /** The last confirmed balance date of the budget's accounts (null = never) – when `confirmations` are not given. */
  lastConfirmation?: string | null
  /** Each account to confirm with its last confirmed balance (B28, `confirmationsOf`): a reminder per account. */
  confirmations?: ReadonlyArray<AccountConfirmation>
  /** Names of categories and containers. */
  label: (id: string) => string
  /** Formats an amount with its currency (default '1 240,00 zł'; the hidden amounts mask them). */
  money?: (grosze: number) => string
  /** Deliveries from the trading account (`calc/dock.ts`, E5). */
  deliveries?: readonly Delivery[]
  /** The ICTTJ folder chosen on this computer cannot be read: why. */
  ictjProblem?: string | null
  /** This week's mission of the command (E7): its title and what to do. */
  mission?: { week: string; title: string; text: string } | null
  /** The household (D80): the members' names, whom their money comes through (D81). */
  members?: ReadonlyArray<Pick<HouseholdMember, 'id' | 'name'> & { via?: string | null }>
  /** The fixed fees of this month and the earlier dues still unpaid (F1, D99 pkt 3 – `cargoStatuses`): an overdue one is an alert. */
  cargo?: readonly CargoStatus[]
  /** Each container's payment day (`cargoDays`, T376): the asteroids ahead on it – as the Radar and Ładownia count them. */
  payDays?: ReadonlyMap<string, number>
  /**
   * The dues ahead no longer to pay (`plannedDues` – written ahead, T398, or paid early, RAP-1): no asteroid of them – as
   * on the Radar.
   */
  planned?: ReadonlyMap<string, ReadonlySet<string>>
  /** The planned operations' days (F16, `scheduledWindow`): each one's reminders, a late one. */
  scheduled?: readonly ScheduledDay[]
  /** The accounts ahead (F26, `accountsAhead`): a payment taking one below zero. */
  accounts?: readonly AccountAhead[]
  /** The cargo hold's watch (F9, F23): new prices, containers gone quiet, fees new in the history. */
  watch?: CargoWatch
  /** The new files of mBank in the downloads (F14, `newBankFiles`). */
  bankFiles?: readonly BankFile[]
  /** The radar of anomalies (F31, `anomalies` – those said „w porządku” to left out). */
  anomalies?: readonly Anomaly[]
  /** The purchases awaiting a return (F34, `awaitedReturns`): a late one is said. */
  returns?: readonly AwaitedReturn[]
  /** The firewall order switched off (AP-17, DW.12): today's top-ups of XTB are said to go unchecked. */
  firewallOff?: boolean
}

/** What the cargo hold's watch reports (F9, F23). */
export interface CargoWatch {
  prices: readonly PriceChange[]
  dead: readonly DeadContainer[]
  /** The history's recurring payments new this month (`RecurringPayment.fresh`). */
  fresh: readonly RecurringPayment[]
}

export interface AccountConfirmation {
  accountId: string
  name: string
  /** The last confirmed balance's day; null = never. */
  last: string | null
}

/**
 * The accounts whose balances the weekly confirmation asks for (B28): every budget account in use – not archived, not
 * the cash (counted when it matters, D83) – with its own last confirmation: a confirmed mBank never hides Portfel XTB.
 */
export function confirmationsOf(accounts: readonly Pick<Account, 'id' | 'name' | 'archived' | 'kind'>[], balances: readonly Balance[]): AccountConfirmation[] {
  return accounts.filter((a) => !a.archived && a.kind !== 'cash').map((a) => ({ accountId: a.id, name: a.name, last: lastConfirmation(a.id, balances)?.date ?? null }))
}

/** PIT-38 is announced from 14 days before its deadline (like an asteroid). */
export const PIT38_DAYS = 14

/** An XTB inflow without its ICTTJ entry is recalled this long. */
export const MISSING_ENTRY_DAYS = 30

/** '2026-10-16' → '16.10' (the briefing's and the notifications' short date – one for the app, `format.ts`). */
export { dm }

/** A delivery's operation the engine counts as a top-up against the firewall (its red alarm – DO sp. 6, T438). */
export const againstFirewall = (alarms: readonly Pick<Alarm, 'kind' | 'txId'>[], d: Pick<Delivery, 'transaction'>): boolean =>
  !!d.transaction && alarms.some((a) => a.kind === 'firewall' && a.txId === d.transaction!.id)

/** A delivery to dock in the list's short words: whose money it is, its day and what to look at. */
function deliveryWords(d: Delivery, against: boolean): MatterWords {
  const e = d.entry
  const parts = [dm(deliveryDay(d))]
  let name = d.direction === 'out' ? 'Wypływ do XTB' : 'Wpływ z XTB'
  if (e?.kind === 'withdrawal') {
    if (!d.transaction) name = 'Wypłata z ICTTJ'
    if (d.wallet) parts.push(`pula ${ICTJ_POOL_LABEL[e.pool]}`, 'bez pary w mBanku')
    else parts.push('do podziału')
  } else if (e) {
    name = 'Dopłata do XTB'
    parts.push(e.pool === 'tax' ? 'pula Podatek, do potwierdzenia' : against ? 'do potwierdzenia, wbrew regule firewall' : 'do potwierdzenia')
  } else parts.push('do podziału', ...(d.direction === 'out' ? ['wpis dopłaty usunięto w ICTTJ'] : d.missingEntry ? ['bez wpisu w ICTTJ'] : []))
  if (d.near) parts.push('inna kwota niż w ICTTJ')
  return { name, amount: d.transaction ? Math.abs(d.transaction.amount) : d.amount, detail: parts.join(', ') }
}

/**
 * The line of a delivery in the briefing (null = nothing to say); the inbox says the same of one to dock (F6). `against`
 * – a return the engine counts against the firewall (its alarm on the delivery's operation): the word only then (DO sp. 6).
 */
export function deliveryItem(d: Delivery, today: string, zl: (grosze: number) => string, against = false): BriefingItem | null {
  const e = d.entry
  // The day of the money (MO.7): the bank's operation, else the entry's.
  const day = dm(deliveryDay(d))
  if (d.state === 'pending') {
    const text = e
      ? e.kind === 'withdrawal'
        ? d.wallet
          ? `Wypłata z ICTTJ ${zl(d.amount)} (${day}, pula ${ICTJ_POOL_LABEL[e.pool]}) bez pary w mBanku – podziel na Portfelu XTB albo poczekaj na import.`
          : `Wypłata z ICTTJ ${zl(d.amount)} (pula ${ICTJ_POOL_LABEL[e.pool]}) do podziału.`
        : e.pool === 'tax'
          ? `Dopłata do konta maklerskiego w ICTTJ ${zl(d.amount)} (${day}, pula Podatek) do potwierdzenia – wraca z rezerwy na PIT-38.`
          : against
            ? `Dopłata do konta maklerskiego w ICTTJ ${zl(d.amount)} (${day}) do potwierdzenia – wbrew regule firewall (bufor albo fundusz awaryjny niepełne).`
            : `Dopłata do konta maklerskiego w ICTTJ ${zl(d.amount)} (${day}) do potwierdzenia.`
      : d.direction === 'out'
        ? // A top-up whose entry was deleted in ICTTJ (DOK-2): its pool no longer holds – to split again.
          `Wypływ do XTB ${zl(d.amount)} (${day}) do podziału – wpis dopłaty usunięto w ICTTJ.`
        : `Wpływ z XTB ${zl(d.amount)} (${day}) do podziału${d.missingEntry ? ' – dopisz wypłatę w ICTTJ' : ''}.`
    return { level: 'yellow', kind: 'dock', key: `dock:${d.key}`, text, ...deliveryWords(d, against) }
  }
  const what = e?.kind === 'return' ? 'Dopłata do konta maklerskiego' : 'Wypłata'
  // Past its window (DO sp. 3): a newer file of the bank decides; the bank's history not reaching it (AF-47) – the user.
  if (d.state === 'waiting' && e)
    return {
      level: 'info',
      kind: 'dock',
      key: `dock:${d.key}`,
      name: `${e.kind === 'return' ? 'Dopłata do' : 'Wypłata z'} ICTTJ`,
      amount: d.amount,
      detail: `${dm(d.date)}, ${d.unseen ? 'bez pary w mBanku' : d.fileTo ? 'czeka na nowszy plik z mBanku' : 'czeka na import z mBanku'}`,
      text: d.unseen
        ? `${what} ${e.kind === 'return' ? 'w' : 'z'} ICTTJ ${zl(d.amount)} (${dm(d.date)}) bez pary w mBanku – podziel na Portfelu XTB albo pomiń wpis, jeśli pieniądze wpłynęły przed startem budżetu albo saldem otwarcia konta.`
        : `${what} ${e.kind === 'return' ? 'w' : 'z'} ICTTJ ${zl(d.amount)} (${dm(d.date)}) ${d.fileTo ? `czeka na nowszy plik z mBanku (ostatni kończy się ${dm(d.fileTo)})` : 'czeka na import z mBanku'}.`
    }
  if (d.state === 'docked' && d.mismatch)
    return { level: 'yellow', kind: 'dock', key: `dock:${d.key}`, name: `${what} z ${dm(d.date)}`, amount: d.amount, detail: 'inna kwota w ICTTJ niż w banku, sprawdź wpis w ICTTJ', text: `${what} w ICTTJ z ${dm(d.date)} ma inną kwotę niż operacja w banku – sprawdź wpis w ICTTJ.` }
  if (d.state === 'docked' && d.missingEntry && daysBetween(d.date, today) <= MISSING_ENTRY_DAYS)
    return { level: 'info', kind: 'ictj', key: `ictj:${d.key}`, name: 'Wpływ z XTB', amount: d.amount, detail: `${dm(d.date)}, bez wpisu w ICTTJ, dopisz tam wypłatę`, text: `Wpływ z XTB ${zl(d.amount)} z ${dm(d.date)} bez wpisu w ICTTJ – dopisz wypłatę w ICTTJ.` }
  return null
}

/** A balance confirmation is due from this day on (spec, „Powiadomienia”): one threshold for the line and Sunday's notice. */
export const BALANCES_DUE_DAYS = 7
/** Is a balance last confirmed on `last` (null = never) to be checked with the bank? */
export const balanceDue = (last: string | null | undefined, today: string): boolean => !last || daysBetween(last, today) >= BALANCES_DUE_DAYS

/** The imports as the briefing reads them from the settings (the bridge and the notifier alike). */
export function importsOf(settings: Pick<Settings, 'accounts' | 'import'>): Pick<BriefingInput, 'imports' | 'importDays' | 'fileAccount'> {
  const { accounts, import: imp } = settings
  return {
    imports: accounts.filter((a) => !a.archived && a.importFormat === 'mbank').map((a) => ({ id: a.id, name: a.name, last: imp.lastImport[a.id] ?? null })),
    importDays: imp.remindDays,
    fileAccount: (f) => ownerOfFile(f, { accountNumbers: imp.accountNumbers, fallbackAccount: bankFallbackAccount(accounts) })
  }
}
/** The asteroids are announced from 14 days before. */
export const ASTEROID_DAYS = 14
/** A container's end (its last payment – F16) is announced from 14 days before. */
export const END_DAYS = 14

const inDays = (days: number) => (days === 0 ? 'dziś' : `za ${days} ${days === 1 ? 'dzień' : 'dni'}`)

/** A container's fees overdue (UX-30, D106 pkt 5): its dues the state says overdue, oldest first, and their sum. */
export interface LateFee {
  containerId: string
  name: string
  dues: readonly CargoStatus[]
  amount: number
}

/**
 * A due overdue as the briefing has always said it (F1, D86): 3 days after it without a payment – an earlier month's
 * until paid (D99 pkt 3); one a payment written ahead pays on its day (T398) is none (Ładownia shows it planned).
 */
const overdue = (s: CargoStatus): boolean => s.state === 'overdue' && !s.planned

/**
 * The fees overdue by container (UX-30, UX-31, T540): the dues of the fees' state (`cargoStatuses` – `feeDuesOf`, T375),
 * never a rule of their own – only grouped, in the order of each container's oldest due.
 */
export function lateFees(cargo: readonly CargoStatus[]): LateFee[] {
  const by = new Map<string, { containerId: string; name: string; dues: CargoStatus[]; amount: number }>()
  for (const s of cargo) {
    if (!overdue(s)) continue
    const f = by.get(s.containerId)
    if (f) {
      f.dues.push(s)
      f.amount += s.amount
    } else by.set(s.containerId, { containerId: s.containerId, name: s.name, dues: [s], amount: s.amount })
  }
  for (const f of by.values()) f.dues.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0))
  return [...by.values()]
}

/** A due's month in short („sie”, „lis 2025” – with its year when not this year's, or the dues span two). */
const shortMonth = (date: string, year: boolean) => `${SHORT_MONTHS[Number(date.slice(5, 7)) - 1]}${year ? ` ${date.slice(0, 4)}` : ''}`

/**
 * A container's dues overdue without its name and sum: „4 terminy bez płatności (sie–lis)” – the line of `lateFeeText`,
 * the Radar's row of them (UX-30, T548 – its sum in the amount's column).
 */
export function lateFeeSpan(f: LateFee, today: string): string {
  const first = f.dues[0]
  const last = f.dues.at(-1)
  if (!first || !last) return ''
  const year = first.due.slice(0, 4) !== last.due.slice(0, 4) || last.due.slice(0, 4) !== today.slice(0, 4)
  const n = f.dues.length
  const months = n === 1 ? shortMonth(first.due, year) : `${shortMonth(first.due, year)}–${shortMonth(last.due, year)}`
  return `${n} ${plural(n, 'termin', 'terminy', 'terminów')} bez płatności (${months})`
}

/** A container's dues overdue in the list's second line: „termin minął 05.12”, „2 terminy bez płatności (lis i gru)”. */
export function lateFeeDetail(f: LateFee, today: string): string {
  if (f.dues.length === 1) return `termin minął ${dm(f.dues[0]!.due)}`
  return f.dues.length === 2 ? lateFeeSpan(f, today).replace('–', ' i ') : lateFeeSpan(f, today)
}

/**
 * A container's fees overdue in one line (UX-30): one due – as it has always been said; more – „Czynsz: 4 terminy bez
 * płatności (sie–lis), razem 8 000,00 zł.” (the briefing's line, the inbox's report).
 */
export function lateFeeText(f: LateFee, zl: (grosze: number) => string, today: string): string {
  const first = f.dues[0]
  if (!first) return ''
  if (f.dues.length === 1) return `${f.name} ${zl(first.amount)} – termin ${dm(first.due)} minął, brak płatności.`
  return `${f.name}: ${lateFeeSpan(f, today)}, razem ${zl(f.amount)}.`
}

/** The month's surplus in the list's short words. */
export const lootWords = (amount: number): MatterWords => ({ name: 'Nadwyżka z poprzedniego miesiąca', amount, detail: 'podział do 7. dnia, potem trafi do bufora płynności' })

/** What a household member owes (D80): the oldest purchase still owed – or the balance at the settlements' start (D81). */
export function debtWords(m: Pick<MemberBalance, 'owed' | 'since' | 'open'>, name: string, today: string): MatterWords {
  const days = m.since ? Math.max(0, daysBetween(m.since, today)) : null
  const oldest = m.open[0] && isOpeningItem(m.open[0].txId) ? 'saldo na start rozliczeń' : m.open.length > 1 ? 'najstarszy zakup' : 'zakup'
  return { name, amount: m.owed, detail: `do oddania${m.since && days != null ? `, ${oldest} z ${dm(m.since)} (${days} ${plural(days, 'dzień', 'dni', 'dni')})` : ''}` }
}

/** A new price of a fee (F9). */
export const priceWords = (p: Pick<PriceChange, 'name' | 'from' | 'to'>, zl: (grosze: number) => string): MatterWords => ({ name: `${p.name}: nowa cena`, amount: null, detail: `${zl(p.from)} na ${zl(p.to)}` })

/** A fee gone quiet (F9) without a due overdue. */
export const deadWords = (d: DeadContainer): MatterWords => ({ name: d.name, amount: null, detail: `brak płatności od ${dm(d.last)}, anulowana?` })

/** An unknown signal (F31): the purchase, the category, the two charges. */
export function signalWords(a: Anomaly, zl: (grosze: number) => string): MatterWords {
  if (a.kind === 'double') return { name: `Możliwe podwójne pobranie: ${a.name}`, amount: a.amount, detail: `${dm(a.date)}, dwa obciążenia z banku` }
  if (a.kind === 'new') return { name: a.name, amount: a.amount, detail: `${dm(a.date)}, nowy kontrahent` }
  if (a.kind === 'brand') return { name: a.name, amount: a.amount, detail: `${dm(a.date)}, zwykle do ${zl(a.usual ?? 0)}` }
  return { name: a.name, amount: a.amount, detail: `w tym miesiącu, ${a.usual ? (a.amount / a.usual).toFixed(1).replace('.', ',') : '—'}× średniej z 3 miesięcy` }
}

/** The money of a purchase not come back by its day (F34). */
export const returnWords = (r: AwaitedReturn): MatterWords => ({ name: `Zwrot: ${r.tx.counterparty || r.tx.title || 'zakup'}`, amount: r.amount, detail: `termin ${dm(r.until)}, ${r.days} ${r.days === 1 ? 'dzień' : 'dni'} po terminie` })

/** The line of a planned operation's day (F16) – null when it is not to be recalled today. */
export function planItem(d: ScheduledDay, zl: (grosze: number) => string): BriefingItem | null {
  const s = d.scheduled
  const row = { kind: 'plan' as const, ref: s.id, amount: s.amount == null ? null : Math.abs(s.amount), day: d.date, ...(d.state === 'ahead' ? { ahead: true } : {}) }
  const money = s.amount == null ? 'termin' : s.amount < 0 ? 'planowany wydatek' : 'planowany wpływ'
  const what = s.amount == null ? '' : ` – ${zl(Math.abs(s.amount))} (${s.amount < 0 ? 'wydatek' : 'wpływ'})`
  if (d.state === 'late')
    return {
      ...row,
      level: 'yellow',
      key: `plan:${s.id}:${d.date}:late`,
      name: s.name,
      detail: `${money}, minął ${dm(d.date)}`,
      text: `Pozycja planowana po terminie: ${s.name} (${dm(d.date)})${what} – ${s.amount == null ? 'odhacz, gdy zrobione' : 'bez operacji w banku: wykonaj albo odhacz'}.`
    }
  if (d.state !== 'ahead' && d.state !== 'today') return null
  const step = remindStep(s, d.days)
  if (step == null) return null
  return {
    ...row,
    level: d.days <= 3 ? 'yellow' : 'info',
    key: `plan:${s.id}:${d.date}:${step}`,
    name: d.state === 'today' ? s.name : `${s.name} ${inDays(d.days)}`,
    detail: d.state === 'today' ? `${money}, dziś` : `${money}, ${dm(d.date)}`,
    text: `${s.amount == null ? 'Termin' : 'Pozycja planowana'}: ${s.name} ${inDays(d.days)}${what}.`
  }
}

export function briefing(o: BriefingInput): BriefingItem[] {
  const f = o.fleet
  const zl = o.money ?? zlotych
  const items: BriefingItem[] = []
  if (!f.started) {
    items.push({ level: 'info', kind: 'start', key: 'start', name: 'Budżet jeszcze nie wystartował', amount: null, detail: 'dokończ kreator startu', text: 'Budżet jeszcze nie wystartował – kreator startu ustawi salda, pensję i warstwy budżetu.' })
    return items
  }
  const from = firstDayOf(f.month)
  // The alarms of this month (the state ones are dated today); one line per kind and subject.
  const alarms = [...f.alarms].filter((a) => a.date >= from).sort((a, b) => Number(b.level === 'red') - Number(a.level === 'red'))
  const summed = new Map<string, Alarm>()
  for (const a of alarms) {
    // A correction and a top-up of XTB against the firewall: one line each (N103) – the game counts each of them.
    const key = `${a.kind}:${a.ref ?? ''}${a.kind === 'correction' || a.kind === 'firewall' ? `:${a.txId}` : ''}`
    const prev = summed.get(key)
    if (prev && (a.kind === 'energy-exhausted' || a.kind === 'sinking-short')) summed.set(key, { ...prev, amount: prev.amount + a.amount })
    else if (!prev) summed.set(key, a)
  }
  for (const [key, a] of summed) {
    // The shields under their minimum are a serious violation of the game (DW sp. 3): red, as the game counts it.
    const level = a.kind === 'shields-below-min' ? 'red' : a.level
    const ref = a.ref ?? a.txId
    items.push({ level, kind: 'alarm', alarm: a.kind, key: `alarm:${key}:${f.month}`, text: alarmText(a, o.label, zl), ...alarmWords(a, o.label, zl), ...(ref ? { ref } : {}) })
  }
  // The firewall switched off (AP-17, DW.12): a top-up of XTB today is not checked – said so, once per operation (a
  // return of the pool „Podatek” is the reserve's money: never the firewall's – with the reserve empty too, `tax`).
  if (o.firewallOff)
    for (const e of f.log)
      if (e.kind === 'trading' && e.amount < 0 && e.date === f.today && e.txId && !e.tax)
        items.push({ level: 'info', kind: 'alarm', key: `alarm:firewall:off:${e.txId}:${f.month}`, ref: e.txId, name: 'Dopłata do XTB', amount: -e.amount, detail: 'dziś, firewall wyłączony, bez sprawdzania', text: `Firewall wyłączony: dopłata do XTB ${zl(-e.amount)} bez sprawdzania bufora płynności i funduszu awaryjnego.` })
  // The fees' state of this month (AF-15): a periodic fee's due as Ładownia and the Radar have it.
  const current = new Map((o.cargo ?? []).filter((s) => !s.carried).map((s) => [s.containerId, s]))
  for (const c of o.containers) {
    if (c.cycleMonths <= 1) continue
    const tankOf = f.tanks.find((t) => t.containerId === c.id)
    // The next payment still to make (a cycle paid early has none – B55), of the container's life (`from` – `until`):
    // this month's from its state (the day of its history – T208), the next ones on that day (T376).
    const date = nextDueOf(c, f.today, { day: o.payDays?.get(c.id), paidDue: tankOf?.paidDue, status: current.get(c.id), planned: o.planned?.get(c.id) })
    if (!activeIn(c, date.slice(0, 7))) continue
    const days = daysBetween(f.today, date)
    if (days < 0 || days > ASTEROID_DAYS) continue
    const tank = tankOf?.amount ?? 0
    items.push({
      level: days <= 3 ? 'yellow' : 'info',
      kind: 'asteroid',
      key: `asteroid:${c.id}:${date}:${days <= 3 ? 3 : 14}`,
      ref: c.id,
      day: date,
      name: `${c.name} ${inDays(days)}`,
      amount: amountIn(c, date.slice(0, 7)),
      detail: `w odkładce ${zl(tank)}`,
      text: `Opłata okresowa: ${c.name} ${days === 0 ? 'dziś' : `za ${days} ${days === 1 ? 'dzień' : 'dni'}`} – ${zl(amountIn(c, date.slice(0, 7)))}, w odkładce ${zl(tank)}.`
    })
  }
  // A fixed fee 3 days after its due without a payment (F1, D86) – once per due; an earlier month's until paid (D99 pkt 3).
  // One a payment written ahead pays on its day (T398) is no alert: Ładownia shows it planned. The notifications say each
  // due once; the list of matters a container's dues in one row (UX-30 – `lateFees`).
  const late = new Set<string>()
  for (const s of o.cargo ?? []) {
    if (!overdue(s)) continue
    late.add(s.containerId)
    items.push({
      level: 'yellow',
      kind: 'cargo',
      key: `cargo:${s.containerId}:${s.due}`,
      ref: s.containerId,
      name: s.name,
      amount: s.amount,
      detail: `termin minął ${dm(s.due)}`,
      text: `Stała opłata niezapłacona: ${s.name} ${zl(s.amount)} – termin ${dm(s.due)} minął, brak płatności.`
    })
  }
  const importDays = o.importDays ?? IMPORT_REMIND_DEFAULT
  const waiting = new Set((o.bankFiles ?? []).map((file) => o.fileAccount?.(file) ?? null))
  for (const imp of o.imports) {
    // Its new file is in the downloads already: the line of the file says it, never beside „pobierz plik”.
    if (imp.id && waiting.has(imp.id)) continue
    // The import's Warsaw date (stored as an ISO time in UTC).
    const last = imp.last ? warsawNow(imp.last).date : null
    const days = last ? daysBetween(last, f.today) : null
    if (days != null && days < importDays) continue
    // How the file is taken in mBank (F14): said with the reminder. The key is of the last import, the same every day until
    // the next one: one notice per period without it (`noticeSent`).
    items.push({
      level: 'info',
      kind: 'import',
      key: `import:${imp.name}:since:${last ?? 'never'}`,
      ...(imp.id ? { ref: imp.id } : {}),
      name: imp.name,
      amount: null,
      detail: days == null ? 'jeszcze bez importu z banku' : `ostatni import ${days} dni temu`,
      text: days == null ? `${imp.name}: jeszcze bez importu z banku (${MBANK_EXPORT_HINT}).` : `${imp.name}: ostatni import ${days} dni temu – zaimportuj nowy plik (${MBANK_EXPORT_HINT}).`
    })
  }
  // A new file of mBank in the downloads (F14): opened with one click.
  for (const file of o.bankFiles ?? []) {
    const what = [filePeriodText(file), countLabel(file.rows, 'operacja', 'operacje', 'operacji')].filter(Boolean).join(', ')
    items.push({ level: 'info', kind: 'import', key: `bankfile:${file.id}:${file.mtime}`, ref: file.id, name: 'Nowy plik z mBanku', amount: null, detail: what, text: bankFileText(file), note: bankFilePlace(file) })
  }
  if (o.confirmations)
    for (const a of o.confirmations) {
      if (!balanceDue(a.last, f.today)) continue
      const days = a.last ? daysBetween(a.last, f.today) : null
      items.push({
        level: 'info',
        kind: 'balances',
        key: `balances:${a.accountId}:${f.today}`,
        ref: a.accountId,
        name: a.name,
        amount: null,
        detail: days == null ? 'potwierdź saldo z bankiem' : `saldo potwierdzone ${days} dni temu`,
        text: days == null ? `${a.name}: potwierdź saldo z bankiem (raz w tygodniu).` : `${a.name}: saldo potwierdzone ${days} dni temu – sprawdź z bankiem.`
      })
    }
  else {
    const confirmed = o.lastConfirmation ? daysBetween(o.lastConfirmation, f.today) : null
    if (balanceDue(o.lastConfirmation, f.today))
      items.push({ level: 'info', kind: 'balances', key: `balances:${f.today}`, name: 'Salda kont', amount: null, detail: confirmed == null ? 'potwierdź z bankiem' : `potwierdzone ${confirmed} dni temu`, text: confirmed == null ? 'Potwierdź salda kont z bankiem (raz w tygodniu).' : `Salda potwierdzone ${confirmed} dni temu – sprawdź z bankiem.` })
  }
  if (f.loot.month && f.loot.amount > 0)
    items.push({ level: 'yellow', kind: 'loot', key: `loot:${f.loot.month}`, ...lootWords(f.loot.amount), text: `Nadwyżka z poprzedniego miesiąca: ${zl(f.loot.amount)} – podział do 7. dnia, potem trafi do bufora płynności.` })
  for (const d of o.deliveries ?? []) {
    const item = deliveryItem(d, f.today, zl, againstFirewall(f.alarms, d))
    if (item) items.push(item)
  }
  if (o.ictjProblem) items.push({ level: 'info', kind: 'ictj', key: `ictj:folder:${f.today}`, name: 'Folder ICTTJ', amount: null, detail: o.ictjProblem, text: `ICTTJ: ${o.ictjProblem}` })
  for (const l of f.loans) {
    if (!l.overdue || l.loan.closedAt) continue
    const taken = l.loan.direction === 'taken'
    items.push({
      level: 'yellow',
      kind: 'loan',
      // Each installment going late is a new reminder (the latest late one in the key).
      key: `loan:${l.loan.id}:${l.overdue.last}`,
      ref: l.loan.id,
      ...(taken ? { taken } : {}),
      name: taken ? `Rata: ${l.loan.name}` : `Pożyczka: ${l.loan.name}`,
      amount: l.overdue.amount,
      detail: taken ? `zaległa od ${dm(l.overdue.date)}` : `spłata spóźniona od ${dm(l.overdue.date)}, przypomnij${l.loan.counterparty ? ` (${l.loan.counterparty})` : ''}`,
      text: taken
        ? `Zaległa rata „${l.loan.name}”: ${zl(l.overdue.amount)} od ${dm(l.overdue.date)}.`
        : `Pożyczka „${l.loan.name}”: spłata ${zl(l.overdue.amount)} spóźniona od ${dm(l.overdue.date)} – przypomnij${l.loan.counterparty ? ` (${l.loan.counterparty})` : ''}.`
    })
  }
  const pit = pit38Deadline(f.today)
  const pitDays = pit ? daysBetween(f.today, pit) : null
  if (pit && pitDays != null && pitDays <= PIT38_DAYS)
    items.push({
      level: pitDays <= 3 ? 'yellow' : 'info',
      kind: 'pit38',
      key: `pit38:${pit}:${pitDays <= 3 ? 3 : 14}`,
      day: pit,
      name: `PIT-38 ${inDays(pitDays)}`,
      amount: null,
      detail: `za ${Number(pit.slice(0, 4)) - 1}, termin 30 kwietnia, kwota w ICTTJ`,
      text: `PIT-38 za ${Number(pit.slice(0, 4)) - 1}: termin ${pitDays === 0 ? 'dziś' : `za ${pitDays} ${pitDays === 1 ? 'dzień' : 'dni'}`} (30 kwietnia) – kwota w ICTTJ.`
    })
  // What a household member owes for longer than 30 days (D80 e): each member apart; their advance is only shown.
  for (const m of f.receivables.members) {
    const days = m.since ? daysBetween(m.since, f.today) : 0
    if (m.owed > 0 && m.since && days > HOUSE_DAYS) {
      // The oldest still owed: a purchase, or the balance at the settlements' start (D81); their money's way (D81).
      const oldest = m.open[0] && isOpeningItem(m.open[0].txId) ? 'saldo na start rozliczeń' : 'najstarszy zakup'
      const via = o.members?.find((x) => x.id === m.memberId)?.via
      const through = via ? ` – przekazuje przez: ${memberName(via, o.members)}` : ''
      // Their money waiting to be assigned to a purchase (D91): the purchases still say „do oddania”.
      const waiting = m.unassigned.reduce((a, u) => a + u.amount, 0)
      const assign = waiting ? `; zwrot ${zl(waiting)} czeka na przypisanie (Do zrobienia)` : ''
      items.push({ level: 'info', kind: 'house', key: `house:${m.memberId}:${m.since}`, ref: m.memberId, ...debtWords(m, memberName(m.memberId, o.members), f.today), text: `${memberName(m.memberId, o.members)}: do oddania ${zl(m.owed)} – ${oldest} z ${dm(m.since)} (${days} dni)${through}${assign}.` })
    }
  }
  if (o.mission) items.push({ level: 'info', kind: 'mission', key: `mission:${o.mission.week}`, name: o.mission.title, amount: null, detail: o.mission.text, text: `Misja tygodnia – ${o.mission.title}: ${o.mission.text}` })
  // The planned operations (F16): each reminder of a day once, a late one until it is done.
  for (const d of o.scheduled ?? []) {
    const item = planItem(d, zl)
    if (item) items.push(item)
  }
  // A container's end (F16): its last payment within 14 days – the hold lighter after it.
  for (const c of o.containers) {
    if (c.archived) continue
    const date = lastPaymentOf(c, f.today)
    const days = date ? daysBetween(f.today, date) : null
    if (!date || days == null || days > END_DAYS) continue
    const monthly = monthlyWeight(c)
    items.push({ level: 'info', kind: 'end', key: `end:${c.id}:${date}`, ref: c.id, day: date, name: `Koniec stałej opłaty: ${c.name}`, amount: null, detail: `ostatnia płatność ${dm(date)}, potem ${zl(monthly)}/mies. mniej`, text: `Koniec stałej opłaty: ${c.name} – ostatnia płatność ${dm(date)}, potem stałe koszty niższe o ${zl(monthly)}/mies.` })
  }
  // The cargo hold's watch (F9, F23): a new price, a container gone quiet, a fee new in the history.
  for (const p of o.watch?.prices ?? []) {
    const c = o.containers.find((x) => x.id === p.containerId)
    if (!c) continue
    items.push({ level: 'info', kind: 'price', key: p.key, ref: p.containerId, ...priceWords(p, zl), text: `Stała opłata ${p.to > p.from ? 'wyższa' : 'niższa'} niż zapisana – ${priceText(p, c, zl)}. Zaktualizować?` })
  }
  // A fee overdue is asked about once: „anulowana?” is a question of its overdue row (k10), never a line of its own.
  for (const d of o.watch?.dead ?? [])
    if (!late.has(d.containerId)) items.push({ level: 'info', kind: 'dead', key: d.key, ref: d.containerId, ...deadWords(d), text: `Stała opłata bez płatności – ${deadText(d)} Zrezygnować ze stałej opłaty?` })
  for (const r of o.watch?.fresh ?? [])
    items.push({
      level: 'info',
      kind: 'recurring',
      key: `recurring:${r.key}:${f.month}`,
      ref: r.key,
      name: `Nowa opłata: ${r.label}`,
      amount: r.amount,
      detail: `${cycleText(r)}${r.variable ? ', kwota zmienna' : ''}, jeszcze poza stałymi kosztami`,
      text: `Nowa opłata w historii: ${r.label} ${cycleText(r)} – ${zl(r.amount)}${r.variable ? ' (kwota zmienna – szacunek z roku)' : ''}. Dodać do stałych kosztów?`
    })
  // The radar of anomalies (F31): a recent unknown signal – a possible double charge first –, as the list has them (P6).
  const alarmed = new Set(items.flatMap((i) => (i.alarm === 'envelope-over' && i.ref ? [i.ref] : [])))
  for (const a of signalsOf(o.anomalies ?? [], { today: f.today, envelopes: f.envelopes, alarmed })) {
    if (daysBetween(a.date, f.today) > SIGNAL_DAYS) continue
    items.push({ level: a.kind === 'double' ? 'yellow' : 'info', kind: 'anomaly', key: `anomaly:${a.key}`, ref: a.key, ...signalWords(a, zl), text: `Nietypowa operacja – ${anomalyText(a, zl)}` })
  }
  // A return not come by its day (F34): said every day until it comes or is closed.
  for (const r of o.returns ?? []) if (r.state === 'late') items.push({ level: 'yellow', kind: 'return', key: `return:${r.tx.id}:${r.until}`, ref: r.tx.id, ...returnWords(r), text: lateReturnText(r, zl) })
  // An account short before a payment (F26): the money is on another account.
  for (const a of o.accounts ?? []) {
    if (!a.short) continue
    const from = a.source ? ` – przelej z konta ${a.source.name}` : ''
    items.push({ level: 'yellow', kind: 'account', key: `account:${a.accountId}:${a.short.date}`, ref: a.accountId, ...(a.source ? { source: a.source.name } : {}), name: `${a.name}: zabraknie`, amount: a.short.amount, detail: `na płatność ${dm(a.short.date)} (${a.short.cause})`, text: `Na koncie ${a.name} zabraknie ${zl(a.short.amount)} na płatność ${dm(a.short.date)} (${a.short.cause})${from}.` })
  }
  return items
}

/** An amount as read aloud: „1 234 złote 50 groszy” (the grosze too – N27). */
export function spokenPln(grosze: number): string {
  const zl = Math.floor(Math.abs(grosze) / 100)
  const gr = Math.abs(grosze) % 100
  return `${zl} ${plural(zl, 'złoty', 'złote', 'złotych')}${gr ? ` ${gr} ${plural(gr, 'grosz', 'grosze', 'groszy')}` : ''}`
}

/**
 * A line's text as read aloud (MO sp. 7): its amounts like the energy's („52 złote 50 groszy”, not „52,50 złotych”), a
 * hidden one „kwota ukryta” – after a preposition or a verb in its case („o ukrytą kwotę”, „brakuje ukrytej kwoty”) –
 * no arrows.
 */
export function spokenText(text: string, mask: string): string {
  const hidden = `${mask} zł`
  // „Kwota ukryta” in the case the word before it asks for (T908); an arrow is read „na” and takes its case too.
  const said = (before: string | undefined) => (!before ? 'kwota ukryta' : /^(o|na|za)$/i.test(before) ? 'ukrytą kwotę' : 'ukrytej kwoty')
  return text
    .replace(/\s*→\s*/g, ' na ')
    .replace(new RegExp(`(^|[^\\p{L}])((o|na|za|z|od|do|bez|brakuje|zabraknie) )?${hidden.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'giu'), (_m, edge: string, lead: string | undefined, word: string | undefined) => `${edge}${lead ?? ''}${said(word)}`)
    .replace(/([−-]?)(\d{1,3}(?:[   ]\d{3})*),(\d{2}) zł/g, (_m, sign: string, int: string, gr: string) => `${sign ? 'minus ' : ''}${spokenPln(Number(int.replace(/\D/g, '')) * 100 + Number(gr))}`)
}

export interface SpeechInput {
  /** „4 listopada”. */
  day: string
  daily: { energy: number } | null
  /** Why today's energy is capped (AP-13, `CAP_REASON`) – none when it is not. */
  capReason?: string | null
  bias: DailyBias | null
  /** The most important matter of the list (`topMatter`), as a sentence – null when nothing is red or yellow. */
  top: string | null
  /** How many matters to do besides it: the list's counter. */
  more: number
  /** The amounts hidden (Ctrl+$): said „kwota ukryta”, never left out (MO sp. 7). */
  hidden: boolean
  /** The hidden amount's mask in the texts. */
  mask: string
}

/**
 * The spoken briefing (AP-16, MO sp. 1, T214): a short one – the energy, the Daily Bias, the most important matter and how
 * many more there are to do; never every line (15 of them took about a minute and a half).
 */
export function briefingSpeech(o: SpeechInput): string {
  const parts = [`Podsumowanie dnia, ${o.day}.`]
  const d = o.daily
  if (d) {
    if (o.hidden) parts.push('Na dziś: kwota ukryta.')
    // Over the day it is said so (N27) – never „0 złotych”; capped by the month's energy – with its reason (AP-13).
    else parts.push(d.energy < 0 ? `Na dziś przekroczone o ${spokenPln(-d.energy)}.` : `Na dziś: ${spokenPln(d.energy)}${o.capReason ? `, ${o.capReason}` : ''}.`)
  }
  if (o.bias) parts.push(`Ocena dnia: ${BIAS_LABEL[o.bias]}.`)
  parts.push(o.top ? `Najważniejsze: ${spokenText(o.top, o.mask)}` : 'Bez ostrzeżeń.')
  if (o.more > 0) parts.push(`Do zrobienia ${o.top ? 'jeszcze ' : ''}${o.more} ${plural(o.more, 'sprawa', 'sprawy', 'spraw')}.`)
  return parts.join(' ')
}
