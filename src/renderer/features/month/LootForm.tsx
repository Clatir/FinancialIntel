import { useContext, useMemo } from 'react'
import { addMonths } from '@shared/calc/dates'
import type { FleetState } from '@shared/calc/fleet'
import type { LootSplitChoice } from '@shared/calc/lootAgain'
import type { Debriefing } from '@shared/calc/plan'
import { AmountField, plnText } from '../../components/fields'
import { CompactContext, cx } from '../../components/ui'
import { setDraft, useDraft } from '../../store/drafts'
import { navigate } from '../../store/ui'
import { monthLabel } from '../../lib/format'
import { revealField } from '../../lib/reveal'
import { useCategories } from '../operations/pickers'
import { lootSplitText } from './actions'

const zl = (grosze: number) => `${plnText(grosze)} zł`

export interface LootDraft {
  next: number
  goals: Record<string, number>
  envelopes?: Record<string, number>
}

/** The split typed is kept while another screen is looked at (N36) – until a decision of the month. */
export const lootDraftKey = (month: string): string => `month:loot:${month}`
export const useLootDraft = (month: string) => useDraft<LootDraft>(lootDraftKey(month), () => ({ next: 0, goals: {}, envelopes: {} }))
/** Is the form shown instead of the ready splits (`LootChoice`) – kept like the split typed. */
export const lootOtherKey = (month: string): string => `month:loot-other:${month}`

/** „Inaczej…” of a list: Plan miesiąca with the form open. */
export function openLootForm(month: string): void {
  setDraft(lootOtherKey(month), true)
  navigate({ page: 'month' })
  revealField('loot-next')
}

/** The planned envelopes with a reserve left (F28): it may stay in them for the next month. */
const withReserve = (envelopes: Debriefing['envelopes']) => envelopes.filter((e) => e.kind === 'planned' && e.gap > 0)
/** Only the goals that take money today (B13): an archived one, or one added later, never. */
const taking = (goals: FleetState['goals']) => goals.filter((g) => g.takes).sort((a, b) => a.priority - b.priority)

/** What the split typed says: the choice it saves, what is left for the shields, how much it is over the loot (0 – it fits). */
export function lootTyped(draft: LootDraft, loot: number, fleetGoals: FleetState['goals'], envelopes: Debriefing['envelopes']): { choice: Required<LootSplitChoice>; goals: number; envelopes: number; shields: number; over: number } {
  const goals = Object.fromEntries(taking(fleetGoals).filter((g) => (draft.goals[g.id] ?? 0) > 0).map((g) => [g.id, draft.goals[g.id]!]))
  const kept = Object.fromEntries(withReserve(envelopes).filter((e) => (draft.envelopes?.[e.categoryId] ?? 0) > 0).map((e) => [e.categoryId, Math.min(e.gap, draft.envelopes![e.categoryId]!)]))
  const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0)
  const rest = loot - draft.next - sum(goals) - sum(kept)
  return { choice: { nextMonth: draft.next, goals, envelopes: kept }, goals: sum(goals), envelopes: sum(kept), shields: Math.max(0, rest), over: Math.max(0, -rest) }
}

/** „Podział przekracza nadwyżkę o … – zmniejsz kwoty.” */
export const lootOverText = (over: number): string => `Podział przekracza nadwyżkę o ${zl(over)} – zmniejsz kwoty.`

/**
 * The fields of a split typed by hand: the next month, the goals that take money today, the planned envelopes with a reserve –
 * the rest to the shields. The amounts are the month's draft (`useLootDraft`); what saves them is the caller's.
 */
export function LootFields({ month, loot, goals: fleetGoals, envelopes, nextLabel = 'na następny miesiąc' }: { month: string; loot: number; goals: FleetState['goals']; envelopes: Debriefing['envelopes']; nextLabel?: string }) {
  const cats = useCategories()
  const compact = useContext(CompactContext)
  const [typed, setTyped] = useLootDraft(month)
  const { next, goals } = typed
  const kept = typed.envelopes ?? {}
  const offered = useMemo(() => taking(fleetGoals), [fleetGoals])
  // At most what each envelope did not spend.
  const spare = withReserve(envelopes)
  return (
    <>
      <div className="flex items-center gap-2">
        <span className="w-[150px] text-muted">{nextLabel}</span>
        <AmountField className="w-[110px]" value={next} onChange={(v) => setTyped((x) => ({ ...x, next: Math.min(loot, v ?? 0) }))} aria-label="Na następny miesiąc" data-testid="loot-next" />
      </div>
      {offered.map((g) => (
        <div key={g.id} className="flex items-center gap-2">
          <span className="w-[150px] truncate text-muted">cel: {g.name}</span>
          <AmountField className="w-[110px]" value={goals[g.id] ?? 0} onChange={(v) => setTyped((x) => ({ ...x, goals: { ...x.goals, [g.id]: v ?? 0 } }))} aria-label={`Cel ${g.name}`} />
        </div>
      ))}
      {spare.map((e) => (
        <div key={e.categoryId} className="flex items-center gap-2" data-testid="loot-envelope" data-name={cats.label(e.categoryId)}>
          <span className="w-[150px] truncate text-muted" title={`Zostaje w kopercie na ${monthLabel(addMonths(month, 1))} – jej limit wzrośnie (zapas ${zl(e.gap)})`}>
            zapas: {cats.label(e.categoryId)}
            {/* The phone has no room for it beside the field. */}
            {compact && <span className="block text-[12px] text-dim">do {zl(e.gap)}</span>}
          </span>
          <AmountField
            className="w-[110px]"
            value={kept[e.categoryId] ?? 0}
            onChange={(v) => setTyped((x) => ({ ...x, envelopes: { ...x.envelopes, [e.categoryId]: Math.min(e.gap, v ?? 0) } }))}
            aria-label={`Zapas koperty ${cats.label(e.categoryId)}`}
            data-testid="loot-envelope-input"
          />
          {!compact && <span className="text-[12px] text-dim">do {zl(e.gap)}</span>}
        </div>
      ))}
      <div className="flex min-h-9 items-baseline gap-2 py-2">
        <span className="min-w-0 flex-1 text-fg">do bufora (reszta)</span>
        <span className="num font-semibold text-fg-strong">{zl(lootTyped(typed, loot, fleetGoals, envelopes).shields)}</span>
      </div>
    </>
  )
}

/**
 * The loot split typed by hand („Inaczej…”, a decision changed) with its own button. `onSave` writes the choice (false –
 * nothing written); its second argument gives the split typed back to the form (for „Cofnij”).
 */
export function LootForm({
  month,
  loot,
  goals,
  envelopes,
  readOnly,
  onSave,
  onCancel
}: {
  month: string
  loot: number
  goals: FleetState['goals']
  envelopes: Debriefing['envelopes']
  readOnly: boolean
  onSave: (choice: LootSplitChoice, typedBack: () => void) => void
  onCancel?: () => void
}) {
  const [typed, setTyped] = useLootDraft(month)
  const split = lootTyped(typed, loot, goals, envelopes)
  const over = split.over > 0
  return (
    <div className="flex flex-col gap-1.5" data-testid="loot-form">
      <LootFields month={month} loot={loot} goals={goals} envelopes={envelopes} />
      {/* What the confirmation does, in one line (UX-8) – or why it cannot (the button off says it beside it). */}
      <p className={cx('text-[13px]', over ? 'text-down' : 'text-muted')} data-testid="loot-summary" data-state={over ? 'over' : 'ok'}>
        {over ? lootOverText(split.over) : `Po zatwierdzeniu: ${lootSplitText({ goals: split.goals, envelopes: split.envelopes, nextMonth: typed.next, shields: split.shields })}.`}
      </p>
      <div className="flex items-center gap-2">
        <button className="btn btn-accent" disabled={readOnly || over} onClick={() => onSave(split.choice, () => setTyped(typed))} data-testid="loot-confirm">
          Zatwierdź podział nadwyżki
        </button>
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel} data-testid="loot-cancel">
            Anuluj
          </button>
        )}
      </div>
    </div>
  )
}
