/**
 * The docking window (spec, „Okna”: a delivery's split with its matched account – E5, D72): where the money came from
 * (the ICTTJ entry, its pool), the account (the paired bank operation or Portfel XTB), the split the docking order
 * proposes – changeable before saving – and, for a return to the trading capital, the firewall.
 *
 * The phone (1.24.0, IP15): the same window as a sheet with „×” (`Modal`), the same engine's proposal; its writes once per
 * tap (`useTapGuard` – a double tap docks once). Without ICTTJ's folder read on the phone nothing is written here: the
 * docking stays on a computer (D109).
 */
import { useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { addWorkingDays, asPayout, PAIR_WORKING_DAYS, waitingText, withDocking, type Delivery } from '@shared/calc/dock'
import { byPriority } from '@shared/calc/goals'
import { fitSplit } from '@shared/calc/fleet'
import { undockingOf } from '@shared/calc/undock'
import { ICTJ_POOL_LABEL } from '@shared/ictj'
import type { Goal } from '@shared/schema'
import { useData, useFolderLocked } from '../../store/data'
import { useIctj } from '../../store/ictj'
import { fleetInputNow, useEngineParts, useFleet } from '../../store/fleet'
import { useRecordList } from '../../store/records'
import { Modal } from '../../components/Modal'
import { AmountField, plnText } from '../../components/fields'
import { Badge, cx } from '../../components/ui'
import { CompactContext } from '../../components/compact'
import { plDate } from '../../lib/format'
import { useTapGuard, useTapOnce } from '../../lib/useTapGuard'
import { closeDocking, useDeliveries, useDocking } from './state'
import { dockEffectText } from './effect'
import { dockDelivery, dockingOf, notThePair, removeExtraDockings, skipDelivery, splitRefusal, undockDelivery, walletOperation, type SplitDraft } from './actions'
import { HistoryButton } from '../history/HistoryDialog'
import { DOCK_ELSEWHERE } from './DockPanel'

const zl = (g: number) => `${plnText(g)} zł`

export function DockingDialog() {
  const key = useDocking((s) => s.key)
  // No window: no list of deliveries counted at every change (W13).
  return key ? <OpenDocking dkey={key} /> : null
}

function OpenDocking({ dkey: key }: { dkey: string }) {
  const list = useDeliveries()
  const d = list.find((x) => x.key === key)
  // The delivery docked (by this window or another computer) or gone: the window closes – unless it shows its end.
  const [done, setDone] = useState<string | null>(null)
  const end = useCallback(() => setDone(null), [])
  useEffect(() => {
    if (!d && done !== key) closeDocking()
  }, [key, d, done])
  if (done === key) return <Docked onEnd={end} />
  if (!d) return null
  return <DockingWindow key={d.key} d={d} onDocked={() => setDone(d.key)} />
}

/** The event (spec, „Animacje”): a short sweep and the word, then the window goes. */
function Docked({ onEnd }: { onEnd: () => void }) {
  useEffect(() => {
    const t = setTimeout(() => {
      closeDocking()
      onEnd()
    }, 900)
    return () => clearTimeout(t)
  }, [onEnd])
  return (
    <Modal title="Podział wpływu z XTB" width={420} testId="docking-done">
      <div className="relative flex flex-col items-center gap-1 py-4">
        <span className="animate-event-in text-[14px] font-semibold text-accent">Podzielono</span>
        <span className="h-px w-full origin-left animate-sweep bg-accent" />
      </div>
    </Modal>
  )
}

function DockingWindow({ d, onDocked }: { d: Delivery; onDocked: () => void }) {
  const fleet = useFleet()
  const compact = useContext(CompactContext)
  // The phone without ICTTJ's folder read: shown, nothing written (the pools are not known here – D109).
  const elsewhere = useIctj((s) => compact && s.snap.status !== 'ok')
  const readOnly = useFolderLocked() || elsewhere
  // An entry before the start or its account's opening balance (DOK-3 – opened from a notification of before): shown, never split.
  const refusal = splitRefusal(d)
  // A double tap writes once (the phone): „Zadokuj”, and each of the footer's other writes by its key.
  const once = useTapGuard()
  const tap = useTapOnce()
  const parts = useEngineParts()
  const goalsAll = useRecordList('goals')
  const goals = useMemo(() => byPriority(goalsAll.filter((g) => !g.archived)), [goalsAll])
  // The operation the docking is about: the paired one, or the one it would create on Portfel XTB.
  // An inflow typed on Portfel XTB is the payout it docks as (B69).
  const tx = useMemo(() => (d.transaction ? asPayout(d.transaction) : walletOperation(d, new Date().toISOString())), [d])
  const firewallOn = useData((s) => s.fi?.settings.orders.firewall ?? true)
  const preview = useMemo(() => {
    const input = fleetInputNow()
    return input ? withDocking(input, tx, dockingOf(d, tx, null, new Date().toISOString())) : null
    // What the engine reads: a change of it (an import) proposes again – never the minute (W28).
  }, [d, tx, parts])
  const moves = preview?.log.find((e) => e.txId === tx.id)?.moves ?? {}
  const proposal: SplitDraft = { hull: Math.max(0, moves.hull ?? 0), goals: Object.fromEntries(Object.entries(moves.goals ?? {}).filter(([, v]) => v > 0)), taxHold: Math.max(0, moves.taxHold ?? 0) }
  // A docked delivery opens with the split it was docked with (null = the docking order); a goal archived since is
  // left out – its part goes back to the shields. An amount changed since (B59): the split fitted to it, as the engine.
  const stored = d.state === 'docked' ? d.docking?.split : null
  const storedTotal = stored ? stored.shields + stored.hull + stored.taxHold + Object.values(stored.goals).reduce((a, b) => a + b, 0) : 0
  // The engine splits the operation's amount (the bank's, when it differs from the entry's) – so do the window and the
  // docking it saves (`dockingOf`).
  const docked = Math.abs(tx.amount)
  const [draft, setDraft] = useState<SplitDraft | null>(() => {
    if (!stored) return null
    const fit = fitSplit(docked, { hull: stored.hull, taxHold: stored.taxHold, goals: Object.fromEntries(Object.entries(stored.goals).filter(([id]) => goals.some((g) => g.id === id))) })
    return { hull: fit.hull, goals: fit.goals, taxHold: fit.taxHold }
  })
  const split = draft ?? proposal
  const others = split.hull + split.taxHold + Object.values(split.goals).reduce((a, b) => a + b, 0)
  const shields = docked - others
  const over = shields < 0
  const firewall = d.direction === 'out' && !!preview?.alarms.some((a) => a.kind === 'firewall' && a.txId === tx.id)
  const e = d.entry
  const waiting = d.state === 'waiting'
  const until = e ? addWorkingDays(e.date, PAIR_WORKING_DAYS) : null
  // Waiting past its window (DO sp. 3): a newer file of the bank decides – never „czeka na import do” a day gone by.
  const waitText = waitingText(d, until)
  const showTax = e?.pool === 'tax' || split.taxHold > 0
  const edit = (patch: Partial<SplitDraft>) => setDraft({ ...split, ...patch })
  // The effect in one line (UX-52): the layers before this docking are the preview's less its own moves; a split typed here
  // changes only what the engine's proposal split – the sum of the delivery stays.
  const effect = useMemo(() => {
    if (!preview) return null
    const typedGoals = Object.values(split.goals).reduce((a, b) => a + b, 0)
    const change =
      d.direction === 'in' && draft
        ? { shields, hull: split.hull, goals: typedGoals, taxHold: split.taxHold }
        : { shields: moves.shields ?? 0, hull: moves.hull ?? 0, goals: Object.values(moves.goals ?? {}).reduce((a, b) => a + b, 0), taxHold: moves.taxHold ?? 0 }
    const shieldsAfter = preview.shields.amount - (moves.shields ?? 0) + change.shields
    const hullAfter = preview.hull.amount - (moves.hull ?? 0) + change.hull
    return dockEffectText(
      { shields: { before: preview.shields.amount - (moves.shields ?? 0), after: shieldsAfter }, hull: { before: preview.hull.amount - (moves.hull ?? 0), after: hullAfter }, goals: change.goals, taxHold: change.taxHold },
      zl
    )
  }, [preview, moves, draft, split, shields, d.direction])
  // „Wycofaj dokowanie” (AP-9): what it would remove – a docked delivery only.
  const undo = undockingOf(d)
  const noteCount = [
    !e && d.entryGone,
    d.walletTyped && d.transaction,
    !e && d.missingEntry && !d.entryGone,
    e && d.near && d.transaction,
    e && d.poolChanged && d.docking,
    stored && storedTotal !== docked
  ].filter(Boolean).length

  const dock = () =>
    once(() => {
      if (over || readOnly) return false
      if (!dockDelivery(d, d.direction === 'in' ? draft : null)) return false
      onDocked()
      return true
    })

  return (
    <Modal
      title="Podział wpływu z XTB"
      width={560}
      onClose={closeDocking}
      testId="docking-dialog"
      footer={
        <>
          {/* At the footer's left, away from „Anuluj” and „Zadokuj”; „Cofnij” in the toast brings the entry back (UX-9). */}
          {e && d.state !== 'docked' && (
            <button
              className="btn"
              disabled={readOnly}
              onClick={() =>
                tap(`skip:${d.key}`, () => {
                  if (!skipDelivery(d)) return false
                  closeDocking()
                  return true
                })
              }
              title={
                d.transaction
                  ? 'Wpis bez puli: wpływ w banku zostaje w budżecie zwykłą kolejnością podziału (bez przypominania o wpisie w ICTTJ)'
                  : 'Te pieniądze nie trafiły do budżetu (np. wypłata na inne konto) – FI nie będzie ich dzielić'
              }
              data-testid="docking-skip"
            >
              Pomiń wpis
            </button>
          )}
          {d.state === 'docked' && d.docking && <HistoryButton kind="dockings" id={d.docking.id} current={d.docking} small />}
          {undo && (
            <button
              className="btn"
              disabled={readOnly}
              onClick={() =>
                tap(`undock:${d.key}`, () => {
                  if (!undockDelivery(d)) return false
                  closeDocking()
                  return true
                })
              }
              title={undo.transactions.length ? 'Usuwa podział i jego operację na Portfelu XTB – wpływ wraca do podziału („Cofnij” w powiadomieniu)' : 'Usuwa podział – operacja z banku zostaje i czeka na ponowny podział („Cofnij” w powiadomieniu)'}
              data-testid="docking-undock"
            >
              Cofnij podział
            </button>
          )}
          <span className="flex-1" />
          <button className="btn" onClick={closeDocking}>
            Anuluj
          </button>
          {!refusal && (
            <button className="btn btn-accent" disabled={readOnly || over} onClick={dock} data-testid="docking-confirm">
              {d.state === 'docked' ? 'Zapisz podział' : d.transaction ? 'Podziel' : 'Podziel na Portfelu XTB'}
            </button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-3 text-[12px]">
        {refusal && (
          <p className="border-l-2 border-warn pl-2 text-muted" data-testid="docking-before-start">
            {refusal}
          </p>
        )}
        {elsewhere && (
          <p className="border-l-2 border-warn pl-2 text-muted" data-testid="docking-elsewhere">
            {DOCK_ELSEWHERE} – podzielisz ten wpływ na komputerze albo po wybraniu folderu w Telefon → Folder ICT Trade Journal.
          </p>
        )}
        <section className="flex items-baseline gap-2" data-testid="docking-source">
          <span className="label w-[70px] shrink-0">Źródło</span>
          <span className="min-w-0 flex-1 text-fg-strong">
            {/* One day of the money (MO.7): the bank's below – the entry's day said as the entry's. */}
            {e ? (e.kind === 'withdrawal' ? 'Wypłata z ICTTJ' : 'Dopłata do konta maklerskiego w ICTTJ') : d.direction === 'out' ? 'Wypływ do XTB' : 'Wpływ z XTB'} · {e && d.transaction && d.transaction.date !== d.date ? `wpis z ${plDate(d.date)}` : plDate(d.date)}
            {e && (
              <span className="ml-1.5">
                <Badge tone="accent" title="Pula wpisu w ICTTJ">
                  {ICTJ_POOL_LABEL[e.pool]}
                </Badge>
              </span>
            )}
            {e?.note && <span className="ml-1 text-muted">„{e.note}”</span>}
          </span>
          <span className={cx('num text-[14px]', d.direction === 'in' ? 'text-up' : 'text-fg-strong')}>{d.direction === 'in' ? '+' : '−'}{zl(d.amount)}</span>
        </section>
        {d.extra.length > 0 && (
          <p className="flex flex-wrap items-baseline gap-2 border-l-2 border-down pl-2 text-muted" data-testid="docking-extra">
            Ten wpis podzielono {d.extra.length + 1} razy (np. na dwóch komputerach przed synchronizacją) – pieniądze liczą się podwójnie.
            <button className="text-accent hover:underline" disabled={readOnly} onClick={() => tap(`extra:${d.key}`, () => removeExtraDockings(d))} data-testid="docking-extra-remove">
              Usuń nadmiarowe
            </button>
          </p>
        )}

        {/* Never split (DOK-3): no account, split or effect – only the word above. */}
        {!refusal && (
          <section className="flex items-baseline gap-2" data-testid="docking-account">
            <span className="label w-[70px] shrink-0">Konto</span>
            {d.transaction ? (
              <span className="text-fg-strong">
                {fleet?.accounts.find((a) => a.id === d.transaction!.accountId)?.name ?? 'konto'} – {d.direction === 'in' ? 'wpływ' : 'wypływ'} {plDate(d.transaction.date)}
                {d.transaction.counterparty && <span className="text-muted"> ({d.transaction.counterparty})</span>}
                {/* A pair of nearly the amount (B22) is the user's to confirm – „Podziel” – or to refuse (D146): the payout looks
                    further, the operation is an inflow from XTB of its own; nothing in ICTTJ changes. */}
                {e && d.near && (
                  <button
                    type="button"
                    className="ml-2 text-[12px] font-normal text-accent hover:underline disabled:opacity-50"
                    disabled={readOnly}
                    onClick={() => tap(`not-pair:${d.key}`, () => notThePair(d))}
                    title="Ta operacja w banku to nie pieniądze tego wpisu – FI nie połączy ich znowu, a wpis poszuka dalej (inna operacja, import z banku albo Portfel XTB)"
                    data-testid="docking-not-pair"
                  >
                    to nie ta para
                  </button>
                )}
              </span>
            ) : (
              <span className="flex flex-col">
                <span className="text-fg-strong">Portfel XTB – nowa operacja z dnia {plDate(d.date)}</span>
                <span className="text-[12px] text-muted">
                  {/* The direction's own words (N43): a return goes out to XTB. */}
                  {d.direction === 'out'
                    ? waiting
                      ? `Wypływu do XTB w mBanku jeszcze nie ma – ${waitText}. Jeśli pieniądze poszły z Portfela XTB, podziel teraz.`
                      : `W mBanku nie ma tego wypływu do XTB po ${PAIR_WORKING_DAYS} dniach roboczych – najpewniej z Portfela XTB. Potwierdź albo poczekaj na import.`
                    : waiting
                      ? d.unseen
                        ? 'W mBanku nie ma tego wpływu z XTB, a historia banku zaczyna się po początku okna pary (przed startem budżetu albo saldem otwarcia konta). Jeśli pieniądze poszły na Portfel XTB, podziel teraz; jeśli wpłynęły wcześniej – pomiń wpis.'
                        : `Wpływ z XTB w mBanku jeszcze nie przyszedł – ${waitText}. Jeśli pieniądze poszły na Portfel XTB, podziel teraz.`
                      : `W mBanku nie ma tej kwoty od XTB po ${PAIR_WORKING_DAYS} dniach roboczych – najpewniej Portfel XTB. Potwierdź albo poczekaj na import.`}
                </span>
              </span>
            )}
          </section>
        )}

        {refusal ? null : d.direction === 'in' ? (
          <section className="flex flex-col gap-1" data-testid="docking-split">
            <div className="flex items-baseline">
              <span className="label flex-1">Podział</span>
              {draft && (
                <button className="text-[12px] text-accent hover:underline" onClick={() => setDraft(null)} data-testid="docking-reset">
                  przywróć propozycję
                </button>
              )}
            </div>
            <Row label="Bufor płynności" sub={e?.pool === 'goals' ? 'czego cele nie potrzebują' : 'na pensje (reszta)'}>
              <span className={cx('num', over ? 'text-down' : 'text-fg-strong')} data-testid="docking-shields">
                {zl(shields)}
              </span>
            </Row>
            <Row label="Fundusz awaryjny" sub="rezerwa">
              <AmountField className="w-[120px]" value={split.hull} onChange={(v) => edit({ hull: v ?? 0 })} aria-label="Do funduszu" data-testid="docking-hull" />
            </Row>
            {goals.map((g) => (
              <GoalRow key={g.id} goal={g} value={split.goals[g.id] ?? 0} onChange={(v) => edit({ goals: { ...split.goals, [g.id]: v } })} />
            ))}
            {showTax && (
              <Row label="Podatek" sub="poza budżetem, na PIT-38">
                <AmountField className="w-[120px]" value={split.taxHold} onChange={(v) => edit({ taxHold: v ?? 0 })} aria-label="Na podatek" data-testid="docking-tax" />
              </Row>
            )}
            {over && <p className="text-down">Podział przekracza kwotę wpływu o {zl(-shields)}.</p>}
            {!draft && (
              <p className="text-[12px] text-dim" data-testid="docking-proposal">
                Propozycja według kolejności podziału{e?.pool === 'goals' ? ' – pula Cele: prosto do celów, najpierw cele z prognozy ICTTJ' : e?.pool === 'tax' ? ' – pula Podatek: poza budżetem' : ''}
                {/* The layers of the inflow's day (DO sp. 4): an earlier day's state, not today's. */}
                {fleet && tx.date < fleet.today ? `, na stan warstw z dnia wpływu (${plDate(tx.date)})` : ''}.
                {/* A pair not docked yet (AP-12): the engine counts it by the entry's pool already – the docking confirms it. */}
                {d.state === 'pending' && e && d.transaction && !d.docking && ' Do podziału: te pieniądze już są w warstwach według puli wpisu – „Podziel” potwierdzi ten podział.'}
              </p>
            )}
          </section>
        ) : (
          <section className={cx('border-l-2 pl-2', firewall ? 'border-down text-down' : 'border-up text-muted')} data-testid="docking-firewall">
            {e?.pool === 'tax'
              ? 'Zwrot z puli Podatek: wraca z rezerwy na PIT-38, nie z budżetu.'
              : !firewallOn
                ? 'Firewall wyłączony – dopłata bez sprawdzania bufora i funduszu.'
                : firewall
                ? 'Firewall: dopłata do konta tradingowego, gdy bufor albo fundusz nie są pełne – wbrew regule (Alert).'
                : 'Dopłata z „wolnego do decyzji” przy pełnym buforze i funduszu – zgodnie z regułą.'}
          </section>
        )}
        {/* What the docking does to the layers, in one line – the engine's preview (UX-52). */}
        {effect && !refusal && (
          <p className="border-t border-line pt-1.5 text-fg-strong" data-testid="docking-effect">
            Skutek: {effect}.
          </p>
        )}
        {noteCount > 0 && (
          <details className="text-[12px]" data-testid="docking-notes">
            <summary className="cursor-pointer select-none text-[12px] text-accent" data-testid="docking-notes-toggle">
              Uwagi do tego wpływu ({noteCount})
            </summary>
            <div className="mt-1.5 flex flex-col gap-2">
              {!e && d.entryGone && (
                <p className="border-l-2 border-warn pl-2 text-muted" data-testid="docking-entry-gone">
                  {/* A top-up as well (DOK-2): split again, it goes by the rule of a top-up. */}
                  {d.direction === 'out'
                    ? 'Wpis tej dopłaty usunięto w ICTTJ – pula, z którą ją podzielono, już nie obowiązuje. Podziel ponownie (zwykłą regułą dopłaty) albo dopisz wpis w ICTTJ: FI połączy go sama.'
                    : 'Wpis tej wypłaty usunięto w ICTTJ – pula, z którą ją podzielono, już nie obowiązuje. Podziel ponownie (zwykłą kolejnością) albo dopisz wpis w ICTTJ: FI połączy go sama.'}
                </p>
              )}
              {d.walletTyped && d.transaction && (
                <p className="border-l-2 border-warn pl-2 text-muted" data-testid="docking-wallet-typed">
                  Na Portfelu XTB jest już wpływ {zl(d.transaction.amount)} z {plDate(d.transaction.date)} – „Podziel” zrobi z niego tę wypłatę (bez drugiej operacji).
                </p>
              )}
              {!e && d.missingEntry && !d.entryGone && <p className="border-l-2 border-warn pl-2 text-muted">Bez wpisu w ICTTJ – dzieli się zwykłą kolejnością. Dopisz tę wypłatę w ICTTJ (z pulą): FI połączy ją sama.</p>}
              {e && d.near && d.transaction && (
                <p className="border-l-2 border-warn pl-2 text-muted" data-testid="docking-near">
                  W banku jest wpływ z XTB z {plDate(d.transaction.date)} na {zl(Math.abs(d.transaction.amount))} – różni się od wpisu o {zl(Math.abs(Math.abs(d.transaction.amount) - d.amount))} (przewalutowanie, prowizja, literówka?). „Podziel” połączy je: liczy się kwota z banku; jeśli to nie pieniądze tego wpisu – „to nie ta para”.
                </p>
              )}
              {e && d.poolChanged && d.docking && (
                <p className="border-l-2 border-warn pl-2 text-muted" data-testid="docking-pool-changed">
                  Pula wpisu zmieniła się w ICTTJ po podziale (było: {d.docking.pool ? ICTJ_POOL_LABEL[d.docking.pool] : 'bez puli'}) – „Zapisz podział” podzieli z obecną pulą.
                </p>
              )}
              {stored && storedTotal !== docked && (
                <p className="border-l-2 border-warn pl-2 text-muted" data-testid="docking-split-fitted">
                  Kwota operacji zmieniła się po podziale (było {zl(storedTotal)}, jest {zl(docked)}) – podział dopasowany do niej: podatek, fundusz, cele, reszta do bufora. „Zapisz podział” go utrwali.
                </p>
              )}
            </div>
          </details>
        )}
      </div>
    </Modal>
  )
}

function Row({ label, sub, children }: { label: string; sub: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 border-b border-line/60 py-0.5">
      <span className="w-[150px] truncate text-fg-strong">{label}</span>
      <span className="min-w-0 flex-1 truncate text-[12px] text-dim">{sub}</span>
      {children}
    </div>
  )
}

function GoalRow({ goal, value, onChange }: { goal: Goal; value: number; onChange: (v: number) => void }) {
  return (
    <Row label={goal.name} sub={goal.source === 'ictj' ? 'cel z prognozy ICTTJ' : 'cel własny'}>
      <AmountField className="w-[120px]" value={value} onChange={(v) => onChange(v ?? 0)} aria-label={`Do celu ${goal.name}`} data-testid="docking-goal" />
    </Row>
  )
}
