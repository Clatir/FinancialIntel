import { useMemo } from 'react'
import { lootAgain, lootAgainText, lootNoteText, type LootNames, type LootSplitChoice } from '@shared/calc/lootAgain'
import { debriefing, type Debriefing } from '@shared/calc/plan'
import { plnText } from '../../components/fields'
import { cx } from '../../components/ui'
import { useOneClick } from '../../lib/oneClick'
import { useData } from '../../store/data'
import { useFleet } from '../../store/fleet'
import { useRecordList } from '../../store/records'
import { useCategories } from '../operations/pickers'
import { decideLoot, usePlans } from './actions'

const zl = (grosze: number) => `${plnText(grosze)} zł`

/** A ready split of the loot: what its button says and saves. */
export interface LootOption {
  id: 'shields' | 'again'
  label: string
  /** „cała nadwyżka”, „połowa na Rower, reszta do bufora”. */
  what: string
  /** The amounts it saves: „w buforze będzie 19 230,29 zł”, „1 215,14 zł i 1 215,15 zł”. */
  amounts: string
  /** Why it is not quite the last split (a goal full, the shields under their minimum) – a sentence each. */
  notes: string[]
  choice: LootSplitChoice
}

export interface LootOptions {
  /** The month whose loot it is, and the loot to split. */
  month: string
  loot: number
  shields: LootOption
  /** null – no decision before, or the last one gave all to the shields (the first button says it then). */
  again: LootOption | null
  /** The one to propose first. */
  primary: LootOption['id']
}

/**
 * The ready splits of the loot waiting for a decision (A1, D167); null – none waits. Nothing is saved here: `saveLoot`
 * saves a chosen one, or a caller saves its `choice` with something else at once. `brief` – the month's debriefing when
 * the caller has it already (otherwise counted here, only when the last split kept envelopes).
 */
export function useLootOptions(brief?: Debriefing | null): LootOptions | null {
  const fleet = useFleet()
  const plans = usePlans()
  const cats = useCategories()
  const goals = useRecordList('goals')
  const containers = useRecordList('containers')
  const transactions = useRecordList('transactions')
  const categories = useData((s) => s.fi?.settings.categories)
  const month = fleet?.loot.month ?? null
  const loot = fleet?.loot.amount ?? 0
  const again = useMemo(() => {
    if (!fleet || !month || loot <= 0) return null
    const input = { month, loot, plans, shields: fleet.shields, goals: fleet.goals }
    const quick = lootAgain({ ...input, envelopes: [] })
    if (!quick?.notes.some((n) => n.why === 'envelope-empty') || !categories) return quick
    const of = brief?.month === month ? brief : debriefing(month, { transactions, categories, plans, log: fleet.log, alarms: fleet.alarms, containers, today: fleet.today })
    return lootAgain({ ...input, envelopes: of.envelopes.filter((e) => e.kind === 'planned') })
  }, [fleet, month, loot, plans, categories, brief, transactions, containers])
  if (!fleet || !month || loot <= 0) return null
  const names: LootNames = { goal: (id) => goals.find((g) => g.id === id)?.name ?? null, envelope: (id) => cats.label(id) }
  const lastAll = again != null && !again.parts.length && !again.notes.length
  return {
    month,
    loot,
    shields: {
      id: 'shields',
      label: 'Do bufora',
      what: lastAll ? 'cała nadwyżka, jak ostatnio' : 'cała nadwyżka',
      amounts: `w buforze będzie ${zl(fleet.shields.amount + loot)}`,
      notes: [],
      choice: { nextMonth: 0, goals: {}, envelopes: {} }
    },
    again:
      again && !lastAll
        ? {
            id: 'again',
            label: 'Jak ostatnio',
            what: lootAgainText(again, names),
            amounts: listed([...again.parts.map((p) => p.amount), ...(again.shields > 0 ? [again.shields] : [])].map(zl)),
            notes: again.notes.map((n) => lootNoteText(n, names, zl)),
            choice: again.choice
          }
        : null,
    primary: again && !lastAll ? 'again' : 'shields'
  }
}

/** „a”, „a i b”, „a, b i c”. */
const listed = (parts: string[]): string => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} i ${parts.at(-1)}`)

/** Save a ready split with „Cofnij” (`decideLoot`); `onUndo` – after it was taken back. false = nothing written. */
export const saveLoot = (o: LootOptions, id: LootOption['id'], onUndo?: () => void): boolean => {
  const option = id === 'again' ? o.again : o.shields
  return option != null && decideLoot(o.month, o.loot, option.choice, onUndo)
}

/**
 * The loot in one click (A1): „Do bufora”, „Jak ostatnio” (when there was a decision to repeat) and „Inaczej…” – the form,
 * opened by the caller (`onOther`). Each button says before the click what it saves. `compact` – for a row of a list: the
 * same options in lines of text over one row of buttons.
 */
export function LootChoice({ options, readOnly, compact = false, onOther, onUndo }: { options: LootOptions; readOnly: boolean; compact?: boolean; onOther: () => void; onUndo?: () => void }) {
  const once = useOneClick(`loot:${options.month}`)
  const ready = [options.shields, ...(options.again ? [options.again] : [])]
  const button = (o: LootOption, className?: string) => (
    <button
      type="button"
      className={cx('btn justify-center', o.id === options.primary && 'btn-accent', className)}
      disabled={readOnly}
      onClick={(e) => once(e, () => saveLoot(options, o.id, onUndo))}
      data-testid={`loot-${o.id}`}
    >
      {o.label}
    </button>
  )
  const other = (className?: string) => (
    <button type="button" className={cx('btn justify-center', className)} disabled={readOnly} onClick={onOther} data-testid="loot-other">
      Inaczej…
    </button>
  )
  if (compact)
    return (
      <div className="flex flex-col gap-2" data-testid="loot-choice" data-variant="compact">
        <div className="flex flex-col gap-0.5 text-[13px] text-muted">
          {ready.map((o) => (
            <p key={o.id} data-testid={`loot-${o.id}-what`}>
              <span className="text-fg">
                {o.label}: {o.what}
              </span>{' '}
              ({o.amounts}).{o.notes.length > 0 && ` ${o.notes.join(' ')}`}
            </p>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {[...ready].reverse().map((o) => (
            <span key={o.id} className="contents">
              {button(o)}
            </span>
          ))}
          {other()}
        </div>
      </div>
    )
  return (
    <div className="flex flex-col gap-3" data-testid="loot-choice" data-variant="full">
      {ready.map((o) => (
        <div key={o.id} className="flex items-center gap-3">
          {button(o, 'w-[110px] shrink-0')}
          <div className="min-w-0 flex-1" data-testid={`loot-${o.id}-what`}>
            <div className="text-[14px] text-fg">{o.what}</div>
            <div className="text-[13px] text-muted">{o.amounts}</div>
            {o.notes.map((n) => (
              <div key={n} className="text-[13px] text-warn" data-testid="loot-again-note">
                {n}
              </div>
            ))}
          </div>
        </div>
      ))}
      <div className="flex items-center gap-3">
        {other('w-[110px] shrink-0')}
        <div className="min-w-0 flex-1">
          <div className="text-[14px] text-fg">własny podział</div>
          <div className="text-[13px] text-muted">kwoty na cele, koperty i następny miesiąc</div>
        </div>
      </div>
    </div>
  )
}
