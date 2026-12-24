import { useState } from 'react'
import { coverSources } from '@shared/calc/cover'
import { energyAfterLimit, type FleetState } from '@shared/calc/fleet'
import { AmountField, plnText } from '../../components/fields'
import { Modal } from '../../components/Modal'
import { cx } from '../../components/ui'
import { useCategories } from '../operations/pickers'
import { coverEnvelope } from './actions'

const zl = (grosze: number) => `${plnText(grosze)} zł`

/**
 * „Pokryj z koperty…” (F28): the overrun of a planned envelope covered from one with a reserve – its limit moved (two
 * changes of the plan, „Cofnij”); the game rates the day by the limits before it (D73). A daily envelope's limit is the
 * daily pool's: the dialog says what the cover does to today's energy (AP-13, PM sp. 6).
 */
export function CoverDialog({ month, to, fleet, onClose }: { month: string; to: string; fleet: FleetState; onClose: () => void }) {
  const cats = useCategories()
  const rows = fleet.envelopes
  const target = rows.find((e) => e.categoryId === to)
  const sources = coverSources(rows, to)
  const [from, setFrom] = useState(sources[0]?.categoryId ?? '')
  const source = sources.find((e) => e.categoryId === from)
  const over = target ? Math.max(0, target.spent - target.limit) : 0
  const [amount, setAmount] = useState<number | null>(Math.min(over, source?.left ?? 0) || null)
  const max = source?.left ?? 0
  const ok = !!source && amount != null && amount > 0 && amount <= max
  const energy = source && amount != null && amount > 0 ? energyAfterLimit(fleet, (source.kind === 'daily' ? -amount : 0) + (target?.kind === 'daily' ? amount : 0)) : null
  return (
    <Modal
      title={`Pokryj przekroczenie: ${cats.label(to)}`}
      width={420}
      onClose={onClose}
      testId="cover-dialog"
      footer={
        <>
          <span className="flex-1" />
          <button className="btn" onClick={onClose}>
            Anuluj
          </button>
          <button
            className="btn btn-accent"
            disabled={!ok}
            onClick={() => {
              coverEnvelope(month, from, to, amount!, { from: cats.label(from), to: cats.label(to) })
              onClose()
            }}
            data-testid="cover-confirm"
          >
            Pokryj
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-2 text-[12px]">
        <p className="text-muted">
          Ponad limit: <span className="num text-fg-strong">{zl(over)}</span>. Limit tej koperty rośnie, wybranej maleje – razem z planem miesiąca.
        </p>
        {!sources.length ? (
          <p className="text-warn">Żadna koperta nie ma zapasu w tym miesiącu.</p>
        ) : (
          <>
            <label className="flex items-center gap-2">
              <span className="w-[90px] text-muted">z koperty</span>
              <select className="input flex-1" value={from} onChange={(e) => setFrom(e.currentTarget.value)} data-testid="cover-from">
                {sources.map((e) => (
                  <option key={e.categoryId} value={e.categoryId}>
                    {cats.label(e.categoryId)} – zapas {zl(e.left)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2">
              <span className="w-[90px] text-muted">kwota</span>
              <AmountField className="w-[120px]" value={amount} allowEmpty onChange={setAmount} aria-label="Kwota pokrycia" data-testid="cover-amount" />
              <span className="text-[12px] text-dim">najwyżej {zl(max)}</span>
            </label>
            {energy && (
              <p className="text-[13px] text-muted" data-testid="cover-energy">
                {energy.after === energy.before ? (
                  <>
                    Na dziś bez zmian: <span className="num text-fg-strong">{zl(energy.before)}</span>
                    {source?.kind !== 'daily' ? ' – koperta planowa nie należy do puli dziennej.' : fleet.daily?.cap ? ' – ogranicza ją budżet miesiąca.' : ' – kwota za mała na grosz przydziału dnia.'}
                  </>
                ) : (
                  <>
                    Na dziś: <span className="num">{zl(energy.before)}</span> → <span className={cx('num', energy.after < 0 ? 'text-down' : 'text-fg-strong')}>{zl(energy.after)}</span> – koperta codzienna
                    oddaje limit puli dziennej, kolejne dni też dostaną mniej.
                  </>
                )}
              </p>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
