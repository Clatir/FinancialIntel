/**
 * The short list of an open file (W3, D167): what waits for the user – one row per shop – and what the import recognized
 * by itself. Read from the plan and the choices made so far; nothing here writes. An item decided stays on the list (its
 * way back beside it), so a row never slides under the pointer. Pure: no store, no screen.
 */
import type { PayeeAsk } from '@shared/import/feePayee'
import { categoryOfJoined, joins, rowDecision, type Choice, type ImportChoices, type ImportGroup, type ImportPlan, type NewRow, type RowPlan } from '@shared/import/reconcile'
import { previewCounts } from './counts'

export type MergeRow = Extract<RowPlan, { status: 'merge' }>
export type MaybeRow = Extract<RowPlan, { status: 'maybe' }>

export type TodoItem = { id: string; settled: boolean } & (
  | /** A payment that may be a fixed fee's of a payee not known yet (`payeeAsks`). */
  { kind: 'fee'; ask: PayeeAsk; rows: readonly NewRow[] }
  | /** An entry typed by hand maybe the same as the row (`ask`, `loose` of the plan): „To samo” / „Zostaw obie”; `lacks` – what goes in has no category. */
  { kind: 'same'; p: MergeRow; lacks: boolean }
  | /** A screenshot's row maybe in the budget already (T810). */
  { kind: 'maybe'; p: MaybeRow }
  | /** A shop, a sender nobody decided about yet – with a member's money its rest too; `rows` – less than the group has (the others are a fee's question). */
  { kind: 'group'; g: ImportGroup; rows: readonly NewRow[] }
  | /** Others' rest in „w tym za” of a member's transfer (D102): answered at its lines, in the details. */
  { kind: 'surplus'; g: ImportGroup }
  | /** Entries typed by hand without a category, joined with rows that give none either (T995). */
  { kind: 'joined'; group: string; label: string; rows: readonly MergeRow[] }
)

export interface Recognized {
  /** Operations saved without a question. */
  count: number
  groups: Array<{ g: ImportGroup; rows: readonly NewRow[] }>
  /** Entries typed by hand with their rows, joined – or taken apart by the user. */
  joined: MergeRow[]
  /** What else is written: the rest of `count` (`apart` – the other sides of transfers taken as operations of their own). */
  other: { sides: number; apart: number; settled: number; moved: number; copies: number; removed: number }
}

export interface Todo {
  items: TodoItem[]
  /** Items still waiting. */
  open: number
  recognized: Recognized
}

export interface TodoInput {
  plan: ImportPlan
  choices: ImportChoices
  groups: readonly ImportGroup[]
  asks: readonly PayeeAsk[]
  /** The rest of a member's money nobody answered about, by the group (`restsAsked`). */
  rests: ReadonlyMap<string, number>
  /** The groups whose lines „w tym za” wait for an answer (`surplusAsked`). */
  surplus: ReadonlySet<string>
}

/** Does a decision leave nothing to ask: any but an expense of my own without a category? */
export const decides = (c: Choice | undefined): boolean => !!c && !(c.kind === 'expense' && !c.categoryId && !c.refundable)

export function todoOf({ plan, choices, groups, asks, rests, surplus }: TodoInput): Todo {
  const themeOf = new Map(groups.map((g) => [g.group, g.theme]))
  const left = (rows: readonly NewRow[]) => rows.every((p) => choices.skip[p.key])
  const fees: TodoItem[] = []
  const doubts: TodoItem[] = []
  const shops: TodoItem[] = []
  const recognized: Recognized['groups'] = []

  const byKey = new Map(groups.flatMap((g) => g.rows.map((p) => [p.key, p] as const)))
  // The rows a fee's question is about: no shop's row beside it until „Nie”.
  const asked = new Set<string>()
  for (const ask of asks) {
    const rows = ask.keys.flatMap((k) => byKey.get(k) ?? [])
    if (!rows.length) continue
    const answer = choices.fees?.[ask.id]
    fees.push({ kind: 'fee', id: ask.id, ask, rows, settled: answer !== undefined || left(rows) })
    if (answer !== false) for (const p of rows) asked.add(p.key)
  }

  // The shops on the list: a row of theirs elsewhere (a typed entry's) is described with them.
  const listed = new Set<string>()
  for (const g of groups) {
    // The same array while nothing is asked of the group: its row on the screen stays as it is.
    const rows = g.rows.some((p) => asked.has(p.key)) ? g.rows.filter((p) => !asked.has(p.key)) : g.rows
    if (!rows.length) continue
    const own = choices.groups[g.group]
    const rest = rests.get(g.group)
    // A member's money: a question only with a rest beyond what they owe (T996).
    const undecided = g.source === 'none' && !(g.proposed.household && !own && !choices.themes[g.theme] && !rest)
    if (undecided) {
      listed.add(g.group)
      const decided = decides(own ?? choices.themes[g.theme]) || rows.every((p) => decides(choices.rows[p.key]))
      shops.push({ kind: 'group', id: `group:${g.group}`, g, rows, settled: left(rows) || (decided && !(rest && rest > 0)) })
    } else if (surplus.has(g.group)) {
      listed.add(g.group)
      shops.push({ kind: 'surplus', id: `surplus:${g.group}`, g, settled: false })
    } else recognized.push({ g, rows })
  }

  // The typed entries the file may join: the doubtful ones asked, the ones left without a category described by hand – one
  // described stays on the list.
  const undescribed: ImportChoices = { ...choices, rows: {} }
  const lacks = (p: MergeRow): boolean => {
    if (listed.has(p.planned.group)) return false
    if (joins(p, choices)) return categoryOfJoined(p, undescribed, themeOf) === null
    return !p.planned.decision.containerId && !decides(rowDecision(p, undescribed, themeOf).c)
  }
  const lone = new Map<string, MergeRow[]>()
  const joined: MergeRow[] = []
  const loose: TodoItem[] = []
  for (const p of plan.rows) {
    if (p.status === 'maybe') doubts.push({ kind: 'maybe', id: `maybe:${p.key}`, p, settled: choices.restoreDeleted[p.key] !== undefined })
    if (p.status !== 'merge') continue
    const missing = !p.side && lacks(p)
    const described = !missing || decides(choices.rows[p.key])
    if (p.ask) doubts.push({ kind: 'same', id: `same:${p.key}`, p, lacks: missing, settled: choices.noMerge[p.key] !== undefined && described })
    // Joined by the app on a similar amount or another name: nothing to answer, the other way beside it.
    else if (p.loose) loose.push({ kind: 'same', id: `same:${p.key}`, p, lacks: missing, settled: described })
    else if (p.side) continue
    else if (missing && joins(p, choices)) {
      const list = lone.get(p.planned.group)
      if (list) list.push(p)
      else lone.set(p.planned.group, [p])
    } else joined.push(p)
  }
  for (const [group, rows] of lone)
    shops.push({ kind: 'joined', id: `joined:${group}`, group, label: rows[0]!.tx.counterparty || rows[0]!.row.counterparty || '(bez kontrahenta)', rows, settled: rows.every((p) => decides(choices.rows[p.key])) })

  shops.sort((a, b) => (dayOf(a) < dayOf(b) ? -1 : dayOf(a) > dayOf(b) ? 1 : 0))
  const items = [...fees, ...doubts, ...shops, ...loose]
  const counts = previewCounts(plan, choices)
  const taken = (rows: readonly NewRow[]) => rows.reduce((n, p) => n + (choices.skip[p.key] ? 0 : 1), 0)
  // A refused fee's payment of a shop the app knows is said at the question – not once more among the recognized.
  const refused = (i: Extract<TodoItem, { kind: 'fee' }>) => i.rows.filter((p) => !listed.has(p.group))
  const inItems = items.reduce((n, i) => {
    if (i.kind === 'fee') return n + taken(choices.fees?.[i.ask.id] === false ? refused(i) : i.rows)
    if (i.kind === 'group') return n + taken(i.rows)
    if (i.kind === 'surplus') return n + taken(i.g.rows)
    if (i.kind === 'joined') return n + i.rows.length
    if (i.kind === 'same') return n + 1
    // Taken as a new operation it is in its shop's group; joined (T818) – only here.
    return n + (i.p.join && choices.restoreDeleted[i.p.key] ? 1 : 0)
  }, 0)
  const said = new Set(fees.flatMap((i) => (i.kind === 'fee' && choices.fees?.[i.ask.id] === false ? refused(i).map((p) => p.key) : [])))
  const known = said.size
    ? recognized.flatMap(({ g, rows }) => {
        const rest = rows.filter((p) => !said.has(p.key))
        return rest.length ? [{ g, rows: rest.length === rows.length ? rows : rest }] : []
      })
    : recognized
  const bothSides = plan.rows.filter((p): p is MergeRow => p.status === 'merge' && !p.ask && !p.loose && !!p.side)
  const sides = bothSides.filter((p) => joins(p, choices)).length
  return {
    items,
    open: items.filter((i) => !i.settled).length,
    recognized: {
      count: counts.total - inItems,
      groups: known,
      joined,
      other: { sides, apart: bothSides.length - sides, settled: counts.settle, moved: counts.moved, copies: counts.copies, removed: counts.removed }
    }
  }
}

/** The day an item is of: its first operation's. */
function dayOf(i: TodoItem): string {
  if (i.kind === 'group' || i.kind === 'surplus') return i.g.from
  if (i.kind === 'joined') return i.rows[0]!.row.date
  if (i.kind === 'fee') return i.rows[0]!.row.date
  return i.p.row.date
}

