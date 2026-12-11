/**
 * The phone's window (T307, IP0.3, IP1, IP2): the bar with the ship and the sync, the screen, the menu at the bottom and
 * the quick entry as a sheet over everything. The screens are the computers' renderer (the same stores, the same
 * numbers) in one column; what the phone does not have yet says so. 1.24.0: the docking window (IP15) and the work in the
 * background of a computer in use (IP24 – `PhoneBackground`); the computers' Ustawienia → ICTTJ is „Telefon” here.
 */
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { create } from 'zustand'
import { boot, useData } from '@renderer/store/data'
import { commitActiveField, navigate, useUi } from '@renderer/store/ui'
import { selectOperation } from '@renderer/features/operations/state'
import { initQuickHost } from '@renderer/store/quickHost'
import { initPresence } from '@renderer/store/presence'
import { initNotifier } from '@renderer/store/notifier'
import { initIctj } from '@renderer/store/ictj'
import { toggleHideAmounts, useMachine } from '@renderer/store/machine'
import { CompactContext, cx } from '@renderer/components/ui'
import { useFocusTrap } from '@renderer/components/trap'
import { setAmountsHidden } from '@renderer/components/fields'
import { Toasts } from '@renderer/components/Toasts'
import { RemoteChangesDialog } from '@renderer/features/sync/RemoteChangesDialog'
import { GuardDialog } from '@renderer/features/operations/OperationEditor'
import { DockingDialog } from '@renderer/features/dock/DockingDialog'
import { WindowBoundary } from '@renderer/app/WindowBoundary'
import { WINDOW_GUARDS } from '@renderer/app/windowGuards'
import { QuickApp } from '@renderer/features/quick/QuickApp'
import { PAGES } from '@renderer/features/screens/pages'
import { IconGear, IconInbox } from '@renderer/components/icons'
import { api } from '@renderer/lib/api'
import { useInboxCount } from '@renderer/store/inboxCount'
import { plural } from '@shared/format'
import { signIn, usePhone } from '../phone'
import { phoneHost } from '../hostRef'
import { PhoneBridge } from './PhoneBridge'
import { MemoryOnlyBanner } from './Connect'
import { PhoneSettings } from './PhoneSettings'
import { PhoneOperations } from './PhoneOperations'
import { PhoneInbox, PhoneInboxWatcher } from './PhoneInbox'
import { PhoneDuplicates } from './PhoneDuplicates'
import { MonthPage } from '@renderer/features/month/MonthPage'
import { RadarPage } from '@renderer/features/radar/RadarPage'
import { CargoPage } from '@renderer/features/cargo/CargoPage'
import { StarMapPage } from '@renderer/features/starmap/StarMapPage'
import { PhoneBudgetSettings, PhoneCommand, PhoneGlyph, PhoneIntel, PhoneStartNote, PhoneTip } from './PhoneScreens'
import { NoticePlanner, installPlannedDue } from './notices'
import { PhoneBackground } from './PhoneBackground'

type PhoneTab = 'main' | 'more' | 'settings'
/** `focus` – the part of „Telefon” a link opened it for (ICTTJ's folder: the docking's, the star map's). */
export const usePhoneTab = create<{ tab: PhoneTab; focus: string | null }>(() => ({ tab: 'main', focus: null }))

/** The screens the phone has (the rest says it is on a computer). */
type PhonePage = 'bridge' | 'operations' | 'inbox' | 'month' | 'radar' | 'cargo' | 'starmap' | 'command' | 'intel' | 'settings'

/** Another tab: the field being typed in saves first (the screen goes without a blur). */
export function setPhoneTab(tab: PhoneTab): void {
  commitActiveField()
  usePhoneTab.setState({ tab, focus: null })
}

export function goPage(page: PhonePage): void {
  commitActiveField()
  // „Operacje” from the menu: the list (an open operation closed, an untouched new one dropped).
  if (page === 'operations') selectOperation(null)
  usePhoneTab.setState({ tab: 'main', focus: null })
  navigate({ page })
}

export const goBridge = (): void => goPage('bridge')

function SyncPill() {
  const sync = usePhone((s) => s.sync)
  const text =
    sync.state === 'syncing'
      ? 'synchronizacja…'
      : sync.state === 'offline'
        ? `offline${sync.pending ? ` · ${sync.pending} czeka` : ''}`
        : sync.state === 'auth'
          ? 'zaloguj ponownie'
          : sync.state === 'error'
            ? 'błąd synchronizacji'
            : sync.pending
              ? `${sync.pending} do wysłania`
              : 'zsynchronizowano'
  const tone = sync.state === 'error' || sync.state === 'auth' ? 'text-down border-down/40' : sync.state === 'offline' || sync.pending ? 'text-accent border-accent/40' : 'text-muted border-line-strong'
  return (
    <button data-dense="" className={cx('phone-hit h-[24px] shrink-0 border px-2 text-[11px]', tone)} onClick={() => setPhoneTab('settings')} data-testid="phone-sync" data-state={sync.state} data-pending={sync.pending}>
      {text}
    </button>
  )
}

/**
 * The sign-in expired (T576): said above every screen with its „Zaloguj ponownie” – the pill alone was easy to miss. Signed in
 * again with the same account, the copy and what waits stay; another account – refused, said under it.
 */
function ReloginBanner() {
  const auth = usePhone((s) => s.sync.state === 'auth')
  const pending = usePhone((s) => s.sync.pending)
  const clientId = usePhone((s) => s.clientId)
  const busy = usePhone((s) => s.busy)
  const [error, setError] = useState<string | null>(null)
  if (!auth) return null
  return (
    <div className="shrink-0 border-b border-down/40 bg-panel px-3 py-2" data-testid="phone-relogin">
      <div className="flex items-center gap-2">
        <span className="flex-1 text-[12px] leading-snug text-down">
          Logowanie do OneDrive wygasło – {pending ? `${pending} ${plural(pending, 'zmiana czeka', 'zmiany czekają', 'zmian czeka')} na wysłanie.` : 'synchronizacja wstrzymana.'}
        </span>
        <button
          className="btn btn-accent h-[32px] shrink-0 px-3 text-[12px]"
          disabled={busy}
          onClick={() => {
            setError(null)
            void signIn(clientId).then((ok) => setError(ok ? null : usePhone.getState().message))
          }}
          data-testid="phone-signin-again"
        >
          {busy ? 'Logowanie…' : 'Zaloguj ponownie'}
        </button>
      </div>
      {error && (
        <p className="pt-1.5 text-[12px] leading-snug text-down" data-testid="phone-message">
          {error}
        </p>
      )}
    </div>
  )
}

function TopBar() {
  const shipName = useData((s) => s.fi?.settings.shipName ?? '')
  const conflicts = useData((s) => s.conflicts.length)
  const hidden = useMachine((s) => s.prefs.hideAmounts)
  return (
    <header className="phone-top flex shrink-0 items-center gap-2 border-b border-line bg-panel px-3">
      <div className="flex min-w-0 flex-1 flex-col leading-tight">
        <span className="text-[13px] font-semibold text-fg-strong">Financial Intel</span>
        <span className="truncate text-[11px] text-muted" data-testid="phone-ship">
          okręt <span className="text-accent">{shipName}</span>
          {conflicts > 0 && <span className="text-down"> · konflikty: {conflicts}</span>}
        </span>
      </div>
      <SyncPill />
      {/* U-7: named by its job, not by its „zł” / „•••” (a screen reader read „zł”); the toast without the computer's key (X-3). */}
      <button data-dense="" className={cx('phone-hit h-[28px] w-[34px] border text-[12px]', hidden ? 'border-accent text-accent' : 'border-line-strong text-muted')} onClick={() => toggleHideAmounts({ keys: false })} title="Ukryj kwoty" aria-label="Ukryj kwoty" data-testid="phone-hide-amounts" aria-pressed={hidden}>
        {hidden ? '•••' : 'zł'}
      </button>
    </header>
  )
}

function NavButton({ active, onClick, label, icon, testId, badge = 0 }: { active: boolean; onClick: () => void; label: string; icon: ReactNode; testId: string; badge?: number }) {
  return (
    <button className={cx('relative flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px]', active ? 'text-accent' : 'text-muted')} onClick={onClick} data-testid={testId} data-badge={badge || undefined} aria-current={active ? 'page' : undefined}>
      {icon}
      {label}
      {badge > 0 && <span className="num absolute top-[5px] left-[calc(50%+6px)] min-w-[16px] bg-accent px-1 text-center text-[10px] leading-[16px] text-bg">{badge > 99 ? '99+' : badge}</span>}
    </button>
  )
}

const icon = (page: string) => PAGES.find((p) => p.page === page)?.icon(18)

function BottomNav({ tab, page }: { tab: PhoneTab; page: string }) {
  // The count Mostek reads (X-4, T694) – published by `PhoneInboxWatcher`.
  const reports = useInboxCount()
  const more = tab !== 'main' || ['month', 'radar', 'cargo', 'starmap', 'command', 'intel', 'settings'].includes(page)
  return (
    <nav className="phone-bottom flex shrink-0 items-stretch border-t border-line bg-panel" data-testid="phone-nav">
      <NavButton active={tab === 'main' && page === 'bridge'} onClick={goBridge} label="Pulpit" icon={icon('bridge')} testId="phone-nav-bridge" />
      <NavButton active={tab === 'main' && page === 'operations'} onClick={() => goPage('operations')} label="Operacje" icon={icon('operations')} testId="phone-nav-operations" />
      <button className="mx-1 my-1.5 flex w-[64px] shrink-0 flex-col items-center justify-center bg-accent text-bg" onClick={() => void api.quickOpen()} aria-label="Szybki wpis" data-testid="phone-nav-quick">
        <span className="text-[20px] leading-none">+</span>
        <span className="text-[10.5px] font-medium">Wpis</span>
      </button>
      <NavButton active={tab === 'main' && page === 'inbox'} onClick={() => goPage('inbox')} label="Powiadomienia" icon={<IconInbox size={18} />} badge={reports} testId="phone-nav-inbox" />
      <NavButton active={more} onClick={() => setPhoneTab('more')} label="Więcej" icon={<span className="text-[20px] leading-[18px] tracking-[1px]">⋯</span>} testId="phone-nav-more" />
    </nav>
  )
}

function MoreItem({ onClick, label, sub, glyph, testId }: { onClick: () => void; label: string; sub: string; glyph: ReactNode; testId: string }) {
  return (
    <button className="flex min-h-[56px] w-full items-center gap-3 border-b border-line px-4 text-left active:bg-hover" onClick={onClick} data-testid={testId}>
      <span className="text-muted">{glyph}</span>
      <span className="flex flex-col">
        <span className="text-[14px] text-fg-strong">{label}</span>
        <span className="text-[11.5px] text-muted">{sub}</span>
      </span>
    </button>
  )
}

/** „Więcej”: the month's plan, the radar, the hold, the star map, the command, the intelligence, the budget's settings, this phone's settings. */
function MoreScreen() {
  return (
    <div className="flex flex-col" data-testid="phone-more">
      <MoreItem onClick={() => goPage('month')} label="Plan miesiąca" sub="pensja, koperty, nadwyżka, plan roku" glyph={icon('month')} testId="phone-more-month" />
      <MoreItem onClick={() => goPage('radar')} label="Nadchodzące" sub="90 dni, pożyczki, pozycje planowane, salda kont" glyph={icon('radar')} testId="phone-more-radar" />
      <MoreItem onClick={() => goPage('cargo')} label="Stałe koszty" sub="stałe opłaty, limit stałych kosztów, odkładki" glyph={icon('cargo')} testId="phone-more-cargo" />
      <MoreItem onClick={() => goPage('starmap')} label="Cele" sub="cele, kolejność, ETA" glyph={icon('starmap')} testId="phone-more-starmap" />
      <MoreItem onClick={() => goPage('command')} label="Dowództwo" sub="stopień, seria, misja, rozkazy" glyph={icon('command')} testId="phone-more-command" />
      <MoreItem onClick={() => goPage('intel')} label="Analizy" sub="krzywa majątku, wydatki, prognozy" glyph={icon('intel')} testId="phone-more-intel" />
      <MoreItem onClick={() => goPage('settings')} label="Ustawienia" sub="okręt, konta, kategorie, rezerwy i limity, domownicy" glyph={<IconGear size={18} />} testId="phone-more-budget-settings" />
      <MoreItem onClick={() => setPhoneTab('settings')} label="Telefon" sub="synchronizacja, konto, powiadomienia" glyph={<PhoneGlyph size={18} />} testId="phone-nav-settings" />
    </div>
  )
}

/** The screens that stay on a computer (D92: the import from mBank, the reports, the full Synchronizacja). */
const COMPUTER_ONLY: ReadonlySet<string> = new Set(['import', 'reports', 'sync'])

/** A screen of the computers the phone does not have (yet, or for good – `COMPUTER_ONLY`): said, with the way back. */
function NotOnPhone({ page }: { page: string }) {
  const def = PAGES.find((p) => p.page === page)
  const name = def?.label ?? (page === 'inbox' ? 'Powiadomienia' : page === 'sync' ? 'Synchronizacja' : page === 'settings' ? 'Ustawienia' : page)
  return (
    <div className="flex flex-col items-start gap-3 p-4 text-[13px]" data-testid="phone-not-here" data-page={page}>
      <p className="text-fg">
        {COMPUTER_ONLY.has(page) ? `Ekran „${name}” jest tylko na komputerze.` : `Ekran „${name}” jest na razie tylko na komputerze – na telefonie dochodzi w kolejnych wersjach.`}
      </p>
      <button className="btn h-[40px] px-4 text-[13px]" onClick={goBridge}>
        Wróć na Pulpit
      </button>
    </div>
  )
}

/**
 * The quick entry: the computers' window as a sheet over everything (one window – `host.ts`). It ends on the keyboard's top edge
 * (`--kb-inset`, T577): the amount and „Zapisz” stay above the keyboard, the form scrolls between them.
 */
function QuickSheet() {
  const [open, setOpen] = useState(false)
  useEffect(() => phoneHost().quickSheet.on(setOpen), [])
  const box = useRef<HTMLDivElement>(null)
  // U-7 (T693): open, a dialog for a screen reader with the focus kept inside; closed, nothing of it (it stays mounted – T582).
  return (
    <div
      ref={box}
      className={cx('phone-sheet fixed inset-x-0 top-0 bottom-[var(--kb-inset,0px)] z-50 bg-bg', !open && 'hidden')}
      role={open ? 'dialog' : undefined}
      aria-modal={open || undefined}
      aria-label={open ? 'Szybki wpis' : undefined}
      data-testid="phone-quick-sheet"
      data-open={open ? '1' : undefined}
    >
      {open && <SheetTrap box={box} />}
      <QuickApp />
    </div>
  )
}

/** The focus trap of the quick entry's sheet while it is open (the sheet itself is mounted for good). */
function SheetTrap({ box }: { box: RefObject<HTMLDivElement | null> }) {
  useFocusTrap(box)
  return null
}

export function Shell() {
  const phase = useData((s) => s.phase)
  const message = useData((s) => s.setupMessage)
  const route = useUi((s) => s.route)
  const tab = usePhoneTab((s) => s.tab)
  const focus = usePhoneTab((s) => s.focus)
  // The hidden amounts (D30): every amount of the tree renders masked.
  const hideAmounts = useMachine((s) => s.prefs.hideAmounts)
  setAmountsHidden(hideAmounts)
  // A screen opened from elsewhere (a notification's tap, a link): shown, also over the phone's settings. Operacje left:
  // no operation open there next time (an untouched new one dropped – as on a computer). The computers' Ustawienia → ICTTJ
  // (the docking's and the star map's links): the phone's own ICTTJ folder in „Telefon” (IP15).
  useEffect(
    () =>
      useUi.subscribe((s, prev) => {
        if (s.route === prev.route) return
        if (prev.route.page === 'operations' && s.route.page !== 'operations') selectOperation(null)
        const ictj = s.route.page === 'settings' && s.route.tab === 'ictj'
        usePhoneTab.setState(ictj ? { tab: 'settings', focus: 'ictj' } : { tab: 'main', focus: null })
      }),
    []
  )
  useEffect(() => {
    void boot()
    initIctj()
    initQuickHost()
    initPresence()
    // What iOS shows by the plan is not shown again by the notifier: marked before it looks.
    installPlannedDue()
    initNotifier()
  }, [])
  const screen =
    phase === 'boot' ? (
      <div className="p-4 text-[13px] text-muted">Wczytywanie folderu…</div>
    ) : phase === 'setup' ? (
      <div className="p-4 text-[13px] text-down" data-testid="phone-setup">
        {message ?? 'Folder danych nie jest gotowy.'}
      </div>
    ) : tab === 'settings' ? (
      <PhoneSettings focus={focus} />
    ) : tab === 'more' ? (
      <MoreScreen />
    ) : route.page === 'bridge' ? (
      <PhoneBridge />
    ) : route.page === 'operations' ? (
      <PhoneOperations />
    ) : route.page === 'inbox' ? (
      <PhoneInbox />
    ) : route.page === 'month' ? (
      <MonthPage />
    ) : route.page === 'radar' ? (
      <RadarPage />
    ) : route.page === 'cargo' ? (
      <CargoPage />
    ) : route.page === 'starmap' ? (
      <StarMapPage />
    ) : route.page === 'command' ? (
      <PhoneCommand />
    ) : route.page === 'intel' ? (
      <PhoneIntel />
    ) : route.page === 'settings' ? (
      <PhoneBudgetSettings />
    ) : route.page === 'wizard' ? (
      <PhoneStartNote />
    ) : route.page === 'import' ? (
      // The import's route on the phone: its duplicates (the import itself – a computer's).
      <PhoneDuplicates fallback={<NotOnPhone page="import" />} />
    ) : (
      <NotOnPhone page={route.page} />
    )
  return (
    <CompactContext.Provider value>
      <div className="phone-safe flex h-full flex-col bg-bg" data-amounts={hideAmounts ? 'hidden' : 'shown'} data-testid="phone-shell">
        {phase === 'ready' && <PhoneInboxWatcher />}
        {phase === 'ready' && <PhoneBackground />}
        <TopBar />
        <ReloginBanner />
        <MemoryOnlyBanner className="shrink-0 border-b border-down/40 bg-panel px-3 py-2 text-[12px] leading-snug text-down" />
        <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain" key={tab === 'main' ? route.page : tab}>
          <PhoneTip>{screen}</PhoneTip>
        </main>
        <BottomNav tab={tab} page={route.page} />
        <QuickSheet />
        {/* Each in its own boundary (R2-4, T707): one failing is closed with a toast – never the whole shell's error screen. */}
        <WindowBoundary {...WINDOW_GUARDS.remote}>
          <RemoteChangesDialog />
        </WindowBoundary>
        <WindowBoundary {...WINDOW_GUARDS.guard} resetKey={tab}>
          <GuardDialog />
        </WindowBoundary>
        <WindowBoundary {...WINDOW_GUARDS.docking}>
          <DockingDialog />
        </WindowBoundary>
        <WindowBoundary {...WINDOW_GUARDS.toasts}>
          <Toasts />
        </WindowBoundary>
        {phase === 'ready' && <NoticePlanner />}
      </div>
    </CompactContext.Provider>
  )
}
