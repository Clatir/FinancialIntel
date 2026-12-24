/**
 * The morning briefing (spec, „Rytuały” – odprawa; „Mostek”): the Daily Bias, today's energy and the alerts – the
 * engine's alarms of this month, the asteroids (periodic fees) within 14 days, a fixed fee overdue (F1), an overdue
 * import, the balances to confirm, the loot waiting for a decision. Pure; the bridge, the notifications and the spoken
 * briefing use it.
 */
import { DateTime } from 'luxon'
import { dm, formatPln, plural } from '../format'
import { ICTJ_POOL_LABEL } from '../ictj'
import { IMPORT_REMIND_DEFAULT, type Account, type HouseholdMember } from '../schema/budget'
import type { Balance, Container } from '../schema/records'
import type { Settings } from '../schema/settings'
import { lastConfirmation } from './balances'
import { nextDueOf, type CargoStatus } from './cargoStatus'
import { daysBetween, firstDayOf, warsawNow } from './dates'
import { deliveryDay, type Delivery } from './dock'
import { isOpeningItem, memberName } from './household'
import { HOUSE_DAYS } from './loans'
import { lastPaymentOf, pit38Deadline } from './radar'
import { activeIn, amountIn, monthlyWeight, nextPaymentOf, type Alarm, type FleetState } from './fleet'
import type { AccountAhead } from './ahead'
import { remindStep, type ScheduledDay } from './scheduled'
import { cycleText, deadText, priceText, SHORT_MONTHS, type DeadContainer, type PriceChange } from './cargoWatch'
import { anomalyText, type Anomaly } from './anomalies'
import { lateReturnText, type AwaitedReturn } from './returns'
import type { RecurringPayment } from './plan'
import type { BankFile } from '../api'
import { bankFallbackAccount, bankFilePlace, bankFileText, MBANK_EXPORT_HINT, ownerOfFile } from '../import/bankFiles'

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

export interface BriefingItem {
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
   * The matter's day when the inbox lists it too (a delivery to dock, a return late, a balance's last confirmation): older
   * than `BRIEFING_OLD_DAYS` it is only in Meldunki (AP-16, MO sp. 1).
   */
  since?: string
  /** The category the matter is about (an envelope's alarm, an unknown signal): one line per matter (AP-16, MO sp. 2). */
  ref?: string
  /**
   * A fee's due overdue (UX-30, D106 pkt 5): its container and the line of all its dues overdue (`lateFeeText`) – the
   * bridge says them in that one line (`arrangeBriefing`), the notifications each due once (its own key).
   */
  fee?: { containerId: string; line: string }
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

/** An anomaly is said in the briefing this many days after its day (it stays in the inbox and Operacje). */
export const ANOMALY_BRIEFING_DAYS = 14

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
    return { level: 'yellow', kind: 'dock', key: `dock:${d.key}`, text, since: d.date }
  }
  const what = e?.kind === 'return' ? 'Dopłata do konta maklerskiego' : 'Wypłata'
  // Past its window (DO sp. 3): a newer file of the bank decides; the bank's history not reaching it (AF-47) – the user.
  if (d.state === 'waiting' && e)
    return {
      level: 'info',
      kind: 'dock',
      key: `dock:${d.key}`,
      text: d.unseen
        ? `${what} ${e.kind === 'return' ? 'w' : 'z'} ICTTJ ${zl(d.amount)} (${dm(d.date)}) bez pary w mBanku – podziel na Portfelu XTB albo pomiń wpis, jeśli pieniądze wpłynęły przed startem budżetu albo saldem otwarcia konta.`
        : `${what} ${e.kind === 'return' ? 'w' : 'z'} ICTTJ ${zl(d.amount)} (${dm(d.date)}) ${d.fileTo ? `czeka na nowszy plik z mBanku (ostatni kończy się ${dm(d.fileTo)})` : 'czeka na import z mBanku'}.`
    }
  if (d.state === 'docked' && d.mismatch) return { level: 'yellow', kind: 'dock', key: `dock:${d.key}`, text: `${what} w ICTTJ z ${dm(d.date)} ma inną kwotę niż operacja w banku – sprawdź wpis w ICTTJ.` }
  if (d.state === 'docked' && d.missingEntry && daysBetween(d.date, today) <= MISSING_ENTRY_DAYS)
    return { level: 'info', kind: 'ictj', key: `ictj:${d.key}`, text: `Wpływ z XTB ${zl(d.amount)} z ${dm(d.date)} bez wpisu w ICTTJ – dopisz wypłatę w ICTTJ.` }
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

/** The line of a planned operation's day (F16) – null when it is not to be recalled today. */
export function planItem(d: ScheduledDay, zl: (grosze: number) => string): BriefingItem | null {
  const s = d.scheduled
  const what = s.amount == null ? '' : ` – ${zl(Math.abs(s.amount))} (${s.amount < 0 ? 'wydatek' : 'wpływ'})`
  if (d.state === 'late')
    return {
      level: 'yellow',
      kind: 'plan',
      key: `plan:${s.id}:${d.date}:late`,
      text: `Pozycja planowana po terminie: ${s.name} (${dm(d.date)})${what} – ${s.amount == null ? 'odhacz, gdy zrobione' : 'bez operacji w banku: wykonaj albo odhacz'}.`
    }
  if (d.state !== 'ahead' && d.state !== 'today') return null
  const step = remindStep(s, d.days)
  if (step == null) return null
  return { level: d.days <= 3 ? 'yellow' : 'info', kind: 'plan', key: `plan:${s.id}:${d.date}:${step}`, text: `${s.amount == null ? 'Termin' : 'Pozycja planowana'}: ${s.name} ${inDays(d.days)}${what}.` }
}

export function briefing(o: BriefingInput): BriefingItem[] {
  const f = o.fleet
  const zl = o.money ?? zlotych
  const items: BriefingItem[] = []
  if (!f.started) {
    items.push({ level: 'info', kind: 'start', key: 'start', text: 'Budżet jeszcze nie wystartował – kreator startu ustawi salda, pensję i warstwy budżetu.' })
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
    items.push({ level, kind: 'alarm', key: `alarm:${key}:${f.month}`, text: alarmText(a, o.label, zl), ...(a.kind === 'envelope-over' && a.ref ? { ref: a.ref } : {}) })
  }
  // The firewall switched off (AP-17, DW.12): a top-up of XTB today is not checked – said so, once per operation (a
  // return of the pool „Podatek” is the reserve's money: never the firewall's – with the reserve empty too, `tax`).
  if (o.firewallOff)
    for (const e of f.log)
      if (e.kind === 'trading' && e.amount < 0 && e.date === f.today && e.txId && !e.tax)
        items.push({ level: 'info', kind: 'alarm', key: `alarm:firewall:off:${e.txId}:${f.month}`, text: `Firewall wyłączony: dopłata do XTB ${zl(-e.amount)} bez sprawdzania bufora płynności i funduszu awaryjnego.` })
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
      text: `Opłata okresowa: ${c.name} ${days === 0 ? 'dziś' : `za ${days} ${days === 1 ? 'dzień' : 'dni'}`} – ${zl(amountIn(c, date.slice(0, 7)))}, w odkładce ${zl(tank)}.`
    })
  }
  // A fixed fee 3 days after its due without a payment (F1, D86) – once per due; an earlier month's until paid (D99 pkt 3).
  // One a payment written ahead pays on its day (T398) is no alert: Ładownia shows it planned. The bridge says a
  // container's dues in one line (UX-30 – `fee`), the notifications each due.
  const late = new Map(lateFees(o.cargo ?? []).map((g) => [g.containerId, g]))
  for (const s of o.cargo ?? []) {
    if (!overdue(s)) continue
    const text = `Stała opłata niezapłacona: ${s.name} ${zl(s.amount)} – termin ${dm(s.due)} minął, brak płatności.`
    const group = late.get(s.containerId)
    const line = group && group.dues.length > 1 ? `Stała opłata niezapłacona – ${lateFeeText(group, zl, f.today)}` : text
    items.push({ level: 'yellow', kind: 'cargo', key: `cargo:${s.containerId}:${s.due}`, text, fee: { containerId: s.containerId, line } })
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
      text: days == null ? `${imp.name}: jeszcze bez importu z banku (${MBANK_EXPORT_HINT}).` : `${imp.name}: ostatni import ${days} dni temu – zaimportuj nowy plik (${MBANK_EXPORT_HINT}).`
    })
  }
  // A new file of mBank in the downloads (F14): opened with one click.
  for (const file of o.bankFiles ?? []) items.push({ level: 'info', kind: 'import', key: `bankfile:${file.id}:${file.mtime}`, text: bankFileText(file), note: bankFilePlace(file) })
  if (o.confirmations)
    for (const a of o.confirmations) {
      if (!balanceDue(a.last, f.today)) continue
      const days = a.last ? daysBetween(a.last, f.today) : null
      items.push({
        level: 'info',
        kind: 'balances',
        key: `balances:${a.accountId}:${f.today}`,
        ...(a.last ? { since: a.last } : {}),
        text: days == null ? `${a.name}: potwierdź saldo z bankiem (raz w tygodniu).` : `${a.name}: saldo potwierdzone ${days} dni temu – sprawdź z bankiem.`
      })
    }
  else {
    const confirmed = o.lastConfirmation ? daysBetween(o.lastConfirmation, f.today) : null
    if (balanceDue(o.lastConfirmation, f.today))
      items.push({ level: 'info', kind: 'balances', key: `balances:${f.today}`, text: confirmed == null ? 'Potwierdź salda kont z bankiem (raz w tygodniu).' : `Salda potwierdzone ${confirmed} dni temu – sprawdź z bankiem.` })
  }
  if (f.loot.month && f.loot.amount > 0)
    items.push({ level: 'yellow', kind: 'loot', key: `loot:${f.loot.month}`, text: `Nadwyżka z poprzedniego miesiąca: ${zl(f.loot.amount)} – podział do 7. dnia, potem trafi do bufora płynności.` })
  for (const d of o.deliveries ?? []) {
    const item = deliveryItem(d, f.today, zl, againstFirewall(f.alarms, d))
    if (item) items.push(item)
  }
  if (o.ictjProblem) items.push({ level: 'info', kind: 'ictj', key: `ictj:folder:${f.today}`, text: `ICTTJ: ${o.ictjProblem}` })
  for (const l of f.loans) {
    if (!l.overdue || l.loan.closedAt) continue
    const taken = l.loan.direction === 'taken'
    items.push({
      level: 'yellow',
      kind: 'loan',
      // Each installment going late is a new reminder (the latest late one in the key).
      key: `loan:${l.loan.id}:${l.overdue.last}`,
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
      const assign = waiting ? `; zwrot ${zl(waiting)} czeka na przypisanie (Powiadomienia)` : ''
      items.push({ level: 'info', kind: 'house', key: `house:${m.memberId}:${m.since}`, text: `${memberName(m.memberId, o.members)}: do oddania ${zl(m.owed)} – ${oldest} z ${dm(m.since)} (${days} dni)${through}${assign}.` })
    }
  }
  if (o.mission) items.push({ level: 'info', kind: 'mission', key: `mission:${o.mission.week}`, text: `Misja tygodnia – ${o.mission.title}: ${o.mission.text}` })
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
    items.push({ level: 'info', kind: 'end', key: `end:${c.id}:${date}`, text: `Koniec stałej opłaty: ${c.name} – ostatnia płatność ${dm(date)}, potem stałe koszty niższe o ${zl(monthly)}/mies.` })
  }
  // The cargo hold's watch (F9, F23): a new price, a container gone quiet, a fee new in the history.
  for (const p of o.watch?.prices ?? []) {
    const c = o.containers.find((x) => x.id === p.containerId)
    if (!c) continue
    items.push({ level: 'info', kind: 'price', key: p.key, text: `Stała opłata ${p.to > p.from ? 'wyższa' : 'niższa'} niż zapisana – ${priceText(p, c, zl)}. Zaktualizować?` })
  }
  for (const d of o.watch?.dead ?? []) items.push({ level: 'info', kind: 'dead', key: d.key, text: `Stała opłata bez płatności – ${deadText(d)} Zrezygnować ze stałej opłaty?` })
  for (const r of o.watch?.fresh ?? [])
    items.push({
      level: 'info',
      kind: 'recurring',
      key: `recurring:${r.key}:${f.month}`,
      text: `Nowa opłata w historii: ${r.label} ${cycleText(r)} – ${zl(r.amount)}${r.variable ? ' (kwota zmienna – szacunek z roku)' : ''}. Dodać do stałych kosztów?`
    })
  // The radar of anomalies (F31): a recent unknown signal – a possible double charge first.
  for (const a of o.anomalies ?? []) {
    if (daysBetween(a.date, f.today) > ANOMALY_BRIEFING_DAYS) continue
    items.push({ level: a.kind === 'double' ? 'yellow' : 'info', kind: 'anomaly', key: `anomaly:${a.key}`, text: `Nietypowa operacja – ${anomalyText(a, zl)}`, ...(a.categoryId ? { ref: a.categoryId } : {}) })
  }
  // A return not come by its day (F34): said every day until it comes or is closed.
  for (const r of o.returns ?? []) if (r.state === 'late') items.push({ level: 'yellow', kind: 'return', key: `return:${r.tx.id}:${r.until}`, text: lateReturnText(r, zl), since: r.until })
  // An account short before a payment (F26): the money is on another account.
  for (const a of o.accounts ?? []) {
    if (!a.short) continue
    const from = a.source ? ` – przelej z konta ${a.source.name}` : ''
    items.push({ level: 'yellow', kind: 'account', key: `account:${a.accountId}:${a.short.date}`, text: `Na koncie ${a.name} zabraknie ${zl(a.short.amount)} na płatność ${dm(a.short.date)} (${a.short.cause})${from}.` })
  }
  return items
}

/** A matter older than this many days is only in Meldunki (AP-16, MO sp. 1): the inbox lists it until it is done. */
export const BRIEFING_OLD_DAYS = 30
/** The briefing's lines shown at once (AP-16): the alarms, then the day's matters; the rest folds – a red one never. */
export const BRIEFING_SHOWN = 8

/**
 * The lines of information asking for something today (AP-16): the start, an import, a balance, the mission, a payout
 * waiting, ICTTJ's folder, the firewall switched off. Each other one – a look ahead, the hold's watch, a signal – folds.
 */
const DAY_KINDS: ReadonlySet<BriefingItem['kind']> = new Set<BriefingItem['kind']>(['start', 'import', 'balances', 'mission', 'dock', 'ictj', 'alarm', 'loot'])

/** Where a line stands (AP-16): the alarms (red, then yellow), the day's matters, the rest folded. */
export type BriefingTier = 'alarm' | 'day' | 'rest'

export interface BriefingRow extends BriefingItem {
  tier: BriefingTier
  /** The same matter's other lines, said under it (an unknown signal of an envelope over its limit – MO sp. 2). */
  also: string[]
}

export interface BriefingView {
  /** Shown at once. */
  shown: BriefingRow[]
  /** Folded: „Pokaż wszystkie (N)”. */
  rest: BriefingRow[]
  /** The matters older than `BRIEFING_OLD_DAYS` – only in Meldunki. */
  older: number
}

const LEVEL_RANK: Record<BriefingItem['level'], number> = { red: 0, yellow: 1, info: 2 }
const TIER_RANK: Record<BriefingTier, number> = { alarm: 0, day: 1, rest: 2 }

/**
 * The briefing in its order (AP-16, MO sp. 1, 2): the alarms first – red, then yellow – then the day's matters, the rest
 * folded; one line per matter (an unknown signal of a category whose envelope is over its limit is said with that alarm,
 * a container's overdue dues in one line – UX-30);
 * a matter the inbox lists, older than 30 days, only there. Within a tier and a level – the briefing's order. Pure; the
 * bridge, its detached panel, the reports and the spoken briefing use it – the notifications keep every line (own keys).
 */
export function arrangeBriefing(items: readonly BriefingItem[], today: string): BriefingView {
  let older = 0
  const rows: BriefingRow[] = []
  const byRef = new Map<string, BriefingRow>()
  // A container's overdue dues (UX-30): one line – its oldest due's place, the line of them all.
  const fees = new Set<string>()
  for (const i of items) {
    if (i.since && daysBetween(i.since, today) > BRIEFING_OLD_DAYS) {
      older++
      continue
    }
    if (i.fee) {
      if (fees.has(i.fee.containerId)) continue
      fees.add(i.fee.containerId)
    }
    const row: BriefingRow = { ...i, ...(i.fee ? { text: i.fee.line } : {}), tier: 'rest', also: i.note ? [i.note] : [] }
    if (i.kind === 'alarm' && i.ref && !byRef.has(i.ref)) byRef.set(i.ref, row)
    rows.push(row)
  }
  const merged: BriefingRow[] = []
  for (const r of rows) {
    const host = r.kind === 'anomaly' && r.ref ? byRef.get(r.ref) : undefined
    if (!host) {
      merged.push(r)
      continue
    }
    host.also.push(r.text)
    if (LEVEL_RANK[r.level] < LEVEL_RANK[host.level]) host.level = r.level
  }
  for (const r of merged) r.tier = r.level !== 'info' ? 'alarm' : DAY_KINDS.has(r.kind) ? 'day' : 'rest'
  // A stable sort: the briefing's order within a tier and a level.
  const ordered = merged
    .map((r, n) => ({ r, n }))
    .sort((a, b) => TIER_RANK[a.r.tier] - TIER_RANK[b.r.tier] || LEVEL_RANK[a.r.level] - LEVEL_RANK[b.r.level] || a.n - b.n)
    .map((x) => x.r)
  const cut = Math.max(BRIEFING_SHOWN, ordered.filter((r) => r.level === 'red').length)
  const shown: BriefingRow[] = []
  const rest: BriefingRow[] = []
  for (const r of ordered) (r.tier !== 'rest' && shown.length < cut ? shown : rest).push(r)
  return { shown, rest, older }
}

/** The most important line of the briefing (AP-16, T214): the first alarm – none, when nothing is red or yellow. */
export const topAlarm = (view: BriefingView): BriefingRow | null => (view.shown[0]?.tier === 'alarm' ? view.shown[0] : null)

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
  view: BriefingView
  /** The amounts hidden (Ctrl+$): said „kwota ukryta”, never left out (MO sp. 7). */
  hidden: boolean
  /** The hidden amount's mask in the texts. */
  mask: string
}

/**
 * The spoken briefing (AP-16, MO sp. 1, T214): a short one – the energy, the Daily Bias, the most important alarm and how
 * many more matters wait on the bridge; never every line (15 of them took about a minute and a half).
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
  const top = topAlarm(o.view)
  parts.push(top ? `Najważniejsze: ${spokenText(top.text, o.mask)}` : 'Bez ostrzeżeń.')
  const more = o.view.shown.length + o.view.rest.length - (top ? 1 : 0)
  if (more > 0) parts.push(`Na Pulpicie ${top ? 'jeszcze ' : ''}${more} ${plural(more, 'sprawa', 'sprawy', 'spraw')}.`)
  return parts.join(' ')
}
