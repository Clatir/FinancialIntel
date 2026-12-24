/**
 * „Jak ostatnio” for the loot split (A1, D167): the last decision's SHARES of its loot applied to this month's – a pure
 * function, the decision itself is saved as every other (`lootDecision`), its meaning in the engine unchanged. What a goal
 * or an envelope cannot take goes to the shields, said in `notes`; the shields under their minimum take the whole.
 */
import type { MonthPlan } from '../schema'
import { sum } from './operations'

/** What a decision is made of (`decideLoot`): the rest goes to the shields. */
export interface LootSplitChoice {
  nextMonth: number
  goals: Record<string, number>
  envelopes: Record<string, number>
}

/** A share of the loot: `num / den`; `exact` – said as such („połowa”, „41%”), otherwise about („ok. 41%”). */
interface Share {
  num: number
  den: number
  exact: boolean
}

export interface LootPart {
  to: 'goal' | 'envelope' | 'next'
  /** The goal's or the envelope's (category) id; '' for the next month. */
  id: string
  amount: number
  share: Share
  /** It takes less than its share: what the goal lacks, what the envelope has left. */
  capped: boolean
}

export type LootNote =
  | { why: 'below-min'; min: number }
  | { why: 'goal-gone'; id: string }
  | { why: 'goal-full'; id: string }
  | { why: 'goal-short'; id: string; lacks: number }
  | { why: 'envelope-empty'; id: string }
  | { why: 'envelope-short'; id: string; left: number }

export interface LootAgain {
  /** The month of the decision the shares come from. */
  month: string
  choice: LootSplitChoice
  /** The parts that take something, in the engine's order (goals by priority, envelopes, the next month). */
  parts: LootPart[]
  shields: number
  notes: LootNote[]
}

export interface LootAgainInput {
  month: string
  loot: number
  plans: readonly Pick<MonthPlan, 'month' | 'loot'>[]
  shields: { amount: number; min: number | null }
  goals: ReadonlyArray<{ id: string; amount: number; target: number; priority: number; takes: boolean }>
  /** The planned envelopes of `month` with what each has left (`Debriefing.envelopes`' `gap`). */
  envelopes: ReadonlyArray<{ categoryId: string; gap: number }>
}

/** The last decision before `month` that split anything. */
export function lastLoot(plans: LootAgainInput['plans'], month: string): { month: string; loot: NonNullable<MonthPlan['loot']>; total: number } | null {
  let last: { month: string; loot: NonNullable<MonthPlan['loot']>; total: number } | null = null
  for (const p of plans) {
    if (!p.loot || p.month >= month || (last && p.month <= last.month)) continue
    const total = p.loot.shields + p.loot.nextMonth + sum(Object.values(p.loot.goals)) + sum(Object.values(p.loot.envelopes ?? {}))
    if (total > 0) last = { month: p.month, loot: p.loot, total }
  }
  return last
}

/** Below it a grosz is too big a part of the whole to read a simple share from the amounts. */
const SNAP_FROM = 10_00

/** `amount` of `total` as a share – a simple one when a grosz of rounding away from it (a half stays a half every month). */
function shareOf(amount: number, total: number): Share {
  if (total >= SNAP_FROM)
    for (const den of [1, 2, 3, 4, 100]) {
      const num = Math.round((amount * den) / total)
      if (num > 0 && num <= den && Math.abs(amount * den - num * total) <= den) return { num, den, exact: true }
    }
  return { num: amount, den: total, exact: false }
}

/** `share` of `loot` rounded down (whole numbers beyond 2^53 on the way). */
const applied = (share: Share, loot: number): number => Number((BigInt(loot) * BigInt(share.num)) / BigInt(share.den))

/** null = no decision before (or nothing to split). */
export function lootAgain(o: LootAgainInput): LootAgain | null {
  const last = lastLoot(o.plans, o.month)
  if (!last || o.loot <= 0) return null
  const goals = new Map(o.goals.map((g) => [g.id, g]))
  const left = new Map(o.envelopes.map((e) => [e.categoryId, Math.max(0, e.gap)]))
  const order = (id: string) => goals.get(id)?.priority ?? Infinity
  const wanted: Array<Pick<LootPart, 'to' | 'id' | 'share'>> = [
    ...Object.entries(last.loot.goals)
      .sort(([a], [b]) => order(a) - order(b) || a.localeCompare(b))
      .map(([id, v]) => ({ to: 'goal' as const, id, v })),
    ...Object.entries(last.loot.envelopes ?? {})
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([id, v]) => ({ to: 'envelope' as const, id, v })),
    { to: 'next' as const, id: '', v: last.loot.nextMonth }
  ]
    .filter((w) => w.v > 0)
    .map(({ to, id, v }) => ({ to, id, share: shareOf(v, last.total) }))
  const toShields = (notes: LootNote[]): LootAgain => ({ month: last.month, choice: { nextMonth: 0, goals: {}, envelopes: {} }, parts: [], shields: o.loot, notes })
  if (!wanted.length) return toShields([])
  if (o.shields.min != null && o.shields.amount < o.shields.min) return toShields([{ why: 'below-min', min: o.shields.min }])

  const notes: LootNote[] = []
  const parts: LootPart[] = []
  let given = 0
  for (const w of wanted) {
    const amount = Math.min(o.loot - given, applied(w.share, o.loot))
    given += amount
    if (amount <= 0) continue
    let most = Infinity
    if (w.to === 'goal') {
      const g = goals.get(w.id)
      // A goal archived or not taking money today (B13); one without a price takes everything (N46).
      if (!g?.takes) {
        notes.push({ why: 'goal-gone', id: w.id })
        continue
      }
      most = Math.max(0, roomOf(g))
      if (most <= 0) {
        notes.push({ why: 'goal-full', id: w.id })
        continue
      }
      if (most < amount) notes.push({ why: 'goal-short', id: w.id, lacks: most })
    }
    if (w.to === 'envelope') {
      most = left.get(w.id) ?? 0
      if (most <= 0) {
        notes.push({ why: 'envelope-empty', id: w.id })
        continue
      }
      if (most < amount) notes.push({ why: 'envelope-short', id: w.id, left: most })
    }
    parts.push({ ...w, amount: Math.min(amount, most), capped: most < amount })
  }
  // The grosze of the rounding: the shields' – unless the last decision gave them nothing (then the last part's).
  const grosze = last.loot.shields > 0 ? 0 : o.loot - given
  const room = (p: LootPart) => (p.to === 'goal' ? roomOf(goals.get(p.id)!) : p.to === 'envelope' ? left.get(p.id)! : Infinity)
  const taker = grosze > 0 ? [...parts].reverse().find((p) => room(p) >= p.amount + grosze) : undefined
  if (taker) taker.amount += grosze

  const choice: LootSplitChoice = { nextMonth: 0, goals: {}, envelopes: {} }
  for (const p of parts) {
    if (p.to === 'goal') choice.goals[p.id] = p.amount
    else if (p.to === 'envelope') choice.envelopes[p.id] = p.amount
    else choice.nextMonth = p.amount
  }
  return { month: last.month, choice, parts, shields: o.loot - sum(parts.map((p) => p.amount)), notes }
}

/** What a goal still lacks. */
const roomOf = (g: { amount: number; target: number }): number => (g.target > 0 ? g.target - g.amount : Infinity)

const WORDS: Record<string, string> = { '1/1': 'całość', '1/2': 'połowa', '1/3': 'jedna trzecia', '2/3': 'dwie trzecie', '1/4': 'jedna czwarta', '3/4': 'trzy czwarte' }

function shareText({ num, den, exact }: Share): string {
  const word = WORDS[`${num}/${den}`]
  if (exact) return word ?? `${num}%`
  const pct = Math.round((num / den) * 100)
  return pct < 1 ? 'mniej niż 1%' : pct > 99 ? 'prawie całość' : `ok. ${pct}%`
}

/** Names for the texts: a goal's (null – its record is gone) and an envelope's. */
export interface LootNames {
  goal: (id: string) => string | null
  envelope: (id: string) => string
}

/** „połowa na Rower, reszta do bufora” – what will be saved, in the engine's order. */
export function lootAgainText(a: Pick<LootAgain, 'parts' | 'shields'>, names: LootNames): string {
  if (!a.parts.length) return 'całość do bufora'
  const said = a.parts.map((p) => {
    if (p.to === 'next') return `${shareText(p.share)} na następny miesiąc`
    if (p.to === 'goal') return p.capped ? `${names.goal(p.id) ?? 'cel'} do pełna` : `${shareText(p.share)} na ${names.goal(p.id) ?? 'cel'}`
    return p.capped ? `cały zapas koperty ${names.envelope(p.id)}` : `${shareText(p.share)} zostaje w kopercie ${names.envelope(p.id)}`
  })
  return [...said, ...(a.shields > 0 ? ['reszta do bufora'] : [])].join(', ')
}

/** Why the split differs from the last one – a sentence each. */
export function lootNoteText(n: LootNote, names: LootNames, money: (grosze: number) => string): string {
  switch (n.why) {
    case 'below-min':
      return `Bufor jest poniżej minimum ${money(n.min)} – całość trafi do bufora.`
    case 'goal-gone': {
      const name = names.goal(n.id)
      return name == null ? 'Celu z ostatniego podziału już nie ma – jego część trafi do bufora.' : `Cel ${name} nie przyjmuje teraz pieniędzy – jego część trafi do bufora.`
    }
    case 'goal-full':
      return `Cel ${names.goal(n.id) ?? ''} jest pełny – jego część trafi do bufora.`
    case 'goal-short':
      return `Celowi ${names.goal(n.id) ?? ''} brakuje tylko ${money(n.lacks)} – reszta jego części trafi do bufora.`
    case 'envelope-empty':
      return `W kopercie ${names.envelope(n.id)} nic nie zostało – jej część trafi do bufora.`
    case 'envelope-short':
      return `W kopercie ${names.envelope(n.id)} zostało tylko ${money(n.left)} – reszta jej części trafi do bufora.`
  }
}
