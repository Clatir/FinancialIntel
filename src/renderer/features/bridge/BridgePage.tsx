import { useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useShallow } from 'zustand/shallow'
import { arrangeBriefing, briefing, briefingSpeech, confirmationsOf, dailyBias, importsOf, type BriefingItem, type BriefingRow, type DailyBias } from '@shared/calc/briefing'
import { daysBetween } from '@shared/calc/dates'
import { financersText, memberName, payerOf } from '@shared/calc/household'
import { dockingsByTx, HULL_TOLERANCE_PCT, hullCountsFull, type FleetState } from '@shared/calc/fleet'
import { sum } from '@shared/calc/operations'
import { amountTone, newestOperations, noNarrowing } from '@shared/operationsView'
import { plural, rangeText } from '@shared/format'
import type { DetachEvent } from '@shared/api'
import { bankLags, bankToText, type BankLag } from '@shared/import/bankFiles'
import { listOf, useData, useFolderLocked } from '../../store/data'
import { useFleet } from '../../store/fleet'
import { useMachine } from '../../store/machine'
import { useHostedDetach, useDetach, type DetachSpec } from '../../store/detach'
import { useRecordList } from '../../store/records'
import { focusRecord, navigate } from '../../store/ui'
import { openBankFile, useNewBankFiles } from '../../store/bankFiles'
import { api } from '../../lib/api'
import { AMOUNT_TONE_CLASS } from '../../lib/amountTone'
import { AMOUNT_MASK, amountsHidden, plnText, signedPln } from '../../components/fields'
import { Meter } from '../../components/meters'
import { Columns } from '../../components/layout'
import { IconChevronRight } from '../../components/icons'
import { CompactContext, Empty, Panel, cx, usePanelFill } from '../../components/ui'
import { countLabel, dayLabel, plDate } from '../../lib/format'
import { usePolishVoice } from '../../lib/voice'
import { KEYS } from '../../components/shortcuts'
import { useAccounts, useCategories } from '../operations/pickers'
import { openOperation, openRefundables, selectOperation, showFilter } from '../operations/state'
import { EnvelopeBars, monthElapsed, showEnvelope } from '../month/EnvelopeBars'
import { IncomePanel } from '../month/IncomePanel'
import { topUpHull, usePlans } from '../month/actions'
import { startWizard } from '../wizard/state'
import { DockPanel } from '../dock/DockPanel'
import { accountOfLine, BalanceCheck } from '../balances/BalanceCheck'
import { CashRepay } from '../household/CashRepay'
import { CashStartOffer } from './CashStartOffer'
import { openDocking, useDeliveries } from '../dock/state'
import { useCargoDays, useCargoPlanned, useCargoStatuses, useCargoWatch } from '../cargo/status'
import { openSensor } from '../sensors/open'
import { useAnomalies, useReturns } from '../sensors/state'
import { useFuture } from '../radar/future'
import { useIctj } from '../../store/ictj'
import { useMembers } from '../household/actions'
import { WealthMini } from '../intel/charts'
import { useWealth } from '../intel/wealth'
import { CAP_REASON, capNote, deliveryWhy, energyWhy, rangeWhy, targetsWhy, type WhyLine } from '@shared/calc/why'
import { glossaryOf } from '@shared/glossary'
import { HOUSE_MEMBER_ID } from '@shared/schema'
import { useInboxCount } from '../../store/inboxCount'
import { EveningReport } from '../evening/EveningReport'
import { monthBarOf, nextMonthAllowance, tomorrowAllowance } from './monthBar'
import { openSettlements, settlementsShown } from '../radar/settlements'

const zl = (grosze: number) => `${plnText(grosze)} zł`
// Cut down (N56): never the threshold of a class the ship has not reached.
const fmtRange = rangeText

/** What the bridge's panels draw – in the main window and in their own windows (D45) alike, as plain JSON. */
export type BridgeFleet = Pick<
  FleetState,
  'today' | 'month' | 'plan' | 'started' | 'total' | 'shields' | 'hull' | 'goals' | 'energy' | 'tanks' | 'taxHold' | 'deposit' | 'toDock' | 'loot' | 'costs' | 'range' | 'shipClass' | 'cargo' | 'envelopes' | 'daily' | 'debt'
> & {
  /** „Skąd ta liczba?” (F29): the layers' targets as set and the last docked delivery's split (AP-26, PR sp. 2). */
  layers: { shieldSalaries: number; hullMonths: number }
  lastDelivery: { date: string; lines: WhyLine[] } | null
  /** The firewall order on (D23): off – the top-ups of XTB go unchecked, the ship's state says so (AP-17, DW.12). */
  firewall: boolean
}

const DEFAULT_LAYERS = { shieldSalaries: 3, hullMonths: 6 }

/** The operations with a docking record (AP-26, PR sp. 2): „ostatnia dostawa” only of those – the same test while they stay. */
function useDocked(): (txId: string) => boolean {
  const dockings = useData((s) => s.records.dockings)
  return useMemo(() => {
    const ids = dockingsByTx(listOf(dockings))
    return (txId: string) => ids.has(txId)
  }, [dockings])
}

export const bridgeFleet = (f: FleetState, layers: { shieldSalaries: number; hullMonths: number } = DEFAULT_LAYERS, firewall = true, docked?: (txId: string) => boolean): BridgeFleet => ({
  month: f.month,
  plan: f.plan,
  layers: { shieldSalaries: layers.shieldSalaries, hullMonths: layers.hullMonths },
  firewall,
  lastDelivery: deliveryWhy(f.log, (id) => f.goals.find((g) => g.id === id)?.name ?? 'cel', docked),
  today: f.today,
  started: f.started,
  total: f.total,
  shields: f.shields,
  hull: f.hull,
  goals: f.goals,
  energy: f.energy,
  tanks: f.tanks,
  taxHold: f.taxHold,
  deposit: f.deposit,
  toDock: f.toDock,
  loot: f.loot,
  costs: f.costs,
  range: f.range,
  shipClass: f.shipClass,
  cargo: f.cargo,
  envelopes: f.envelopes,
  daily: f.daily,
  debt: f.debt
})

/** A detached panel of the bridge (`features/detach/DetachedApp.tsx`). */
export type BridgeDetachProps =
  | { panel: 'briefing'; fleet: BridgeFleet; items: BriefingItem[]; reports?: number; bank?: BankLag[] }
  | { panel: 'state'; fleet: BridgeFleet }
  | { panel: 'envelopes'; rows: BridgeFleet['envelopes']; labels: Record<string, string>; elapsed?: number; month?: string }

/**
 * Where a click on the bridge leads: a briefing line (by its kind; its key names a delivery, a container), the cargo's
 * mass, Meldunki, an envelope (`<month>:<category>` – its operations, UX-34).
 */
type BridgeTarget = BriefingItem['kind'] | 'cargo' | 'inbox' | 'envelope'

function openTarget(t: BridgeTarget, key?: string): void {
  // A fee overdue (UX-30): its container in Ładownia – its late dues there (`cargo:<container>:<due>`).
  if (t === 'cargo' && key?.startsWith('cargo:')) focusRecord('container', key.split(':')[1]!, { page: 'cargo' })
  else if (t === 'asteroid' || t === 'cargo') navigate({ page: 'cargo' })
  else if (t === 'envelope' && key) {
    const at = key.indexOf(':')
    showEnvelope(key.slice(0, at), key.slice(at + 1))
  }
  // A new file of mBank (F14): opened in Import at once.
  else if (t === 'import' && key?.startsWith('bankfile:')) void openBankFile(key.split(':')[1]!)
  else if (t === 'import') navigate({ page: 'import' })
  else if (t === 'balances') navigate({ page: 'settings', tab: 'accounts' })
  else if (t === 'start') startWizard()
  else if (t === 'dock') {
    navigate({ page: 'bridge' })
    if (key?.startsWith('dock:')) openDocking(key.slice('dock:'.length))
  } else if (t === 'ictj') navigate({ page: 'settings', tab: 'ictj' })
  else if (t === 'loan' || t === 'pit38' || t === 'plan' || t === 'account') navigate({ page: 'radar' })
  else if (t === 'end' || t === 'recurring') navigate({ page: 'cargo' })
  // An unknown signal, a return late (F31, F34): their operation.
  else if (t === 'anomaly' || t === 'return') openSensor(key)
  // A container's new price or its quiet (F9): that container (its id is the key's second part).
  else if (t === 'price' || t === 'dead') {
    const id = key?.split(':')[1]
    if (id) focusRecord('container', id, { page: 'cargo' })
    else navigate({ page: 'cargo' })
  }
  // „X: do oddania …” (AP-19, AF-58): that member's purchases still to be paid back (`house:<member>:<since>`).
  else if (t === 'house') openRefundables(key?.split(':')[1] ?? null)
  else if (t === 'alarm') openAlarm(key)
  // The matters older than 30 days (AP-16): only in Meldunki.
  else if (t === 'inbox') navigate({ page: 'inbox' })
  else navigate({ page: 'month' })
}

/**
 * An alarm of the briefing opens where it is decided (N28) – its kind and operation are in its key
 * (`alarm:<kind>:<ref>[:<txId>]:<month>`): the cargo's mass and a tank short → Ładownia, a correction or a top-up of XTB
 * against the firewall → that operation, the envelopes, the salary, the shields and the energy → Plan miesiąca.
 */
function openAlarm(key: string | undefined): void {
  const parts = key?.split(':') ?? []
  const kind = parts[1]
  const txId = parts.length === 5 ? parts[3] : undefined
  if (kind === 'cargo-over' || kind === 'sinking-short') return navigate({ page: 'cargo' })
  if (kind === 'correction' || kind === 'firewall') {
    const tx = txId ? useData.getState().records.transactions[txId]?.record : undefined
    if (tx) return openOperation(tx)
    return navigate({ page: 'operations' })
  }
  navigate({ page: 'month' })
}

/** A click in a detached panel: the main window goes there. */
const onBridgeEvent = (e: DetachEvent) => {
  if (e.type === 'open' && typeof e.target === 'string') openTarget(e.target as BridgeTarget, typeof e.key === 'string' ? e.key : undefined)
}
const emitTarget = (target: BridgeTarget, key?: string) => void api.detachEmit({ type: 'open', target, ...(key ? { key } : {}) })

type BridgePanel = BridgeDetachProps['panel']
/** The bridge's panels that open in their own window, by their name (the panel's key is `bridge:<name>`). */
const DETACHED_PANELS: Record<string, BridgePanel> = { 'Podsumowanie dnia': 'briefing', 'Stan budżetu': 'state', Koperty: 'envelopes' }

/**
 * The detached panels' specs, one for the page and the host (B27): their data and clicks are served by
 * `BridgeDetachHost` – the panels on the bridge only open and close the windows.
 */
function useBridgeSpecs(fleet: FleetState | null, items: BriefingItem[], reports: number): Record<BridgePanel, DetachSpec> | null {
  const cats = useCategories()
  const layers = useData((s) => s.fi?.settings.layers)
  const firewall = useData((s) => s.fi?.settings.orders.firewall ?? true)
  const docked = useDocked()
  const view = useMemo(() => (fleet ? bridgeFleet(fleet, layers, firewall, docked) : null), [fleet, layers, firewall, docked])
  const labels = useMemo(() => Object.fromEntries((fleet?.envelopes ?? []).map((e) => [e.categoryId, cats.label(e.categoryId)])), [fleet, cats])
  const bank = useBankLags(fleet?.today)
  return useMemo(() => {
    if (!view) return null
    const spec = (title: string, props: BridgeDetachProps): DetachSpec => ({ kind: 'bridge', title, props, onEvent: onBridgeEvent, hosted: true })
    return {
      briefing: spec(`Podsumowanie dnia – ${dayLabel(view.today)}`, { panel: 'briefing', fleet: view, items, reports, bank }),
      state: spec('Stan budżetu', { panel: 'state', fleet: view }),
      envelopes: spec('Koperty', { panel: 'envelopes', rows: view.envelopes, labels, elapsed: monthElapsed(view.today), month: view.month })
    }
  }, [view, items, labels, reports, bank])
}

/**
 * The bridge's detached windows (D45, B27), in the main window whatever page it shows: their data follows every
 * change (also after midnight) and every click leads the main window – the bridge may be long left.
 */
export function BridgeDetachHost() {
  const keys = useDetach(useShallow((s) => Object.keys(s.open).filter((k) => k.startsWith('bridge:'))))
  return keys.length ? <BridgeDetachSender keys={keys} /> : null
}

function BridgeDetachSender({ keys }: { keys: string[] }) {
  const fleet = useFleet()
  const items = useBriefingItems(fleet)
  const reports = useInboxCount()
  const specs = useBridgeSpecs(fleet, items, reports)
  return (
    <>
      {keys.map((k) => {
        const panel = DETACHED_PANELS[k.slice('bridge:'.length)]
        return panel ? <HostedPanel key={k} panelKey={k} spec={specs?.[panel] ?? null} /> : null
      })}
    </>
  )
}

function HostedPanel({ panelKey, spec }: { panelKey: string; spec: DetachSpec | null }) {
  useHostedDetach(panelKey, spec ? { kind: spec.kind, title: spec.title ?? '', props: spec.props } : null, onBridgeEvent)
  return null
}

/** The briefing read aloud with a Polish voice of the system (D49), when the system has one. */
function speak(text: string): boolean {
  const synth = window.speechSynthesis
  if (!synth) return false
  synth.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'pl-PL'
  const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith('pl'))
  if (voice) u.voice = voice
  synth.speak(u)
  return true
}

/** The weeks of the wealth curve on the bridge (N58): half a year – the whole history, the structure and the drawdown in Wywiad. */
const BRIDGE_WEEKS = 26

/**
 * The wealth curve's last half-year (N58, spec „Ekrany”): the money on the budget's accounts at each week's end – said in
 * its title (UX-66: Wywiad's curve has a choice of base); the layout's name stays „Krzywa majątku”.
 */
function BridgeWealth({ today }: { today: string }) {
  // The phone has no keys (X-3): its title without them (a screen reader says it).
  const compact = useContext(CompactContext)
  return (
    <Panel
      title="Krzywa majątku (na kontach)"
      name="Krzywa majątku"
      testId="bridge-wealth"
      actions={
        <button className="text-[13px] font-semibold text-accent hover:underline" onClick={() => navigate({ page: 'intel' })} title={compact ? 'Cała historia, struktura i spadek od szczytu – Analizy' : 'Cała historia, struktura i spadek od szczytu – Analizy (Ctrl+9)'} data-testid="bridge-wealth-open">
          Analizy →
        </button>
      }
    >
      <BridgeWealthChart today={today} />
    </Panel>
  )
}

/** The panel's content – computed only while it is shown (a collapsed or hidden panel renders nothing inside). */
function BridgeWealthChart({ today }: { today: string }) {
  const wealth = useWealth(today)
  const fill = usePanelFill()
  const points = useMemo(() => wealth.points.slice(-(BRIDGE_WEEKS + 1)), [wealth])
  const first = points[0]
  const last = points.at(-1)
  if (points.length < 3 || !first || !last) return <Empty>Za mało danych – krzywa pojawi się po dwóch tygodniach historii.</Empty>
  const change = last.value - first.value
  // D119 (the mock's mini card): the amount and the change above a small chart without axes; the structure and the drop from the
  // peak are Analizy's.
  return (
    <div className={cx('flex flex-col gap-2', fill && 'min-h-0 flex-1')}>
      <div className="flex flex-col gap-0.5">
        <span className="text-[12px] text-muted">Na kontach budżetu</span>
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <span className="num text-[20px] font-semibold text-fg-strong" data-testid="bridge-wealth-amount">
            {zl(last.value)}
          </span>
          <span className={cx('num text-[13px] font-semibold', amountsHidden() || change === 0 ? 'text-muted' : change < 0 ? 'text-down' : 'text-accent')} data-testid="bridge-wealth-change">
            {signedPln(change)} zł
          </span>
          <span className="text-[13px] text-muted">od {dayLabel(first.date)}</span>
        </div>
      </div>
      <WealthMini points={points} testId="bridge-wealth-chart" />
    </div>
  )
}

/**
 * Pulpit (spec, „Ekrany”; 6a): the title and „Nowa operacja” are the page bar's. The strip „Na dziś zostało” over the
 * panels: the envelopes, the latest operations and the wealth curve at the left; what is to do, the state of the budget,
 * the accounts, the docking and the household at the right. The metaphor always with the real name and the amount (D34).
 */
export function BridgePage() {
  const fleet = useFleet()
  const fi = useData((s) => s.fi)
  if (!fleet || !fi) return <Empty>Wczytywanie…</Empty>
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="page-bridge">
      {/* The evening report over the briefing too (UX-5): after its hour the app opens here, not in Operacje. */}
      <EveningReport />
      <div className="min-h-0 flex-1 overflow-auto">
        <BridgePanels />
      </div>
    </div>
  )
}

/** The day's rating by its word (D117): the engine's `dailyBias` – good / calm / hard. */
const BIAS_TEXT: Record<DailyBias, string> = { bullish: 'dobry', neutral: 'spokojny', bearish: 'trudny' }
const BIAS_HINT = 'Ocena dnia: dobry – budżet na dziś co najmniej podstawowy i koperty w planie; trudny – budżet na dziś poniżej połowy podstawowego albo bufor poniżej minimum; w innym razie spokojny.'

/** A figure of the strip: its name over its value. */
function StripStat({ label, value, note, testId }: { label: string; value: ReactNode; note?: string; testId?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1" data-figure="">
      <span className="text-[13px] text-muted">{label}</span>
      <span className="num text-[16px] font-semibold text-fg-strong" data-testid={testId}>
        {value}
      </span>
      {note && <span className="text-[13px] text-muted">{note}</span>}
    </div>
  )
}

/** The accounts whose bank's files end before yesterday (`bankLags`). */
function useBankLags(today: string | undefined): BankLag[] {
  const settings = useData((s) => s.fi?.settings)
  return useMemo(() => (settings && today ? bankLags(settings, today) : []), [settings, today])
}

/** Up to which day the bank's files reach, under today's amount (D167): the purchases after it are not in the amount yet. */
function BankTo({ bank, today }: { bank: readonly BankLag[]; today: string }) {
  if (!bank.length) return null
  return (
    <span className="text-[13px] text-muted" title="Zakupy z późniejszych dni, których nie wpisano, nie są jeszcze odjęte od tej kwoty." data-testid="bridge-bank-to">
      {bankToText(bank, today)}
    </span>
  )
}

/**
 * „Na dziś zostało” (6a): today's energy as the hero figure on the tint strip with the day's allowance, what is spent
 * today and the allowance from tomorrow – the engine's numbers (`daily`, `tomorrowAllowance`; on the month's last day the
 * new month's basic one, `nextMonthAllowance`). Only a started budget;
 * „skąd ta liczba?” opens the lines of the figure inside the strip.
 */
function DayStrip({ fleet }: { fleet: BridgeFleet }) {
  const [why, setWhy] = useState(false)
  // The phone (6a): the hero figure over the three others in one row.
  const compact = useContext(CompactContext)
  const plans = usePlans()
  const containers = useRecordList('containers')
  const categories = useData((s) => s.fi?.settings.categories)
  const bank = useBankLags(fleet.today)
  if (!fleet.started) return null
  const d = fleet.daily
  const tomorrow = tomorrowAllowance(fleet)
  // The month's last day (D149): tomorrow is a new month – its „Podstawowy przydział”.
  const newMonth = categories ? nextMonthAllowance(fleet, plans, containers, categories) : null
  const next = newMonth ?? tomorrow
  return (
    <section aria-label="Na dziś" className={cx('flex flex-col gap-3 rounded-lg bg-tint', compact ? 'p-4' : 'px-6 py-5')} data-testid="bridge-day">
      <div className={cx('grid items-end', compact ? 'grid-cols-3 gap-x-3 gap-y-3' : 'grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))] gap-x-6 gap-y-3 max-[900px]:grid-cols-2')}>
        <div className={cx('flex min-w-0 flex-col gap-1', compact ? 'col-span-3' : 'max-[900px]:col-span-2')}>
          <span className="text-[13px] text-muted">Na dziś zostało</span>
          <span className={cx('num text-[32px] leading-10 font-semibold', d && d.energy < 0 ? 'text-down' : 'text-fg-strong')} data-testid="bridge-energy">
            {d ? zl(d.energy) : '—'}
          </span>
          <BankTo bank={bank} today={fleet.today} />
          {/* Less than the daily pool says (AP-13, T371): the month's energy – and why it is short. */}
          {d?.cap && (
            <span className="text-[13px] text-warn" data-testid="bridge-energy-cap" data-why={d.cap.why}>
              {capNote(d.cap, zl)}
            </span>
          )}
          {d ? (
            <button type="button" className="self-start text-left text-[13px] text-muted hover:text-fg-strong" onClick={() => setWhy(!why)} aria-expanded={why} title={glossaryOf('Budżet miesiąca')} data-testid="bridge-energy-why">
              przydział {zl(d.allowance)} · podstawowy {zl(d.base)} · <span className="font-semibold text-accent">{why ? 'zwiń' : 'skąd ta liczba?'}</span>
            </button>
          ) : (
            <span className="text-[13px] text-muted">bez planu tego miesiąca</span>
          )}
        </div>
        <StripStat label="Przydział dnia" value={d ? zl(d.allowance) : '—'} />
        <StripStat label="Wydano dziś" value={d ? zl(d.spentToday) : '—'} testId="bridge-month-today" />
        <StripStat label="Od jutra dziennie" value={next != null ? zl(next) : '—'} note={newMonth != null ? 'nowy miesiąc' : undefined} testId="bridge-tomorrow" />
      </div>
      {d && why && <WhyList lines={energyWhy(d, fleet.month)} testId="bridge-energy-lines" />}
    </section>
  )
}

/**
 * The bridge's panels: two columns on a computer; one on the phone (T307) – the docking too (1.24.0, IP15: from ICTTJ's
 * folder on OneDrive; without it the panel says the docking is on a computer).
 */
export function BridgePanels({ single = false }: { single?: boolean }) {
  const fleet = useFleet()
  const fi = useData((s) => s.fi)
  const transactions = useRecordList('transactions')
  const cats = useCategories()
  const members = useMembers()
  const items = useBriefingItems(fleet)
  const layers = useData((s) => s.fi?.settings.layers)
  const firewall = useData((s) => s.fi?.settings.orders.firewall ?? true)
  const docked = useDocked()
  const view = useMemo(() => (fleet ? bridgeFleet(fleet, layers, firewall, docked) : null), [fleet, layers, firewall, docked])
  const reports = useInboxCount()
  const specs = useBridgeSpecs(fleet, items, reports)
  const readOnly = useFolderLocked()
  // Dokowanie without ICTTJ (D106 pkt 4): hidden until a folder is chosen or an inflow from XTB comes (its data).
  const ictjOff = useIctj((s) => s.snap.status === 'off')
  const deliveries = useDeliveries()
  const docking = !ictjOff || deliveries.length > 0
  // The 10 newest in one pass (W29): the bridge renders every minute – never a sort of the whole history.
  const recent = useMemo(() => newestOperations(transactions, 10), [transactions])
  if (!fleet || !fi || !view || !specs) return <Empty>Wczytywanie…</Empty>
  // A household member's purchase or money (D80) says whose it is instead of the category.
  const noteOf = (t: (typeof recent)[number]): string => {
    const financed = financersText(t, members)
    // A list of the financers (me, members, „(prezent)”) – the field's word, not one member's label (T552).
    if (financed) return `finansuje: ${financed}`
    const payer = payerOf(t)
    if (payer) return `od: ${memberName(payer, members)}`
    return t.categoryId ? cats.label(t.categoryId) : ''
  }
  const strip = <DayStrip fleet={view} />
  const briefingPanel = <BriefingPanel fleet={view} items={items} reports={reports} detach={specs.briefing} />
  const monthBar = <MonthBar fleet={fleet} />
  const statePanel = fleet.started && (
    <Panel title="Stan budżetu" testId="bridge-state" detach={specs.state}>
      {/* „Dopełnij fundusz z bufora” (AP-17) only here – a detached window leads the main one, it writes nothing. */}
      <ShipState fleet={view} onOpen={openTarget} onTopUp={readOnly ? undefined : topUpHull} />
    </Panel>
  )
  const envelopesPanel = (
    // The phone's tiles fill the card to its edges (T767).
    <Panel title="Koperty" hint={glossaryOf('Koperty')} testId="bridge-envelopes" detach={specs.envelopes} bodyClassName={single && fleet.envelopes.length ? 'p-0' : undefined}>
      <Envelopes rows={fleet.envelopes} elapsed={monthElapsed(fleet.today)} month={fleet.month} />
    </Panel>
  )
  const accountsPanel = <AccountsPanel fleet={fleet} />
  const recentPanel = (
    <Panel title="Ostatnie operacje" testId="bridge-recent" actions={<LinkAction onClick={() => navigate({ page: 'operations' })} testId="bridge-recent-all">Wszystkie operacje</LinkAction>}>
      {!recent.length ? (
        <Empty>Brak operacji – szybki wpis albo import z mBanku.</Empty>
      ) : (
        <div className="-my-1 flex flex-col text-[14px]">
          {recent.map((t) => {
            const tone = amountTone(t)
            const toneClass = tone === 'plain' ? 'text-fg' : AMOUNT_TONE_CLASS[tone]
            const open = () => {
              showFilter({ period: { kind: 'month', month: t.date.slice(0, 7) }, ...noNarrowing() })
              navigate({ page: 'operations' })
              selectOperation(t.id)
            }
            // The phone (T767): two lines – the name and the amount, under them the day and the category – the name never cut to nothing.
            if (single)
              return (
                <button key={t.id} className="flex min-h-[52px] flex-col justify-center gap-0.5 border-b border-line py-1.5 text-left last:border-b-0 active:bg-hover" onClick={open} data-testid="bridge-recent-row">
                  <span className="flex w-full items-baseline gap-3">
                    <span className="min-w-0 flex-1 truncate text-fg-strong">{t.counterparty || t.title || '—'}</span>
                    <span className={cx('num shrink-0 text-right', toneClass)}>{signedPln(t.amount)} zł</span>
                  </span>
                  <span className="truncate text-[13px] text-muted">
                    <span className="num">{plDate(t.date).slice(0, 5)}</span>
                    {noteOf(t) && ` · ${noteOf(t)}`}
                  </span>
                </button>
              )
            return (
              <button key={t.id} className="flex h-10 items-center gap-3 border-b border-line text-left last:border-b-0 hover:bg-hover" onClick={open} data-testid="bridge-recent-row">
                <span className="num w-[44px] shrink-0 text-[13px] text-muted">{plDate(t.date).slice(0, 5)}</span>
                <span className="min-w-0 flex-1 truncate text-fg-strong">{t.counterparty || t.title || '—'}</span>
                <span className="w-[150px] truncate text-[13px] text-muted">{noteOf(t)}</span>
                <span className={cx('num w-[110px] text-right', toneClass)}>{signedPln(t.amount)} zł</span>
              </button>
            )
          })}
        </div>
      )}
    </Panel>
  )
  // The phone (6a, T767): the strip, the month and the envelopes first, then what is to do as a list, the docking, the latest
  // operations; the state of the budget, the accounts and the rest under them – one column of cards.
  if (single)
    return (
      <div className="flex min-w-0 flex-col" data-testid="bridge-panels">
        {/* A one-time proposal of the budget's start (D143): over the panels, on the phone too. */}
        <CashStartOffer />
        {fleet.started && <div className="px-4 pb-4">{strip}</div>}
        {monthBar}
        {envelopesPanel}
        {briefingPanel}
        {fleet.started && docking && <DockPanel />}
        {recentPanel}
        {statePanel}
        {accountsPanel}
        <Receivables fleet={fleet} />
        <IncomePanel fleet={fleet} salary={fleet.plan?.salary ?? null} testId="bridge-income" zeroTrading={false} />
        <BridgeWealth today={fleet.today} />
      </div>
    )
  return (
    <div className="flex min-w-0 flex-col gap-6 px-0">
      <CashStartOffer />
      {fleet.started && <div className="px-8">{strip}</div>}
      <Columns id="bridge" tracks={['minmax(0,2fr)', 'minmax(0,1fr)']} className="grid items-start">
        <div className="flex min-w-0 flex-col">
          {monthBar}
          {envelopesPanel}
          {recentPanel}
          <BridgeWealth today={fleet.today} />
          <IncomePanel fleet={fleet} salary={fleet.plan?.salary ?? null} testId="bridge-income" zeroTrading={false} />
        </div>
        <div className="flex min-w-0 flex-col">
          {briefingPanel}
          {fleet.started && docking && <DockPanel />}
          {statePanel}
          {accountsPanel}
          <Receivables fleet={fleet} />
        </div>
      </Columns>
    </div>
  )
}

/** A quiet link at the right of a panel's title (6a: „Wszystkie operacje”, 13 px / 600 in the accent). */
function LinkAction({ onClick, children, testId, title }: { onClick: () => void; children: ReactNode; testId?: string; title?: string }) {
  return (
    <button type="button" className="shrink-0 text-[13px] font-semibold text-accent hover:underline" onClick={onClick} title={title} data-testid={testId}>
      {children}
    </button>
  )
}

/** „Konta” (6a): the money on each account of the budget – the same balances as under the list of Operacje. */
function AccountsPanel({ fleet }: { fleet: FleetState }) {
  const accounts = useAccounts()
  const rows = fleet.accounts.filter((a) => accounts.some((x) => x.id === a.id && !x.archived) || a.balance !== 0)
  if (!rows.length) return null
  return (
    <Panel title="Konta" testId="bridge-accounts">
      <div className="-my-1 flex flex-col text-[14px]">
        {rows.map((a) => (
          <div key={a.id} className="flex min-h-10 items-center gap-3 border-b border-line last:border-b-0" data-testid="bridge-account">
            <span className="min-w-0 flex-1 truncate">{a.name}</span>
            <span className={cx('num font-semibold', a.balance < 0 ? 'text-down' : 'text-fg-strong')}>{zl(a.balance)}</span>
          </div>
        ))}
      </div>
    </Panel>
  )
}

function useSpeech(fleet: BridgeFleet, items: BriefingItem[]) {
  const [spoken, setSpoken] = useState(true)
  // A short one (AP-16, T214): the energy, the day's rating, the most important alarm and how many more matters there are.
  const say = () => {
    const d = fleet.daily
    const view = arrangeBriefing(items, fleet.today)
    setSpoken(speak(briefingSpeech({ day: dayLabel(fleet.today), daily: d, capReason: d?.cap ? CAP_REASON[d.cap.why] : null, bias: dailyBias(fleet), view, hidden: amountsHidden(), mask: AMOUNT_MASK })))
  }
  return { spoken, say }
}

/**
 * „Odsłuchaj” only with a Polish voice of the system (T7) – without one nothing (D106 pkt 4: no empty word in the
 * header; it comes with the voice – no reading in a foreign voice).
 */
function SpeakButton({ onClick }: { onClick: () => void }) {
  const voice = usePolishVoice()
  if (!voice) return null
  return (
    <button className="btn h-7" onClick={onClick} title="Skrót podsumowania dnia głosem systemu: kwota na dziś, ocena dnia i najważniejsze ostrzeżenie" data-testid="briefing-speak">
      Odsłuchaj
    </button>
  )
}

/**
 * How this month goes (UX-32), over the envelopes: the daily envelopes spent of their limit and the day of the month – the
 * engine's numbers (`monthBarOf`; today against the allowance is the day's strip); a click: the month's operations in Operacje.
 */
function MonthBar({ fleet }: { fleet: FleetState }) {
  const compact = useContext(CompactContext)
  const bar = monthBarOf(fleet)
  if (!bar) return null
  const open = () => {
    showFilter({ period: { kind: 'month', month: fleet.month }, ...noNarrowing() })
    navigate({ page: 'operations' })
  }
  return (
    <button
      type="button"
      className={cx('flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-lg border border-line bg-panel px-4 py-2.5 text-left text-[13px] text-muted hover:bg-hover', compact ? 'mx-4 mb-4' : 'mb-6')}
      onClick={open}
      title="Operacje tego miesiąca"
      data-testid="bridge-month"
    >
      <span className="font-semibold text-fg-strong">Ten miesiąc</span>
      <span>
        koperty codzienne: wydano <span className="num text-fg-strong" data-testid="bridge-month-spent">{zl(bar.spent)}</span> z <span className="num">{zl(bar.limit)}</span>
      </span>
      <span>·</span>
      <span data-testid="bridge-month-day">
        dzień {bar.day} z {bar.days}
      </span>
    </button>
  )
}

/** „N meldunków ›” (UX-31, D106 pkt 5): the inbox's reports – one list of what waits – from the briefing; none, nothing. */
function ReportsLink({ count, onOpen }: { count: number; onOpen: (t: BridgeTarget) => void }) {
  const compact = useContext(CompactContext)
  if (!count) return null
  return (
    <button type="button" className="text-[13px] font-semibold text-accent hover:underline" onClick={() => onOpen('inbox')} title={compact ? 'Powiadomienia do rozpatrzenia' : `Powiadomienia do rozpatrzenia (${KEYS.inbox})`} data-testid="briefing-reports" data-count={count}>
      {countLabel(count, 'powiadomienie', 'powiadomienia', 'powiadomień')} ›
    </button>
  )
}

function BriefingPanel({ fleet, items, reports, detach }: { fleet: BridgeFleet; items: BriefingItem[]; reports: number; detach: DetachSpec }) {
  const { spoken, say } = useSpeech(fleet, items)
  // „Do zrobienia (N)” (6a): the matters of the day – the panel's name for the layout stays „Podsumowanie dnia”.
  const view = useMemo(() => arrangeBriefing(items, fleet.today), [items, fleet.today])
  const total = view.shown.length + view.rest.length
  return (
    <Panel
      title={fleet.started && total ? `Do zrobienia (${total})` : 'Do zrobienia'}
      name="Podsumowanie dnia"
      testId="bridge-briefing"
      detach={detach}
    >
      <BriefingBody fleet={fleet} items={items} spoken={spoken} onOpen={openTarget} />
      {/* Under the lines, not in the title: the narrow column keeps the whole „Do zrobienia (N)”. */}
      <div className="mt-2 flex flex-wrap items-center gap-3 empty:hidden">
        <ReportsLink count={reports} onOpen={openTarget} />
        <SpeakButton onClick={say} />
      </div>
    </Panel>
  )
}

/**
 * The briefing's lines. `energy` – today's energy block above them: only in the detached window (a second monitor); on
 * the page the day's strip (`DayStrip`) shows it.
 */
function BriefingBody({ fleet, items, spoken, onOpen, energy = false, bank = [] }: { fleet: BridgeFleet; items: BriefingItem[]; spoken: boolean; onOpen: (t: BridgeTarget, key?: string) => void; energy?: boolean; bank?: BankLag[] }) {
  const bias = dailyBias(fleet)
  const d = fleet.daily
  const compact = useContext(CompactContext)
  const [why, setWhy] = useState(false)
  // Alarms → the day's matters → the rest folded (AP-16); the old matters only in Powiadomienia.
  const [all, setAll] = useState(false)
  const view = useMemo(() => arrangeBriefing(items, fleet.today), [items, fleet.today])
  const total = view.shown.length + view.rest.length
  // The balances to compare with the bank (W8): confirmed in their rows, under one heading – never in the detached window
  // (`energy`), which has no data of the folder: its line opens Ustawienia → Konta in the main one.
  const balances = energy ? [] : [...view.shown, ...view.rest].flatMap((i) => (i.kind === 'balances' && accountOfLine(i.key) ? [i.key] : []))
  const balanceOf = (i: BriefingRow) => (balances.includes(i.key) ? { accountId: accountOfLine(i.key)!, first: i.key === balances[0] } : undefined)
  return (
    <div className="flex flex-col gap-2 text-[14px]">
      {fleet.started && energy && (
        <div className="flex flex-col">
          <span className="label">Na dziś zostało</span>
          <span className={cx('num text-[32px] leading-10 font-semibold', d && d.energy < 0 ? 'text-down' : 'text-fg-strong')} data-testid="bridge-energy">
            {d ? zl(d.energy) : '—'}
          </span>
          <BankTo bank={bank} today={fleet.today} />
          {/* Less than the daily pool says (AP-13, T371): the month's energy – and why it is short. */}
          {d?.cap && (
            <span className="text-[13px] text-warn" data-testid="bridge-energy-cap" data-why={d.cap.why}>
              {capNote(d.cap, zl)}
            </span>
          )}
          {d ? (
            <button type="button" className="self-start text-left text-[13px] text-muted hover:text-fg-strong" onClick={() => setWhy(!why)} aria-expanded={why} title={glossaryOf('Budżet miesiąca')} data-testid="bridge-energy-why">
              przydział {zl(d.allowance)} · podstawowy {zl(d.base)} · <span className="font-semibold text-accent">{why ? 'zwiń' : 'skąd ta liczba?'}</span>
            </button>
          ) : (
            <span className="text-[13px] text-muted">bez planu tego miesiąca</span>
          )}
        </div>
      )}
      {fleet.started && energy && d && why && <WhyList lines={energyWhy(d, fleet.month)} testId="bridge-energy-lines" />}
      {fleet.started && bias && (
        <span className={cx('text-[13px]', bias === 'bearish' ? 'font-semibold text-warn' : bias === 'bullish' ? 'text-fg-strong' : 'text-muted')} data-testid="bridge-bias" title={BIAS_HINT}>
          Ocena dnia: {BIAS_TEXT[bias]}
        </span>
      )}
      {!fleet.started && (
        <div className="flex items-center gap-3 rounded-lg bg-tint px-4 py-3" data-testid="bridge-not-started">
          <span className="flex-1 text-fg-strong">
            Budżet jeszcze nie wystartował.
            {/* The phone (IP21): the budget starts on a computer – no wizard here, only where to go. */}
            {compact && <span className="block text-[13px] font-normal text-muted">Uruchom go w Kreatorze startu na komputerze – telefon pokaże budżet po synchronizacji.</span>}
          </span>
          {!compact && (
            <button className="btn btn-accent" onClick={() => onOpen('start')} data-testid="bridge-wizard">
              Kreator startu
            </button>
          )}
        </div>
      )}
      <div className="flex flex-col" data-testid="briefing-items">
        {fleet.started && !total && <span className="text-muted">Bez ostrzeżeń – wszystko w normie.</span>}
        {view.shown.map((i) => (
          <BriefingLine key={i.key} row={i} onOpen={onOpen} balance={balanceOf(i)} />
        ))}
        {/* The folded rest stays in the page, hidden – „Pokaż wszystkie” only shows it. */}
        {view.rest.map((i) => (
          <BriefingLine key={i.key} row={i} onOpen={onOpen} hidden={!all} balance={balanceOf(i)} />
        ))}
        {view.rest.length > 0 && (
          <button type="button" className="self-start py-1 text-[13px] font-semibold text-accent hover:underline" onClick={() => setAll(!all)} aria-expanded={all} data-testid="briefing-all" data-count={total}>
            {all ? 'Zwiń' : `Pokaż wszystkie (${total})`}
          </button>
        )}
        {fleet.started && view.older > 0 && (
          <button type="button" className="self-start py-1 text-left text-[13px] text-muted hover:text-fg-strong" onClick={() => onOpen('inbox')} data-testid="briefing-older" data-count={view.older}>
            {view.older} {plural(view.older, 'sprawa starsza', 'sprawy starsze', 'spraw starszych')} niż 30 dni – w Powiadomieniach ›
          </button>
        )}
      </div>
      {!spoken && <span className="text-[13px] text-muted">Brak głosu systemu do odsłuchu.</span>}
    </div>
  )
}

/** The level's dot of a briefing's line. */
const LevelDot = ({ level, className }: { level: BriefingRow['level']; className?: string }) => (
  <span className={cx('h-[6px] w-[6px] shrink-0 rounded-full', className, level === 'red' ? 'bg-down' : level === 'yellow' ? 'bg-warn' : 'bg-line-strong')} />
)

/** A line of the briefing (AP-16): its level's mark; the same matter's other lines under it; an account's balance – its own row. */
function BriefingLine({ row, onOpen, hidden = false, balance }: { row: BriefingRow; onOpen: (t: BridgeTarget, key?: string) => void; hidden?: boolean; balance?: { accountId: string; first: boolean } }) {
  // The phone (6a, T767): a row of a list – a finger's height, a chevron at the right.
  const compact = useContext(CompactContext)
  if (row.kind === 'start') return null
  const file = row.kind === 'import' && row.key.startsWith('bankfile:')
  if (balance)
    return (
      <div className={cx(hidden ? 'hidden' : 'flex', 'flex-col gap-2 border-t border-line py-2.5 first:border-t-0')} data-testid="briefing-item" data-kind={row.kind} data-tier={row.tier} data-level={row.level}>
        {balance.first && <span className="text-[13px] text-muted">Sprawdź salda z bankiem</span>}
        <BalanceCheck accountId={balance.accountId} testId="bridge-balance" mark={<LevelDot level={row.level} />} />
      </div>
    )
  return (
    <button
      className={cx(hidden ? 'hidden' : 'flex', 'gap-2.5 border-t border-line py-2.5 text-left first:border-t-0 hover:text-fg-strong', compact ? 'min-h-[52px] items-center' : 'items-start', file && 'flex-wrap')}
      onClick={() => onOpen(row.kind, row.key)}
      data-testid="briefing-item"
      data-kind={row.kind}
      data-tier={row.tier}
      data-level={row.level}
    >
      <LevelDot level={row.level} className={compact ? undefined : 'mt-[7px]'} />
      <span className={cx('flex min-w-0 flex-col', compact && 'flex-1', file && 'grow basis-[150px]')}>
        <span className={cx(row.level === 'red' ? 'text-down' : 'text-fg')}>{row.text}</span>
        {row.also.map((t) => (
          <span key={t} className="text-[13px] text-muted" data-testid="briefing-item-also">
            {t}
          </span>
        ))}
      </span>
      {/* A bank's new file (W3): the row says what its click does. */}
      {file && <span className="btn ml-4 shrink-0 self-center">Otwórz plik</span>}
      {compact && <IconChevronRight size={16} className="shrink-0 self-center text-muted" />}
    </button>
  )
}

/** The morning briefing's items (the bridge, the reports): the texts carry amounts – written again when they hide (Ctrl+$). */
export function useBriefingItems(fleet: FleetState | null): BriefingItem[] {
  const fi = useData((s) => s.fi)
  const containers = useRecordList('containers')
  const balances = useRecordList('balances')
  const hidden = useMachine((s) => s.prefs.hideAmounts)
  const cats = useCategories()
  const deliveries = useDeliveries()
  const ictjProblem = useIctj((s) => (s.snap.dir && s.snap.status !== 'ok' ? s.snap.message : null))
  const cargo = useCargoStatuses()
  const days = useCargoDays()
  // The dues ahead no longer to pay (written ahead – T398, paid early – RAP-1): no asteroid of them – as on the Radar.
  const planned = useCargoPlanned()
  // The cargo hold's watch (F9, F23); the new files of mBank in the downloads (F14).
  const watch = useCargoWatch()
  const bankFiles = useNewBankFiles()
  // The sensors (F31, F34): unknown signals, returns late.
  const anomalies = useAnomalies()
  const returns = useReturns()
  // The buoys' days (F16) and the accounts ahead (F26).
  const future = useFuture()
  return useMemo(() => {
    if (!fleet || !fi) return []
    const label = (id: string) => containers.find((c) => c.id === id)?.name ?? cats.label(id)
    return briefing({
      fleet,
      containers,
      ...importsOf(fi.settings),
      confirmations: confirmationsOf(fi.settings.accounts, balances),
      label,
      money: zl,
      deliveries,
      ictjProblem,
      members: fi.settings.household.members,
      cargo,
      payDays: days,
      planned,
      scheduled: future.reminders,
      accounts: future.accounts,
      watch,
      bankFiles,
      anomalies,
      returns,
      firewallOff: !fi.settings.orders.firewall
    })
    // `hidden`: the amounts of the texts mask on a change.
  }, [fleet, fi, containers, balances, cats, hidden, deliveries, ictjProblem, cargo, days, planned, future, watch, bankFiles, anomalies, returns])
}

/** The envelopes; `month` – theirs: a click opens the envelope's operations (UX-34; `onOpen` – a detached window's). */
function Envelopes({ rows, labels, elapsed, month, onOpen }: { rows: BridgeFleet['envelopes']; labels?: Record<string, string>; elapsed?: number; month?: string; onOpen?: (categoryId: string) => void }) {
  return rows.length ? <EnvelopeBars rows={rows} labels={labels} elapsed={elapsed} month={month} onOpen={onOpen} /> : <Empty>Bez kopert w planie tego miesiąca.</Empty>
}

/** A bridge panel in its own window (a second monitor, D45): clicks lead the main window. */
export function BridgeDetached({ props }: { props: BridgeDetachProps }) {
  return (
    <div className="min-h-0 flex-1 overflow-auto" data-testid="detached-bridge" data-panel-kind={props.panel}>
      {props.panel === 'briefing' && <DetachedBriefing fleet={props.fleet} items={props.items} reports={props.reports ?? 0} bank={props.bank ?? []} />}
      {props.panel === 'state' && <ShipState fleet={props.fleet} onOpen={emitTarget} />}
      {props.panel === 'envelopes' && (
        <Envelopes rows={props.rows} labels={props.labels} elapsed={props.elapsed} month={props.month} onOpen={props.month ? (id) => emitTarget('envelope', `${props.month}:${id}`) : undefined} />
      )}
    </div>
  )
}

function DetachedBriefing({ fleet, items, reports, bank }: { fleet: BridgeFleet; items: BriefingItem[]; reports: number; bank: BankLag[] }) {
  const { spoken, say } = useSpeech(fleet, items)
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-end gap-2">
        <ReportsLink count={reports} onOpen={emitTarget} />
        <SpeakButton onClick={say} />
      </div>
      <BriefingBody fleet={fleet} items={items} spoken={spoken} onOpen={emitTarget} energy bank={bank} />
    </div>
  )
}

function Line({ metaphor, name, value, children, hint, testId }: { metaphor: string; name: string; value: ReactNode; children?: ReactNode; hint?: string; testId?: string }) {
  return (
    <div className="flex flex-col gap-1 border-t border-line py-2.5 first:border-t-0 first:pt-0" data-testid={testId}>
      <div className="flex flex-wrap items-baseline gap-x-3">
        {/* The metaphor's meaning on hover (F29, the glossary). */}
        <span className={cx('text-fg-strong', hint && 'cursor-help')} title={hint}>
          {metaphor}
        </span>
        <span className="num ml-auto text-right font-semibold whitespace-nowrap text-fg-strong">{value}</span>
      </div>
      <span className="text-[13px] text-muted">{name}</span>
      {children}
    </div>
  )
}

/**
 * The ship's state. `onTopUp` – „Dopełnij kadłub z osłon” (AP-17, T373): the main window's, not a folder only to read;
 * a detached window shows no button (its clicks lead the main window, it writes nothing).
 */
function ShipState({ fleet, onOpen, onTopUp }: { fleet: BridgeFleet; onOpen: (t: BridgeTarget) => void; onTopUp?: (amount: number) => void }) {
  const s = fleet.shields
  const hull = fleet.hull
  // „Skąd ta liczba?” (F29): one breakdown open at a time.
  const [why, setWhy] = useState<'range' | 'targets' | 'delivery' | null>(null)
  const toggle = (w: 'range' | 'targets' | 'delivery') => setWhy(why === w ? null : w)
  const goals = sum(fleet.goals.map((g) => g.amount))
  const tanks = sum(fleet.tanks.map((t) => t.amount))
  // What the hull lacks of its target, and what of it the shields' surplus over their target gives (AP-17, T373).
  const lack = hull.target != null ? Math.max(0, hull.target - hull.amount) : 0
  const topUp = s.target != null ? Math.min(lack, s.over) : 0
  return (
    <div className="flex flex-col text-[14px]">
      <Line metaphor="Bufor płynności" name="na pensje" hint={glossaryOf('Bufor płynności')} value={<>{zl(s.amount)}{s.target != null && <span className="text-dim"> / {zl(s.target)}</span>}</>} testId="state-shields">
        <Meter value={s.amount} max={s.target} mark={s.min != null && s.target ? s.min / s.target : undefined} />
        {s.free > 0 && (
          <span className="text-[12px] text-muted" data-testid="state-shields-free">
            wolne do decyzji: {zl(s.free)}
          </span>
        )}
        {s.free === 0 && s.over > 0 && (
          <span className="text-[12px] text-muted" data-testid="state-shields-over">
            ponad cel bufora: {zl(s.over)} – {hull.target == null ? 'cel funduszu jeszcze nieznany (za krótka historia kosztów)' : 'fundusz niepełny'}
            {fleet.firewall ? ', nie do dopłaty XTB' : ''}
          </span>
        )}
        {/* DW.12 (AP-17): with the order off nothing checks a top-up – said where the money free to decide is. */}
        {!fleet.firewall && (
          <span className="text-[13px] text-warn" data-testid="state-firewall-off">
            Firewall wyłączony – dopłaty do XTB bez sprawdzania bufora i funduszu (Ustawienia → Rezerwy i limity).
          </span>
        )}
      </Line>
      {/* „Energia miesiąca” (UX-33): beside „Energia dziś” of the briefing – which energy each is, today's said here too. */}
      <Line metaphor="Budżet miesiąca" name="pensja do wydania" hint={glossaryOf('Budżet miesiąca')} value={zl(fleet.energy)} testId="state-energy">
        {fleet.daily && (
          <span className="text-[12px] text-muted" data-testid="state-energy-today">
            na dziś: {zl(fleet.daily.energy)}
          </span>
        )}
      </Line>
      <Line metaphor="Fundusz awaryjny" name="na nieprzewidziane" hint={glossaryOf('Fundusz awaryjny')} value={<>{zl(hull.amount)}{hull.target != null && <span className="text-dim"> / {zl(hull.target)}</span>}</>} testId="state-hull">
        <Meter value={hull.amount} max={hull.target} />
        {/* Within 1 % of its target (T372): full for the firewall and „wolne do decyzji”. */}
        {lack > 0 && hullCountsFull(hull.amount, hull.target) && (
          <span className="text-[12px] text-muted" data-testid="state-hull-tolerance">
            brakuje {zl(lack)} – do {HULL_TOLERANCE_PCT}% celu liczy się jako pełny (firewall, wolne do decyzji)
          </span>
        )}
        {onTopUp && topUp > 0 && (
          <button
            className="btn self-start"
            onClick={() => onTopUp(topUp)}
            title="Przenosi nadwyżkę bufora ponad jego cel do funduszu awaryjnego – tyle, ile mu brakuje do celu (cel rośnie ze średnimi kosztami). Z „Cofnij”."
            data-testid="state-hull-topup"
          >
            Dopełnij fundusz z bufora: {zl(topUp)}
          </button>
        )}
      </Line>
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line py-2.5 text-[13px]">
        <button type="button" className={cx('hover:text-fg-strong', why === 'targets' ? 'text-accent' : 'text-dim')} onClick={() => toggle('targets')} aria-expanded={why === 'targets'} data-testid="state-targets-why">
          skąd cele bufora i funduszu?
        </button>
        {fleet.lastDelivery && (
          <button type="button" className={cx('hover:text-fg-strong', why === 'delivery' ? 'text-accent' : 'text-dim')} onClick={() => toggle('delivery')} aria-expanded={why === 'delivery'} title={glossaryOf('Wpływ z XTB')} data-testid="state-delivery-why">
            ostatni wpływ z XTB ({plDate(fleet.lastDelivery.date)}) – dokąd poszedł?
          </button>
        )}
      </div>
      {why === 'targets' && <WhyList lines={targetsWhy(fleet, fleet.layers)} testId="state-targets-lines" />}
      {why === 'delivery' && fleet.lastDelivery && <WhyList lines={fleet.lastDelivery.lines} testId="state-delivery-lines" />}
      {fleet.goals.length > 0 && <Line metaphor="Cele" name="odłożone na cele" hint={glossaryOf('Cele oszczędnościowe')} value={zl(goals)} />}
      {fleet.tanks.length > 0 && <Line metaphor="Odkładki" name="na opłaty okresowe" hint={glossaryOf('Odkładka')} value={zl(tanks)} />}
      {fleet.taxHold > 0 && <Line metaphor="Podatek" name="poza budżetem (PIT-38)" hint={glossaryOf('Podatek')} value={zl(fleet.taxHold)} />}
      {fleet.deposit !== 0 && <Line metaphor="Depozyt domowników" name="ich zaliczki – nie do wydania na siebie" hint={glossaryOf('Depozyt')} value={zl(fleet.deposit)} testId="state-deposit" />}
      {fleet.loot.amount > 0 && <Line metaphor="Nadwyżka miesiąca" name="do podziału" hint={glossaryOf('Nadwyżka miesiąca')} value={zl(fleet.loot.amount)} />}
      {fleet.debt > 0 && <Line metaphor="Dług" name="pożyczki wzięte – odjęte od zasięgu" hint={glossaryOf('Dług')} value={zl(fleet.debt)} testId="state-debt" />}
      {fleet.toDock.count > 0 && (
        // The pairs of ICTTJ payouts not docked yet (AP-12): in the layers above already, by their entry's pool – said apart.
        <Line
          metaphor="Do podziału"
          name={`${countLabel(fleet.toDock.count, 'wpis', 'wpisy', 'wpisów')} ICTTJ – już w warstwach według puli wpisu`}
          hint="Wypłaty i zwroty z ICTTJ sparowane z bankiem, a jeszcze niepodzielone, liczą się od razu według puli wpisu: Cele – w celach, Podatek – w rezerwie na PIT-38 (zwrot z niej bez firewalla), reszta – zwykłą kolejnością podziału. „Podziel” na panelu Podział wpływu potwierdza ten podział albo zapisuje zmieniony."
          value={
            <>
              {fleet.toDock.inflow > 0 && <span className="text-up">+{zl(fleet.toDock.inflow)}</span>}
              {fleet.toDock.inflow > 0 && fleet.toDock.outflow > 0 && ' '}
              {fleet.toDock.outflow > 0 && <span>−{zl(fleet.toDock.outflow)}</span>}
            </>
          }
          testId="state-to-dock"
        />
      )}
      <div className="mt-1 grid grid-cols-3 gap-3 border-t border-line pt-3">
        <button type="button" className="flex flex-col text-left hover:text-accent" onClick={() => toggle('range')} aria-expanded={why === 'range'} title={glossaryOf('Zasięg')} data-testid="state-range-why">
          <span className="label">Zasięg</span>
          <span className="num text-[14px] text-fg-strong" data-testid="state-range">
            {fmtRange(fleet.range)}
          </span>
          <span className="text-[12px] text-dim">{fleet.debt > 0 ? '(bufor − dług + fundusz) / koszty' : '(bufor + fundusz) / koszty'}</span>
        </button>
        {/* The ship's class is gone with the game (B3, T732): the average costs the range is counted by stay here. */}
        <div className="flex flex-col" data-testid="state-costs">
          <span className="label">Średnie koszty</span>
          <span className="num text-[14px] text-fg-strong">{fleet.costs.average != null ? zl(fleet.costs.average) : '—'}</span>
          <span className="text-[12px] text-dim">miesięcznie</span>
        </div>
        <button className="flex flex-col text-left hover:text-accent" onClick={() => onOpen('cargo')} title={glossaryOf('Udział stałych kosztów')}>
          <span className="label">Udział stałych kosztów</span>
          <span className={cx('num text-[14px]', fleet.cargo.over ? 'text-down' : 'text-fg-strong')}>{fleet.cargo.pct != null ? `${fleet.cargo.pct.toFixed(1).replace('.', ',')}%` : '—'}</span>
          <span className="text-[12px] text-dim" data-testid="state-cargo">
            stałe koszty {zl(fleet.cargo.monthly)}/mies. · limit {fleet.cargo.limitPct}%
          </span>
        </button>
      </div>
      {why === 'range' && <WhyList lines={rangeWhy(fleet)} testId="state-range-lines" />}
      <div className="border-t border-line pt-2.5 text-[13px] text-muted">Suma kont budżetu: {zl(fleet.total)}</div>
    </div>
  )
}

/** „Skąd ta liczba?” (F29): a number taken apart – lines one adds up, the result last; a note beside them in brackets. */
function WhyList({ lines, testId }: { lines: readonly WhyLine[]; testId: string }) {
  return (
    <div className="my-1 flex flex-col border-l-2 border-line-strong pl-3 text-[13px]" data-testid={testId}>
      {lines.map((l, i) => (
        <div key={i} className={cx('flex items-baseline gap-2', l.total ? 'mt-0.5 border-t border-line pt-0.5 text-fg-strong' : l.aside ? 'text-dim' : 'text-muted')} data-testid="why-line" data-aside={l.aside ? '' : undefined}>
          <span className="min-w-0 flex-1">{l.label}</span>
          <span className={cx('num', l.total ? 'text-fg-strong' : l.aside ? 'text-dim' : 'text-fg')}>{l.amount == null ? (l.text ?? '—') : l.aside ? `(${zl(l.amount)})` : zl(l.amount)}</span>
        </div>
      ))}
    </div>
  )
}

/** The household's balances (D80): what each member owes or holds as their advance; the loans given beside. */
function Receivables({ fleet }: { fleet: FleetState }) {
  const r = fleet.receivables
  const members = useMembers()
  const shown = r.members.filter((m) => m.owed > 0 || m.deposit > 0)
  // No balances and nobody but the default „Dom” (D106 pkt 4): no panel – it comes back with a balance, a loan given or
  // a member added.
  const people = members.some((m) => !m.archived && m.id !== HOUSE_MEMBER_ID)
  if (!people && !shown.length && r.total === 0) return null
  return (
    <Panel title="Rozliczenia z domownikami" testId="bridge-receivables">
      <div className="flex flex-col gap-1.5 text-[14px]">
        {shown.map((m) => (
          // Both at once (AF-16): an advance beside a debt is in the deposit too – the sum at the persons is the deposit.
          <div key={m.memberId} className="flex items-baseline gap-x-2 flex-wrap" data-testid="bridge-member">
            <span className="text-fg-strong">{memberName(m.memberId, members)}</span>
            <span className="flex min-w-0 flex-1 flex-col">
              {m.owed > 0 && (
                <span className="flex items-baseline gap-2">
                  <span className="text-[12px] text-dim">{`ma oddać${m.since ? ` · od ${m.since.slice(8, 10)}.${m.since.slice(5, 7)} (${countLabel(daysBetween(m.since, fleet.today), 'dzień', 'dni', 'dni')})` : ''}`}</span>
                  <span className="num ml-auto text-fg-strong">{zl(m.owed)}</span>
                </span>
              )}
              {m.deposit > 0 && (
                <span className="flex items-baseline gap-2" data-testid="bridge-member-deposit">
                  <span className="text-[12px] text-dim">zaliczka – czeka na wydatki</span>
                  <span className="num ml-auto text-muted">{zl(m.deposit)}</span>
                </span>
              )}
            </span>
            {/* Given back by hand (A5): with a debt only – an advance alone waits for purchases. */}
            {m.owed > 0 && (
              <div className="basis-full py-1.5 empty:hidden">
                <CashRepay memberId={m.memberId} testId="bridge-member" />
              </div>
            )}
          </div>
        ))}
        <div className="flex items-baseline gap-2 border-t border-line/60 pt-1">
          <span className="text-muted">Domownicy mają oddać razem</span>
          <span className="num ml-auto text-fg-strong" data-testid="bridge-house">
            {zl(r.house)}
          </span>
        </div>
        {r.total > r.house && (
          <div className="flex items-baseline gap-2">
            <span className="text-muted">Pożyczki udzielone</span>
            <span className="num ml-auto">{zl(r.total - r.house)}</span>
          </div>
        )}
        <button className="self-start text-[13px] text-accent hover:underline" onClick={() => openRefundables()}>
          wydatki domowników ›
        </button>
        {/* Only to a panel there (the loans given alone keep this one, Radar's is hidden – `settlementsShown`). */}
        {settlementsShown(r.members, members) && (
          <button className="self-start text-[13px] text-accent hover:underline" onClick={() => openSettlements()} title="Nadchodzące: zakupy do oddania i zwroty każdej osoby" data-testid="bridge-settlements">
            rozlicz w Nadchodzących ›
          </button>
        )}
        <p className="text-[12px] text-dim">Wpłata domownika najpierw wyrównuje to, co ma oddać; reszta to jego zaliczka albo przychód (Ustawienia → Domownicy).</p>
      </div>
    </Panel>
  )
}
