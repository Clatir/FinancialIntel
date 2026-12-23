/**
 * „Saldo Gotówki na start: 0 zł” on the Pulpit (D143 – WAR-2 in a budget started before 1.27.1; the cash or an archived
 * account without its opening – the user's answer of 23.12.2026): one line with „×” over the panels, as the evening's line
 * (the computer and the phone – the same panels), only while it applies and is not answered (`useCashStartOffer`). „Pokaż
 * skutek” opens what it changes – the start's money, each account's balance, the layers – with „Ustaw” and „Zostaw bez
 * zmian”; „×” is „Zostaw bez zmian” (both with „Cofnij”). Writes once per tap on the phone.
 */
import { useContext, useMemo, useState } from 'react'
import { CompactContext } from '../../components/compact'
import { Modal } from '../../components/Modal'
import { cx } from '../../components/ui'
import { IconWarn } from '../../components/icons'
import { useEngineParts } from '../../store/fleet'
import { useTapOnce } from '../../lib/useTapGuard'
import { cashStartBalance, cashStartHasCash, cashStartPreview, cashStartText, cashStartTheir, cashStartWithout, keepCashStart, previewAmount, takeCashStart, useCashStartOffer, type CashStartOffer as Offer } from './cashStart'
import { plDate } from '../../lib/format'
import { plnText } from '../../components/fields'
import { countLabel } from '@shared/format'

export function CashStartOffer() {
  const offer = useCashStartOffer()
  const compact = useContext(CompactContext)
  const tap = useTapOnce()
  const [open, setOpen] = useState(false)
  if (!offer) return null
  return (
    <>
      <div
        className={cx('flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-line bg-tint px-4 py-1.5 text-[13px]', compact ? 'mx-4 mb-4' : 'mx-8')}
        data-testid="bridge-cash-start"
      >
        <IconWarn size={16} className="shrink-0 text-warn" />
        <span className="min-w-0 flex-1 text-fg-strong">{cashStartText(offer)}</span>
        <button className="btn" onClick={() => setOpen(true)} data-testid="bridge-cash-start-show">
          Pokaż skutek
        </button>
        <button className="btn btn-ghost w-[32px] justify-center px-0" aria-label="Zamknij" title="Zostaw bez zmian – propozycja nie wróci" onClick={() => tap('cash-start-keep', () => keepCashStart(offer))} data-testid="bridge-cash-start-close">
          ×
        </button>
      </div>
      {open && <CashStartDialog offer={offer} onClose={() => setOpen(false)} />}
    </>
  )
}

/** What the proposal changes and its two answers (D143); „Anuluj” / „×” – no answer, the line stays. */
function CashStartDialog({ offer, onClose }: { offer: Offer; onClose: () => void }) {
  const tap = useTapOnce()
  // What the engine reads: a change of it (an import, an edit) counts the preview again.
  const parts = useEngineParts()
  const lines = useMemo(() => cashStartPreview(offer), [offer, parts])
  const count = offer.gaps.reduce((a, g) => a + g.count, 0)
  const before = offer.gaps.reduce((a, g) => a + g.before, 0)
  const decide = (key: string, run: () => boolean) =>
    tap(key, () => {
      if (!run()) return false
      onClose()
      return true
    })
  return (
    <Modal
      title={`${cashStartBalance(offer.gaps)} na start`}
      width={560}
      onClose={onClose}
      testId="cash-start-dialog"
      footer={
        <>
          <button className="btn" onClick={() => decide('cash-start-keep', () => keepCashStart(offer))} data-testid="cash-start-keep">
            Zostaw bez zmian
          </button>
          <span className="flex-1" />
          <button className="btn" onClick={onClose}>
            Anuluj
          </button>
          <button className="btn btn-accent" onClick={() => decide('cash-start-set', () => takeCashStart(offer))} data-testid="cash-start-set">
            Ustaw 0 zł
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-[13px]">
        <p className="text-fg">
          Kreator startu bierze puste saldo za 0 zł, ale ten budżet wystartował {cashStartWithout(offer.gaps)} – dlatego do pieniędzy startu ({plDate(offer.start)}) liczy się{' '}
          {cashStartTheir(offer.gaps)} historia sprzed startu: {countLabel(count, 'operacja', 'operacje', 'operacji')}, razem {plnText(before)} zł
          {cashStartHasCash(offer.gaps) ? ' (np. wypłaty z bankomatu zapisane jako przelew własny)' : ''}.
        </p>
        <section className="flex flex-col gap-1" data-testid="cash-start-preview">
          <span className="label">Po ustawieniu salda na start 0 zł – historia budżetu policzy się od startu od nowa</span>
          {!lines ? (
            <span className="text-dim">liczę…</span>
          ) : !lines.length ? (
            <span className="text-dim">bez zmian w liczbach</span>
          ) : (
            lines.map((l) => (
              <div key={l.key} className="flex items-baseline gap-2 border-b border-line/60 py-0.5" data-testid="cash-start-line" data-label={l.label}>
                <span className="min-w-0 flex-1 text-muted">{l.label}</span>
                <span className="num">{previewAmount(l.before)}</span>
                <span className="text-dim">→</span>
                <span className="num text-fg-strong">{previewAmount(l.after)}</span>
              </div>
            ))
          )}
        </section>
        <p className="text-[12px] text-muted">
          {cashStartBalance(offer.gaps)} {offer.gaps.length > 1 ? 'policzą' : 'policzy'} się wtedy od dnia startu – sprawdzisz je i potwierdzisz w Ustawieniach → Konta. „Zostaw bez zmian” – liczby zostają
          jak są, a ta propozycja nie wróci.
        </p>
      </div>
    </Modal>
  )
}
