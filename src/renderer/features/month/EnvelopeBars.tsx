import { useContext } from 'react'
import { daysInMonth } from '@shared/calc/dates'
import { noNarrowing } from '@shared/operationsView'
import type { EnvelopeKind } from '@shared/schema'
import { plnText } from '../../components/fields'
import { Meter } from '../../components/meters'
import { CompactContext, cx } from '../../components/ui'
import { navigate } from '../../store/ui'
import { showFilter } from '../operations/state'
import { useCategories } from '../operations/pickers'
import { overPace, paceOf } from './envelopePace'

/** An envelope's operations in its month (UX-34, UX-74): Operacje with the category (its subcategories too) and the month. */
export function showEnvelope(month: string, categoryId: string): void {
  showFilter({ period: { kind: 'month', month }, ...noNarrowing(), categories: [categoryId] })
  navigate({ page: 'operations' })
}

/**
 * The envelopes against their limits as 6a's tiles – the name and the limit, what is left as the figure, a 4 px bar
 * (the pace is said in words under it, no marks on the bar), on the bridge and the month's plan;
 * `labels` names them in a detached window (no folder loaded there). `elapsed` – the part of the month gone (this month
 * only): spent above it is said „+X zł ponad tempo” (the pace of the spending, D106 pkt 2, D117), at or below it nothing.
 * `month` – the rows' month: a click on an envelope opens its operations (`onOpen` instead – a detached window leads the
 * main one). An envelope past its limit is in `down`: its figure is negative („−52,10 zł”).
 */
export function EnvelopeBars({
  rows,
  labels,
  elapsed,
  month,
  onOpen,
  onCover
}: {
  rows: ReadonlyArray<{ categoryId: string; kind: EnvelopeKind; limit: number; spent: number }>
  labels?: Readonly<Record<string, string>>
  elapsed?: number
  month?: string
  onOpen?: (categoryId: string) => void
  /** A planned envelope over its limit: „pokryj z koperty…” (F28) – this month only. */
  onCover?: (categoryId: string) => void
}) {
  const cats = useCategories()
  const label = (id: string) => labels?.[id] ?? cats.label(id)
  const open = onOpen ?? (month ? (id: string) => showEnvelope(month, id) : undefined)
  const compact = useContext(CompactContext)
  if (compact) return <EnvelopeTiles rows={rows} label={label} elapsed={elapsed} open={open} onCover={onCover} />
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(176px,1fr))] gap-3 text-[14px]">
      {rows.map((e) => {
        const over = overPace(e, elapsed)
        const left = e.limit - e.spent
        const head = (
          <>
            <span className="flex w-full items-baseline justify-between gap-2">
              <span className="min-w-0 truncate" title={e.kind === 'daily' ? 'Koperta codzienna' : 'Koperta planowa'}>
                {label(e.categoryId)}
              </span>
              <span className="num shrink-0 text-[13px] text-muted">z {plnText(e.limit)} zł</span>
            </span>
            <span className={cx('num text-[20px] leading-7 font-semibold', left < 0 ? 'text-down' : 'text-fg-strong')} data-testid="envelope-left">
              {left < 0 ? '−' : ''}
              {plnText(Math.abs(left))} zł
            </span>
          </>
        )
        return (
          <div key={e.categoryId} className="flex min-w-0 flex-col gap-2 rounded-lg border border-line px-4 py-3" data-testid="envelope-state" data-name={label(e.categoryId)}>
            {open ? (
              <button type="button" className="flex flex-col gap-1 text-left hover:text-fg-strong" onClick={() => open(e.categoryId)} title="Operacje tej koperty w miesiącu" data-testid="envelope-open">
                {head}
              </button>
            ) : (
              <div className="flex flex-col gap-1">{head}</div>
            )}
            <Meter value={e.spent} max={e.limit} over />
            <span className="flex items-baseline justify-between gap-2 text-[13px] text-muted">
              <span>Wydano</span>
              <span className="num">{plnText(e.spent)} zł</span>
            </span>
            {over != null && elapsed != null && (
              <span className="cursor-help text-[13px] text-warn" title={`Wydajesz szybciej, niż mija miesiąc. Tempo na dziś: ${plnText(paceOf(e.limit, elapsed))} zł.`} data-testid="envelope-zone" data-zone="premium">
                +{plnText(over)} zł ponad tempo
              </span>
            )}
            {onCover && e.kind === 'planned' && e.spent > e.limit && (
              <button className="btn self-start" onClick={() => onCover(e.categoryId)} title="Przesuń limit z koperty, w której jest zapas" data-testid="envelope-cover">
                pokryj z koperty…
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}

/**
 * The phone's tiles (6a, W5 – T767): one card of tiles joined by 1 px lines (three in a row on an iPhone, two at a larger
 * text), each the name, what is left as the figure, „z <limit>” and the 4 px bar; the pace and „pokryj” under it as on a
 * computer. What was spent is the limit less what is left – the computer's tile says it in its own line.
 */
function EnvelopeTiles({
  rows,
  label,
  elapsed,
  open,
  onCover
}: {
  rows: ReadonlyArray<{ categoryId: string; kind: EnvelopeKind; limit: number; spent: number }>
  label: (id: string) => string
  elapsed?: number
  open?: (categoryId: string) => void
  onCover?: (categoryId: string) => void
}) {
  return (
    // The tiles' right and bottom lines – the outer ones hidden under the card's edge (the 1 px beyond is clipped).
    <div className="overflow-hidden rounded-b-lg">
      <div className="-mr-px -mb-px grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))]">
        {rows.map((e) => {
          const over = overPace(e, elapsed)
          const left = e.limit - e.spent
          const head = (
            <>
              <span className="min-w-0 truncate text-[13px] text-muted" title={e.kind === 'daily' ? 'Koperta codzienna' : 'Koperta planowa'}>
                {label(e.categoryId)}
              </span>
              <span className={cx('num text-[16px] leading-6 font-semibold', left < 0 ? 'text-down' : 'text-fg-strong')} data-testid="envelope-left">
                {left < 0 ? '−' : ''}
                {plnText(Math.abs(left))} zł
              </span>
              <span className="num text-[12px] text-muted">z {plnText(e.limit)} zł</span>
            </>
          )
          return (
            <div key={e.categoryId} className="flex min-w-0 flex-col gap-1.5 border-r border-b border-line p-3" data-testid="envelope-state" data-name={label(e.categoryId)}>
              {open ? (
                <button type="button" className="flex min-w-0 flex-col items-start gap-0.5 text-left" onClick={() => open(e.categoryId)} title="Operacje tej koperty w miesiącu" data-testid="envelope-open">
                  {head}
                </button>
              ) : (
                <div className="flex min-w-0 flex-col gap-0.5">{head}</div>
              )}
              <Meter value={e.spent} max={e.limit} over />
              {over != null && elapsed != null && (
                <span className="text-[12px] text-warn" title={`Wydajesz szybciej, niż mija miesiąc. Tempo na dziś: ${plnText(paceOf(e.limit, elapsed))} zł.`} data-testid="envelope-zone" data-zone="premium">
                  +{plnText(over)} zł ponad tempo
                </span>
              )}
              {onCover && e.kind === 'planned' && e.spent > e.limit && (
                <button className="btn w-full justify-center px-1 text-[12px] whitespace-normal" onClick={() => onCover(e.categoryId)} title="Przesuń limit z koperty, w której jest zapas" data-testid="envelope-cover">
                  pokryj z koperty…
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** The part of the month gone at the end of `today` (the pace of the envelopes). */
export const monthElapsed = (today: string): number => Number(today.slice(8, 10)) / daysInMonth(today.slice(0, 7))
