/**
 * „Do zrobienia” (W1): the one list of matters – Pulpit's card, the whole screen, the counter in the menu and on the phone,
 * the detached window, the reports and the spoken briefing all read this one. It joins the briefing's lines (`briefing` –
 * the engine's alarms, the reminders; the notifications read those) with the data's reports (`inboxItems`); each matter
 * once, in one row with everything about it. Three groups:
 * - 'todo' – something to do; only these are counted;
 * - 'warn' – a warning of the budget's state (an envelope over its limit): on the list, never in the counter;
 * - 'info' – „Do wiadomości”: what is only announced (a fee in 12 days, a payout waiting for the bank's file).
 * No rule of its own about when a matter begins or ends: the thresholds are the briefing's and the reports'. Pure.
 */
import { dm, formatPln } from '../format'
import type { Transaction } from '../schema/records'
import { signalsOf } from './anomalies'
import { briefing, lateFees, type BriefingInput, type BriefingItem, type MatterWords } from './briefing'
import { feesToPay, type FeeToPay } from './cargoStatus'
import { coverSources } from './cover'
import { deliveryDay, splitOf, splitText, surePair, type DockSplit } from './dock'
import { energyAfterLimit, type Alarm } from './fleet'
import { memberName } from './household'
import { inboxItems, type InboxInput, type InboxItem, type InboxKind } from './inbox'

/** What a matter is about – its place on the list, its buttons and where it leads. */
export type MatterKind = InboxKind | 'alarm' | 'correction' | 'loan' | 'plan' | 'account' | 'ictj' | 'import' | 'balances' | 'recurring' | 'asteroid' | 'pit38' | 'end' | 'mission'

/** Money moved to an envelope over its limit from the one `coverSources` puts first. */
export interface MatterCover {
  to: string
  toName: string
  from: string
  fromName: string
  amount: number
}

/** One row. Plain data: the detached window gets it as it is. */
export interface Matter extends MatterWords {
  /** Unique on the list and the same from day to day while the matter lasts. */
  key: string
  kind: MatterKind
  group: 'todo' | 'warn' | 'info'
  level: 'red' | 'yellow' | 'info'
  /** More lines under the row (the copy of a possible duplicate, the signals told with a purchase). */
  also: string[]
  /** The matter as whole sentences: the tooltip, the reports, the spoken briefing. */
  said: string
  /** What it is about (`BriefingItem.ref`, `InboxItem.ref`). */
  ref?: string
  alarm?: Alarm['kind']
  /** 'plan' – its day; „Do wiadomości” – the day it comes. */
  day?: string
  /** 'fees': the latest due „Zapłacone poza budżetem” settles, the watch's question told here, what closes the dues. */
  due?: string
  quiet?: boolean
  pay?: FeeToPay
  /** 'cargo': the new price; none – a fee gone quiet. */
  price?: number
  /** 'dock': how the engine split a sure pair's money – „Podziel” confirms it at once; none – the window. */
  split?: DockSplit
  /** 'alarm' of an envelope: the first envelope to cover it from. */
  cover?: MatterCover
  /** 'anomalies': the signals one „To w porządku” answers. */
  signals?: string[]
  /** 'loan': an installment of a loan taken. */
  taken?: boolean
  /** 'account': the account the money can be moved from. */
  source?: string
  /** 'corrections': the alarm of the same correction is told here – „Wyjaśniona” answers both. */
  explains?: boolean
  /** 'duplicates': looked at in the panel of duplicates first, nothing is merged from the row. */
  check?: boolean
  /** Decided on another device (`MattersInput.elsewhere`): the row says it and leads nowhere. */
  elsewhere?: boolean
}

export interface Matters {
  /** The matters to do and the warnings, in their order. */
  rows: Matter[]
  /** „Do wiadomości”, the nearest first. */
  info: Matter[]
  /** The matters to do: the counter everywhere. */
  count: number
}

export interface MattersInput extends BriefingInput, Pick<InboxInput, 'topUps' | 'conflicts' | 'problems' | 'uncategorized' | 'duplicates' | 'pairs' | 'corrections' | 'transfers' | 'returned' | 'advances' | 'ghosts'> {
  /**
   * The budget started by the wizard (`inboxStarted`): the tasks of the data itself (without a category, duplicates…) wait
   * for it (AP-25); the folder's and what the briefing says with the engine started are listed before it too.
   */
  started: boolean
  accountName: (id: string) => string
  transactions: readonly Transaction[]
  /** The account of an operation (a correction's row says it). */
  accountOf?: (transactionId: string) => string | undefined
  /** A payee said in the import not to be a fee's („Nie” – `feePayeeKey`): its expense is not proposed as the payment. */
  feeRefused?: (containerId: string, payee: string) => boolean
  /** Matters told elsewhere now, by their keys (a card of Pulpit with the same questions): neither listed nor counted. */
  hidden?: ReadonlySet<string>
  /**
   * The kinds this device cannot decide (the phone: the folder's conflicts, a split while it does not read ICTTJ's folder):
   * announced with „na komputerze”, without buttons, never counted – a red one stays among the rows as a warning.
   */
  elsewhere?: ReadonlySet<MatterKind>
}

/** The data's reports the briefing has no line of: they wait for the budget's start by the wizard (AP-25). */
const FROM_START: ReadonlySet<InboxKind> = new Set<InboxKind>(['firewall', 'uncategorized', 'duplicates', 'returned', 'transfers', 'corrections', 'repayments', 'advances'])

/** The briefing's lines the data's reports have too, with their answers: told by those. */
const REPORTED: ReadonlySet<BriefingItem['kind']> = new Set<BriefingItem['kind']>(['start', 'loot', 'cargo', 'house', 'price', 'dead', 'anomaly', 'return'])

/** What is only announced, whatever its level. */
const ANNOUNCED: ReadonlySet<MatterKind> = new Set<MatterKind>(['asteroid', 'pit38', 'end', 'mission'])

/** The order within a level: a deadline first, then the data's health, then what can wait a day. */
const ORDER: readonly MatterKind[] = [
  'firewall',
  'fees',
  'loan',
  'plan',
  'dock',
  'loot',
  'account',
  'correction',
  'returns',
  'folder',
  'ictj',
  'import',
  'balances',
  'uncategorized',
  'duplicates',
  'returned',
  'transfers',
  'corrections',
  'cargo',
  'recurring',
  'anomalies',
  'repayments',
  'advances',
  'refunds',
  'alarm'
]

const LEVEL: Record<Matter['level'], number> = { red: 0, yellow: 1, info: 2 }

/** The reports that cannot wait: a deadline gone by or coming, money counted against a rule. */
const REPORT_LEVEL: Partial<Record<InboxKind, Matter['level']>> = { firewall: 'red', dock: 'yellow', loot: 'yellow', fees: 'yellow', folder: 'yellow', returns: 'yellow' }

const zlotych = (g: number) => `${formatPln(g)} zł`

export function matters(o: MattersInput): Matters {
  const f = o.fleet
  const zl = o.money ?? zlotych
  const alarmed = new Set(f.alarms.flatMap((a) => (a.kind === 'envelope-over' && a.ref ? [a.ref] : [])))
  const signals = signalsOf(o.anomalies ?? [], { today: f.today, envelopes: f.envelopes, alarmed })
  const reports = inboxItems({
    today: f.today,
    started: f.started,
    deliveries: o.deliveries ?? [],
    alarms: f.alarms,
    topUps: o.topUps,
    conflicts: o.conflicts,
    problems: o.problems,
    uncategorized: o.uncategorized,
    duplicates: o.duplicates,
    pairs: o.pairs,
    members: f.receivables.members,
    memberName: (id) => memberName(id, o.members),
    loot: f.loot,
    corrections: o.corrections,
    accountName: o.accountName,
    money: o.money,
    transfers: o.transfers,
    signals,
    returns: o.returns,
    returned: o.returned,
    advances: o.advances,
    ghosts: o.ghosts,
    fees: o.cargo,
    cargo: { prices: o.watch?.prices ?? [], dead: o.watch?.dead ?? [], containers: o.containers }
  }).filter((r) => o.started || !FROM_START.has(r.kind))
  const late = lateFees(o.cargo ?? [])
  const pay = feesToPay(late, { containers: o.containers, transactions: o.transactions, today: f.today, start: f.start, refused: o.feeRefused })

  const rows: Matter[] = []
  const byReport = new Map<string, Matter>()
  for (const r of reports) {
    const m = reportRow(r, o, zl, pay)
    const signal = r.kind === 'anomalies' ? signals.find((s) => s.key === r.ref) : undefined
    if (signal) {
      m.signals = [signal.key, ...signal.also.map((a) => a.key)]
      if (signal.kind === 'double') m.level = 'yellow'
    }
    rows.push(m)
    byReport.set(`${r.kind}:${r.ref ?? ''}`, m)
  }
  // The operation of a delivery waiting for its split: its alarm goes with it.
  const docked = new Map((o.deliveries ?? []).flatMap((d) => (d.state === 'pending' && d.transaction ? [[d.transaction.id, d.key] as const] : [])))
  for (const i of briefing(o)) {
    // A delivery to split is told by its report (the same key).
    if (REPORTED.has(i.kind) || byReport.has(i.key)) {
      // The briefing's sentence of a debt says more: whom the money comes through, what waits to be assigned (D81, D91).
      const debt = i.kind === 'house' ? byReport.get(`refunds:${i.ref}`) : undefined
      if (debt) debt.said = i.text
      continue
    }
    // A top-up of XTB against the firewall waiting for its confirmation (its own report, or the delivery's): one red row.
    const told = i.alarm === 'firewall' ? (byReport.get(`firewall:${i.ref}`) ?? byReport.get(`dock:${docked.get(i.ref ?? '')}`)) : undefined
    if (told) {
      told.level = 'red'
      continue
    }
    // A correction which looks repeated: „Wyjaśniona” in its report answers the alarm too.
    const repeated = i.alarm === 'correction' ? byReport.get(`corrections:${i.ref}`) : undefined
    if (repeated) {
      repeated.explains = true
      repeated.level = 'yellow'
      continue
    }
    rows.push(briefingRow(i, o, zl))
  }
  const listed = rows
    .filter((m) => !o.hidden?.has(m.key))
    .map((m): Matter => (o.elsewhere?.has(m.kind) ? { ...m, group: m.level === 'red' ? 'warn' : 'info', detail: [m.detail, 'na komputerze'].filter(Boolean).join(', '), elsewhere: true } : m))
    .map((m, n) => ({ m, n }))
    .sort((a, b) => LEVEL[a.m.level] - LEVEL[b.m.level] || Number(a.m.group === 'warn') - Number(b.m.group === 'warn') || ORDER.indexOf(a.m.kind) - ORDER.indexOf(b.m.kind) || a.n - b.n)
    .map((x) => x.m)
  return {
    rows: listed.filter((m) => m.group !== 'info'),
    // The nearest first – what has no day of its own (a payout waiting for the bank's file) before them.
    info: listed.filter((m) => m.group === 'info').sort((a, b) => (a.day ?? '').localeCompare(b.day ?? '')),
    count: listed.filter((m) => m.group === 'todo').length
  }
}

/** A row of the data's report, with what its buttons need. */
function reportRow(r: InboxItem, o: MattersInput, zl: (grosze: number) => string, pay: ReadonlyMap<string, FeeToPay>): Matter {
  const { text, also = [], ...rest } = r
  const m: Matter = { ...rest, group: 'todo', level: REPORT_LEVEL[r.kind] ?? 'info', also, said: text }
  if (r.kind === 'fees' && r.ref) {
    const p = pay.get(r.ref)
    if (p) m.pay = p
    // The money may be in the budget already, under another name: the row says which expense it would link.
    if (p?.found.length) m.also = p.found.map((x) => `w budżecie jest ${x.name}, ${dm(x.date)}, ta sama kwota`)
  }
  if (r.kind === 'refunds') {
    const via = o.members?.find((x) => x.id === r.ref)?.via
    if (via) m.also = [`przekazuje przez: ${memberName(via, o.members)}`]
  }
  if (r.kind === 'dock') {
    const d = o.deliveries?.find((x) => x.key === r.ref)
    const moves = d && surePair(d) ? o.fleet.log.findLast((e) => e.txId === d.transaction!.id)?.moves : undefined
    if (d && moves) {
      const split = splitOf(moves, d.transaction!.amount)
      // A split the engine cannot tell whole (an operation it does not count) is the window's.
      if (split.shields >= 0 && Object.keys(moves).length) {
        m.split = split
        m.detail = `${dm(deliveryDay(d))}: ${splitText(split, (id) => o.fleet.goals.find((g) => g.id === id)?.name ?? 'cel', zl)}`
      }
    }
  }
  return m
}

/** A line of the briefing: a reminder with something to do, a warning of the budget's state, or an announcement. */
function briefingRow(i: BriefingItem, o: MattersInput, zl: (grosze: number) => string): Matter {
  const { text, note, ahead, kind, ...rest } = i
  const row = { ...rest, also: note ? [note] : [], said: text }
  if (i.alarm === 'correction') {
    const account = o.accountOf?.(i.ref ?? '')
    return { ...row, kind: 'correction', group: 'todo', ...(account ? { detail: `${o.accountName(account)}, ${i.detail}` } : {}) }
  }
  if (kind === 'alarm') {
    // „Firewall wyłączony”: said for the day, nothing to answer.
    const m: Matter = { ...row, kind: 'alarm', group: i.alarm ? 'warn' : 'info' }
    return i.alarm === 'envelope-over' && i.ref ? envelopeRow(m, i.ref, o, zl) : m
  }
  const announced = ANNOUNCED.has(kind as MatterKind) || !!ahead || (kind === 'dock' && i.level === 'info') || (kind === 'ictj' && i.key !== `ictj:folder:${o.fleet.today}`)
  // A docked payout whose entry changed in ICTTJ is put right there: a warning, never one of the matters done here.
  return { ...row, kind: kind as MatterKind, group: announced ? 'info' : kind === 'dock' ? 'warn' : 'todo' }
}

/** An envelope over its limit: the first envelope with a reserve (`coverSources`) and what the cover does to today's amount. */
function envelopeRow(m: Matter, to: string, o: MattersInput, zl: (grosze: number) => string): Matter {
  const target = o.fleet.envelopes.find((e) => e.categoryId === to)
  const from = coverSources(o.fleet.envelopes, to)[0]
  if (!target) return m
  if (!from) return { ...m, detail: 'żadna koperta nie ma zapasu w tym miesiącu' }
  const over = target.spent - target.limit
  const amount = Math.min(over, from.left)
  const energy = energyAfterLimit(o.fleet, (from.kind === 'daily' ? -amount : 0) + (target.kind === 'daily' ? amount : 0))
  const today = energy ? (energy.after === energy.before ? `Na dziś bez zmian: ${zl(energy.before)}` : `Na dziś: ${zl(energy.before)} → ${zl(energy.after)}`) : ''
  const part = amount < over ? `zapas ${o.label(from.categoryId)} pokryje ${zl(amount)}` : ''
  return { ...m, detail: [part, today].filter(Boolean).join(', ') || m.detail, cover: { to, toName: o.label(to), from: from.categoryId, fromName: o.label(from.categoryId), amount } }
}

/** The rows of Pulpit's card on a computer and on the phone; the rest are behind „Pokaż wszystkie (N)”. */
export const CARD_ROWS = 8
export const CARD_ROWS_PHONE = 5

/**
 * What Pulpit's card shows: the first rows of the list – every red one, whatever their number – and „Do wiadomości” in
 * the places left; what comes within 3 days always. `more` – something stays only on the whole list.
 */
export function cardOf(m: Pick<Matters, 'rows' | 'info'>, places: number): { rows: Matter[]; info: Matter[]; more: boolean } {
  const rows = m.rows.slice(0, Math.max(places, m.rows.filter((r) => r.level === 'red').length))
  let left = rows.length < m.rows.length ? 0 : places - rows.length
  const info = m.info.filter((r) => {
    const fits = left > 0
    if (fits) left--
    return fits || r.level !== 'info'
  })
  return { rows, info, more: rows.length < m.rows.length || info.length < m.info.length }
}

/** The most important matter (AP-16, T214): the first row – none, when nothing on the list is red or yellow. */
export const topMatter = (m: Pick<Matters, 'rows'>): Matter | null => (m.rows[0] && m.rows[0].level !== 'info' ? m.rows[0] : null)

/** What the spoken briefing says of the list: the top matter's sentence and how many more there are to do. */
export function spokenMatters(m: Matters): { top: string | null; more: number } {
  const top = topMatter(m)
  return { top: top?.said ?? null, more: m.count - (top?.group === 'todo' ? 1 : 0) }
}
