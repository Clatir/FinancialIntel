/**
 * Dokowanie on the bridge (E5): the deliveries from the trading account to dock – ICTTJ payouts with their bank
 * operation (or for Portfel XTB), XTB inflows without an entry – and the latest docked ones; the ICTTJ folder's state.
 * The phone (1.24.0, IP15): the same panel while it reads ICTTJ's folder on OneDrive; without it the docking stays on a
 * computer – said, with the way to the folder's choice (Telefon); its money's buttons once per tap (`useTapOnce`).
 */
import { useContext } from 'react'
import { deliveryDay, type Delivery } from '@shared/calc/dock'
import { glossaryOf } from '@shared/glossary'
import { ICTJ_POOL_LABEL } from '@shared/ictj'
import { useFolderLocked } from '../../store/data'
import { useIctj } from '../../store/ictj'
import { navigate } from '../../store/ui'
import { plnText } from '../../components/fields'
import { Badge, Empty, Panel, cx } from '../../components/ui'
import { CompactContext } from '../../components/compact'
import { plDate } from '../../lib/format'
import { useTapOnce } from '../../lib/useTapGuard'
import { notThePair, skipEntry, undockDelivery } from './actions'
import { openDocking, useDeliveries } from './state'

const zl = (g: number) => `${plnText(g)} zł`
const RECENT = 4

const STATE_LABEL: Record<Delivery['state'], string> = {
  pending: 'do podziału',
  waiting: 'czeka na import',
  docked: 'podzielony',
  skipped: 'pominięty',
  'before-start': 'sprzed startu'
}

/** The phone without ICTTJ's folder read (D109): the docking is a computer's – its pools are not known here. */
export const DOCK_ELSEWHERE = 'Podział wpływu na komputerze – telefon nie czyta folderu ICT Trade Journal'

export function DockPanel() {
  const compact = useContext(CompactContext)
  const tap = useTapOnce()
  const readOnly = useFolderLocked()
  const list = useDeliveries()
  const snap = useIctj((s) => s.snap)
  const open = list.filter((d) => d.state === 'pending' || d.state === 'waiting')
  const docked = list.filter((d) => d.state === 'docked').slice(0, RECENT)
  const rest = list.filter((d) => d.state === 'skipped' || d.state === 'before-start')
  // The ICTTJ folder's choice: the computers' Ustawienia → ICTTJ; the phone's „Telefon” (its shell takes the route there).
  const toSettings = () => navigate({ page: 'settings', tab: 'ictj' })
  if (compact && snap.status !== 'ok')
    return (
      <Panel title="Podział wpływu" name="Podział wpływu" hint={glossaryOf('Wpływ z XTB')} testId="bridge-docking">
        <button className="self-start text-left text-[13px] leading-snug text-muted" onClick={toSettings} data-testid="docking-ictj-state">
          {DOCK_ELSEWHERE}
          {snap.status !== 'off' && snap.message ? ` (${snap.message})` : ''}. Folder na OneDrive wybierzesz w Telefon → Folder ICT Trade Journal ›
        </button>
      </Panel>
    )
  return (
    <Panel title={open.length ? `Podział wpływu (${open.length})` : 'Podział wpływu'} name="Podział wpływu" hint={glossaryOf('Wpływ z XTB')} testId="bridge-docking">
      <div className="-my-1 flex flex-col text-[14px]">
        {snap.status !== 'ok' && (
          <button className="self-start py-2 text-left text-[13px] text-muted hover:text-fg-strong" onClick={toSettings} data-testid="docking-ictj-state">
            {snap.status === 'off' ? 'Wypłaty z ICTTJ: wybierz folder ICT Trade Journal w Ustawieniach ›' : `ICTTJ: ${snap.message ?? 'folder niedostępny'} ›`}
          </button>
        )}
        {!open.length && !docked.length && <Empty>Brak wpływów z XTB do podziału.</Empty>}
        {[...open, ...docked].map((d) => (
          <DeliveryRow key={d.key} d={d} />
        ))}
        {rest.length > 0 && (
          <details className="py-2 text-[13px] text-muted">
            <summary className="cursor-pointer select-none">Pominięte i sprzed startu ({rest.length})</summary>
            {rest.map((d) => (
              <div key={d.key} className="flex items-baseline gap-2 py-1" data-testid="docking-rest" data-state={d.state}>
                <span className="num w-[68px] shrink-0">{plDate(d.date)}</span>
                <span className="min-w-0 flex-1 truncate">
                  {/* Before its account's opening balance (DOK-3): in that balance, not before the budget's start. */}
                  {d.entry ? ICTJ_POOL_LABEL[d.entry.pool] : 'XTB'} · {d.opening ? 'w saldzie otwarcia konta' : STATE_LABEL[d.state]}
                  {/* A skipped entry with its inflow in the bank (N45): the money is in the budget, in the usual order. */}
                  {d.state === 'skipped' && (d.transaction || d.pairDocked) && (
                    <span title={skippedMoneyHint(d)}>
                      {' '}
                      · {d.direction === 'out' ? 'wypływ' : 'wpływ'} w banku {d.transaction ? plDate(d.transaction.date) : 'już podzielony'}
                    </span>
                  )}
                </span>
                {/* Before the start with a pair of nearly the amount (B22, W-H3) – a skipped entry's too (N45): said as on a row to
                    split – the amounts differ. */}
                {d.near && d.transaction && (
                  <Badge
                    tone="warn"
                    title={`Operacja w banku z ${plDate(d.transaction.date)} (${zl(Math.abs(d.transaction.amount))}) ma prawie tę samą kwotę – ${d.state !== 'skipped' || d.pairInOpenings ? 'jest w saldach otwarcia' : d.pairDocked ? 'jest już podzielona' : 'liczy się zwykłą kolejnością podziału'}; sprawdź wpis w ICTTJ`}
                    data-testid="docking-rest-near"
                  >
                    inna kwota
                  </Badge>
                )}
                <span className="num">{zl(d.amount)}</span>
                {/* „To nie ta para” (D146): the operation of nearly the amount before the start is not this payout's money –
                    the payout looks further (another operation, the bank's import, Portfel XTB); nothing in ICTTJ changes. */}
                {d.near && d.entry && d.transaction && (
                  <button
                    className="font-semibold text-accent hover:underline disabled:opacity-50"
                    disabled={readOnly}
                    onClick={() => tap(`not-pair:${d.key}`, () => notThePair(d))}
                    title="Ta operacja w banku to nie pieniądze tego wpisu – FI nie połączy ich znowu, a wpis poszuka dalej (inna operacja, import z banku albo Portfel XTB)"
                    data-testid="docking-rest-not-pair"
                  >
                    to nie ta para
                  </button>
                )}
                {d.state === 'skipped' && d.entry && (
                  <button className="font-semibold text-accent hover:underline" onClick={() => tap(`unskip:${d.entry!.id}`, () => skipEntry(d.entry!.id, false))}>
                    przywróć
                  </button>
                )}
              </div>
            ))}
          </details>
        )}
        {snap.status === 'ok' && snap.warnings.map((w) => <p key={w} className="py-2 text-[13px] text-warn">{w}</p>)}
      </div>
    </Panel>
  )
}

/**
 * A skipped entry's money in the bank (N45), as the row's hint says it: in the opening balances (B19, DOK-3), split already
 * by its own docking (DOK-2), or counted in the usual order. The direction's own word (N43).
 */
function skippedMoneyHint(d: Delivery): string {
  const money = d.direction === 'out' ? 'Wypływ' : 'Wpływ'
  if (d.pairInOpenings) return `${money} w banku jest w saldach otwarcia – sprzed startu budżetu albo salda otwarcia konta`
  if (d.pairDocked) return `${money} w banku jest już podzielony – liczy się według swojego podziału; po cofnięciu pominięcia podzielisz go z pulą wpisu`
  return `${money} w banku liczy się zwykłą kolejnością podziału; po cofnięciu pominięcia zostanie podzielony z pulą wpisu`
}

function DeliveryRow({ d }: { d: Delivery }) {
  const compact = useContext(CompactContext)
  const readOnly = useFolderLocked()
  const tap = useTapOnce()
  // Without an entry: an XTB inflow, or a top-up whose entry was deleted in ICTTJ (DOK-2) – the direction's own words (N43).
  const what = d.entry ? (d.entry.kind === 'withdrawal' ? 'Wypłata z ICTTJ' : 'Dopłata do konta maklerskiego') : d.direction === 'out' ? 'Wypływ do XTB' : 'Wpływ z XTB'
  const detail = d.entry ? ICTJ_POOL_LABEL[d.entry.pool] : d.missingEntry ? 'bez wpisu w ICTTJ' : ''
  // One day of a delivery (MO.7): its money's in the bank, as „ostatnia dostawa” says – the entry's in the hint.
  const date = (
    <span className={cx('num shrink-0 text-[13px] text-muted', !compact && 'w-[68px]')} title={d.entry && deliveryDay(d) !== d.entry.date ? `Wpis w ICTTJ z ${plDate(d.entry.date)}, pieniądze w banku ${plDate(deliveryDay(d))}` : undefined} data-testid="docking-row-date">
      {plDate(deliveryDay(d))}
    </span>
  )
  const name = (
    <span className="min-w-0 flex-1 truncate text-fg-strong">
      {what}
      {detail && <span className="text-muted"> · {detail}</span>}
    </span>
  )
  const badges = (
    <>
      {d.wallet && <Badge tone="warn" title="Brak pary w mBanku po 3 dniach roboczych">Portfel XTB?</Badge>}
      {d.near && <Badge tone="warn" title="W banku jest wpływ z XTB o prawie tej samej kwocie – sprawdź i połącz">inna kwota</Badge>}
      {d.mismatch && !d.near && <Badge tone="warn" title="Kwota w ICTTJ różni się od operacji w banku">rozbieżność</Badge>}
      {d.poolChanged && <Badge tone="warn" title="Pula wpisu zmieniła się w ICTTJ po podziale – podziel ponownie">pula zmieniona</Badge>}
      {d.entryGone && (
        <Badge tone="warn" title={`Wpis tej ${d.direction === 'out' ? 'dopłaty' : 'wypłaty'} usunięto w ICTTJ – podziel ponownie`}>
          wpis usunięty
        </Badge>
      )}
      {d.extra.length > 0 && <Badge tone="warn" title="Ten wpis podzielono dwa razy (np. na dwóch komputerach)">podwójnie</Badge>}
    </>
  )
  const state = <span className={cx('text-[13px]', d.state === 'pending' ? 'font-semibold text-accent' : 'text-muted')}>{STATE_LABEL[d.state]}</span>
  const amount = (
    <span className={cx('num text-right', !compact && 'w-[100px]', d.direction === 'in' ? 'text-up' : 'text-fg')}>
      {d.direction === 'in' ? '+' : '−'}
      {zl(d.amount)}
    </span>
  )
  return (
    <div className="flex items-baseline border-b border-line last:border-b-0">
      {compact ? (
        // The phone (IP15): what and how much on one line, the day, the state and the warnings under it – never cut away.
        <button className="flex min-w-0 flex-1 flex-col gap-1 px-1 py-1.5 text-left active:bg-hover" onClick={() => openDocking(d.key)} data-testid="docking-row" data-state={d.state}>
          <span className="flex w-full min-w-0 items-baseline gap-2">
            {name}
            {amount}
          </span>
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            {date}
            {state}
            {badges}
          </span>
        </button>
      ) : (
        <button className="flex min-w-0 flex-1 items-baseline gap-2 py-2.5 text-left hover:bg-hover" onClick={() => openDocking(d.key)} data-testid="docking-row" data-state={d.state}>
          {date}
          {name}
          {badges}
          {state}
          {amount}
        </button>
      )}
      {/* „Wycofaj dokowanie” (AP-9): a docked delivery back to dock – a sibling of the row's button, never inside it. */}
      {d.state === 'docked' && d.docking && (
        <button
          type="button"
          className="shrink-0 px-1 text-[13px] text-muted hover:text-accent disabled:opacity-50"
          disabled={readOnly}
          onClick={() => tap(`undock:${d.key}`, () => undockDelivery(d))}
          title="Cofnij podział – wpływ wraca do podziału („Cofnij” w powiadomieniu)"
          data-testid="docking-row-undock"
        >
          wycofaj
        </button>
      )}
    </div>
  )
}
