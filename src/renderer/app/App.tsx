// adapted from ICTTJ src/renderer/app/App.tsx @ 84a8339
import { useEffect, type ReactNode } from 'react'
import { boot, saveNow, useData } from '../store/data'
import { goBack, goForward, navigate, setPalette, useUi, type Route } from '../store/ui'
import { KEYS, pageKeys } from '../components/shortcuts'
import { initUpdates } from '../store/update'
import { initBankFiles } from '../store/bankFiles'
import { FolderSetup } from '../features/setup/FolderSetup'
import { OpenProgressPanel, useOpenProgress } from '../features/setup/OpenProgress'
import { SettingsPage } from '../features/settings/SettingsPage'
import { SyncPage } from '../features/sync/SyncPage'
import { RemoteChangesDialog } from '../features/sync/RemoteChangesDialog'
import { GuardDialog } from '../features/operations/OperationEditor'
import { CommandPalette } from '../features/palette/CommandPalette'
import { PAGES } from '../features/screens/pages'
import { OperationsPage } from '../features/operations/OperationsPage'
import { newOperation } from '../features/operations/state'
import { ImportPage } from '../features/import/ImportPage'
import { MonthPage } from '../features/month/MonthPage'
import { CargoPage } from '../features/cargo/CargoPage'
import { WizardPage } from '../features/wizard/WizardPage'
import { initWizardAutoOpen } from '../features/wizard/state'
import { BridgeDetachHost, BridgePage } from '../features/bridge/BridgePage'
import { StarMapPage } from '../features/starmap/StarMapPage'
import { RadarPage } from '../features/radar/RadarPage'
import { useIctjGoalSync } from '../features/starmap/sync'
import { useHouseholdSinceSeed } from '../features/household/actions'
import { CommandPage } from '../features/command/CommandPage'
import { IntelPage } from '../features/intel/IntelPage'
import { ReportsPage } from '../features/reports/ReportsPage'
import { InboxPage } from '../features/inbox/InboxPage'
import { useInboxCountHost } from '../features/inbox/state'
import { GameCelebrations } from '../features/command/Celebration'
import { FreezeQuestion } from '../features/command/FreezeQuestion'
import { useGameAdvance, useGameCelebrations } from '../store/game'
import { DockingDialog } from '../features/dock/DockingDialog'
import { initIctj, openIctj } from '../store/ictj'
import { noticeReplacedShortcut, toggleHideAmounts, useMachine } from '../store/machine'
import { initQuickHost } from '../store/quickHost'
import { initNotifier } from '../store/notifier'
import { useFleet } from '../store/fleet'
import { api } from '../lib/api'
import { plnText, setAmountsHidden } from '../components/fields'
import { capNote } from '@shared/calc/why'
import { Toasts } from '../components/Toasts'
import { IconExternal, IconGear, IconInbox, IconSync } from '../components/icons'
import { cx } from '../components/ui'
import { PageBar } from './PageBar'
import { Banners } from './Banners'
import { ErrorBoundary } from './ErrorBoundary'
import { WindowBoundary } from './WindowBoundary'
import { WINDOW_GUARDS } from './windowGuards'
import { ShortcutsHelp } from './ShortcutsHelp'
import { initPresence } from '../store/presence'

/**
 * "Back" and "forward" (UX-12): the mouse's back / forward buttons and Alt+← / Alt+→ on every page; Esc on the side
 * trips (Ustawienia, Synchronizacja). Not while a dialog, the palette, a menu or a text field has the key.
 */
function useBackNavigation(): void {
  useEffect(() => {
    const busy = () => !!document.querySelector('[role="dialog"], [aria-expanded="true"]') || useUi.getState().paletteOpen
    const typing = () => {
      const el = document.activeElement as HTMLElement | null
      return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
    }
    const onMouse = (e: MouseEvent) => {
      if ((e.button !== 3 && e.button !== 4) || busy()) return
      e.preventDefault()
      if (e.button === 3) goBack()
      else goForward()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        // A field keeps Alt+arrows for itself; the screens only change from the page.
        if (e.defaultPrevented || busy() || typing() || useData.getState().phase !== 'ready') return
        e.preventDefault()
        if (e.key === 'ArrowLeft') goBack()
        else goForward()
        return
      }
      if (e.key !== 'Escape' || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || busy()) return
      if (typing()) return
      const route = useUi.getState().route
      if (route.page === 'settings' || route.page === 'sync' || route.page === 'inbox') goBack()
    }
    window.addEventListener('mouseup', onMouse)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mouseup', onMouse)
      window.removeEventListener('keydown', onKey)
    }
  }, [])
}

function useGlobalHotkeys(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (useData.getState().phase !== 'ready') return
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return
      const k = e.key.toLowerCase()
      // Over an open dialog the screens, the palette and the side trips do not open (UX-11): a change of screen would
      // close the dialog with what it holds. Ctrl+K still closes the palette (it is no dialog); Ctrl+N, $ and S as before.
      const dialog = !!document.querySelector('[role="dialog"]')
      const digit = /^Digit(\d)$/.exec(e.code)?.[1]
      const def = !e.shiftKey && digit ? PAGES.find((p) => p.key === digit) : undefined
      const overDialog = dialog && (def || (k === 'y' && e.shiftKey) || (k === 'm' && e.shiftKey) || e.key === ',')
      if (overDialog) return
      if (k === 'k') {
        if (dialog && !useUi.getState().paletteOpen) return
        e.preventDefault()
        setPalette(!useUi.getState().paletteOpen)
        return
      }
      // Ctrl+1…0: the screens in the menu's order (by key position, so Shift / the layout do not matter).
      if (def) {
        e.preventDefault()
        navigate({ page: def.page })
      } else if (k === 'n' && !e.shiftKey) {
        // A new operation from every screen (B64) – not over the palette or a dialog.
        if (useUi.getState().paletteOpen || document.querySelector('[role="dialog"]')) return
        e.preventDefault()
        newOperation()
      } else if (k === 'y' && e.shiftKey) {
        e.preventDefault()
        navigate({ page: 'sync' })
      } else if (k === 'm' && e.shiftKey) {
        e.preventDefault()
        navigate({ page: 'inbox' })
      } else if (e.key === '$' || (e.shiftKey && e.code === 'Digit4')) {
        e.preventDefault()
        toggleHideAmounts()
      } else if (e.key === ',') {
        e.preventDefault()
        navigate({ page: 'settings' })
      } else if (k === 's' && !e.shiftKey) {
        e.preventDefault()
        // The palette's „Zapisz teraz” does the same (N62).
        void saveNow()
      } else return
      // Every shortcut the app handled closes the palette.
      if (useUi.getState().paletteOpen) setPalette(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

function NavItem({
  active,
  onClick,
  icon,
  label,
  sub,
  keys,
  hint,
  badge,
  testId
}: {
  active: boolean
  onClick: () => void
  icon: ReactNode
  label: string
  sub?: string
  /** The shortcut written in the row (the screens' Ctrl+digit). */
  keys?: string
  /** The shortcut only in the tooltip (UX-43): the bottom rows have no room for it beside their names. */
  hint?: string
  badge?: number
  testId?: string
}) {
  const shortcut = keys ?? hint
  return (
    <button
      onClick={onClick}
      title={shortcut ? `${label} (${shortcut})` : label}
      data-testid={testId}
      data-badge={badge || undefined}
      aria-current={active ? 'page' : undefined}
      className={cx(
        'relative flex h-[38px] w-full shrink-0 items-center gap-2.5 border-l-2 px-3 text-left transition-colors duration-150',
        active ? 'border-accent bg-accent-soft text-accent' : 'border-transparent hover:bg-hover hover:text-fg-strong',
        !active && 'text-fg'
      )}
    >
      <span className="shrink-0">{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col leading-tight">
        <span className="truncate text-[12.5px]">{label}</span>
        {sub && <span className={cx('truncate text-[10.5px]', active ? 'text-accent/70' : 'text-dim')}>{sub}</span>}
      </span>
      {keys && <span className="num text-[10px] text-dim">{keys}</span>}
      {badge ? <span className="num min-w-[16px] bg-accent px-1 text-center text-[10px] text-bg">{badge}</span> : null}
    </button>
  )
}

/** The side menu (decision D44): the ship's name, the screens in order, Synchronizacja and Ustawienia at the bottom. */
function SideMenu({ route }: { route: Route }) {
  const shipName = useData((s) => s.fi?.settings.shipName ?? '')
  const issues = useData((s) => s.conflicts.length + s.problems.filter((p) => p.kind !== 'unknown-file').length)
  const reports = useInboxCountHost()
  return (
    <nav className="flex w-[208px] shrink-0 flex-col overflow-y-auto border-r border-line bg-panel [scrollbar-width:none]" data-testid="side-menu">
      <div className="flex h-[52px] shrink-0 flex-col justify-center border-b border-line px-3">
        <span className="text-[13px] font-semibold tracking-wide text-fg-strong">Financial Intel</span>
        <span className="truncate text-[11px] text-muted" data-testid="menu-ship-name">
          okręt <span className="text-accent">{shipName}</span>
        </span>
      </div>
      <div className="flex flex-col py-1">
        {PAGES.map((p) => (
          <NavItem
            key={p.page}
            active={route.page === p.page}
            onClick={() => navigate({ page: p.page })}
            icon={p.icon(16)}
            label={p.label}
            sub={p.sub}
            keys={pageKeys(p.key)}
            testId={`nav-${p.page}`}
          />
        ))}
      </div>
      <div className="flex-1" />
      <div className="flex flex-col border-t border-line py-1">
        <NavItem
          active={route.page === 'inbox'}
          onClick={() => navigate({ page: 'inbox' })}
          icon={<IconInbox size={16} />}
          label="Meldunki"
          sub="do rozpatrzenia"
          hint={KEYS.inbox}
          badge={reports}
          testId="nav-inbox"
        />
        <NavItem
          active={false}
          onClick={() => void openIctj(() => navigate({ page: 'settings', tab: 'ictj' }))}
          icon={<IconExternal size={16} />}
          label="Otwórz ICTTJ"
          sub="ICT Trade Journal"
          testId="nav-open-ictj"
        />
        <NavItem active={route.page === 'sync'} onClick={() => navigate({ page: 'sync' })} icon={<IconSync size={16} />} label="Synchronizacja" hint={KEYS.sync} badge={issues} testId="nav-sync" />
        <NavItem active={route.page === 'settings'} onClick={() => navigate({ page: 'settings' })} icon={<IconGear size={16} />} label="Ustawienia" hint={KEYS.settings} testId="nav-settings" />
        <button
          className="mx-3 my-1.5 flex h-[22px] items-center justify-center border border-line-strong text-[11px] text-muted hover:text-fg-strong"
          title={`Skróty klawiszowe (${KEYS.help})`}
          onClick={() => window.dispatchEvent(new Event('fi:shortcuts'))}
          data-testid="nav-help"
        >
          ? skróty
        </button>
      </div>
    </nav>
  )
}

function Page({ route }: { route: Route }) {
  if (route.page === 'settings') return <SettingsPage />
  if (route.page === 'sync') return <SyncPage />
  if (route.page === 'inbox') return <InboxPage />
  if (route.page === 'operations') return <OperationsPage />
  if (route.page === 'import') return <ImportPage />
  if (route.page === 'month') return <MonthPage />
  if (route.page === 'cargo') return <CargoPage />
  if (route.page === 'wizard') return <WizardPage />
  if (route.page === 'bridge') return <BridgePage />
  if (route.page === 'starmap') return <StarMapPage />
  if (route.page === 'radar') return <RadarPage />
  if (route.page === 'command') return <CommandPage />
  if (route.page === 'intel') return <IntelPage />
  if (route.page === 'reports') return <ReportsPage />
  return null
}

/** Today's energy in the tray's tooltip (masked with the amounts). */
function TrayStatus() {
  const fleet = useFleet()
  useMachine((s) => s.prefs.hideAmounts)
  // F29: where today's number comes from, in a line – the allowance less today's spending; less than that, the month's
  // energy and why (AP-13, T371).
  const d = fleet?.daily
  const text = d
    ? `Energia dziś: ${plnText(d.energy)} zł${d.cap ? ` (${capNote(d.cap, (g) => `${plnText(g)} zł`)})` : d.spentToday ? ` (przydział ${plnText(d.allowance)} − dziś ${plnText(d.spentToday)})` : ''}`
    : null
  useEffect(() => {
    void api.setTrayStatus(text)
  }, [text])
  return null
}

/**
 * The work in the background (the game's days, the ICTTJ goals, the household's start, the celebrations): its own
 * component – a change of the records renders it, never the whole window (W5).
 */
function Background() {
  useIctjGoalSync()
  useHouseholdSinceSeed()
  useGameAdvance()
  useGameCelebrations()
  return null
}

export function App() {
  const phase = useData((s) => s.phase)
  // Ctrl+$ (D30): every amount of the tree renders masked; the change renders the whole tree again (no memoized parts).
  const hideAmounts = useMachine((s) => s.prefs.hideAmounts)
  setAmountsHidden(hideAmounts)
  const route = useUi((s) => s.route)
  useGlobalHotkeys()
  useBackNavigation()
  useEffect(() => {
    // Before the first folder is shown (UX-79): a new empty one opens the start wizard by itself.
    initWizardAutoOpen()
    void boot()
    initIctj()
    initBankFiles()
    initQuickHost()
    initPresence()
    initNotifier()
    initUpdates()
  }, [])

  // The background first and in one place: it stays mounted whatever the phase.
  return (
    <>
      <Background />
      {phase === 'boot' ? <BootScreen /> : phase === 'setup' ? <SetupPhase /> : <Window route={route} hideAmounts={hideAmounts} />}
    </>
  )
}

function SetupPhase() {
  return (
    <>
      <FolderSetup />
      <Toasts />
    </>
  )
}

function Window({ route, hideAmounts }: { route: Route; hideAmounts: boolean }) {
  // The window is up: a shortcut the start replaced (AltGr – B29) is told once.
  useEffect(noticeReplacedShortcut, [])
  return (
    <div className="flex h-full" data-amounts={hideAmounts ? 'hidden' : 'shown'}>
      <SideMenu route={route} />
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Outside the screen's boundary, each part in its own (R2-4, T707): one failing is closed or hidden, said in a toast. */}
        <WindowBoundary {...WINDOW_GUARDS.pageBar} resetKey={route.page}>
          <PageBar />
        </WindowBoundary>
        <WindowBoundary {...WINDOW_GUARDS.banners} resetKey={route.page}>
          <Banners />
        </WindowBoundary>
        {/* isolate: z-indexes inside a page (chart layers) stay under the bar's menus */}
        <main className="isolate min-h-0 flex-1 animate-fade-in" key={route.page}>
          <ErrorBoundary onReset={() => navigate({ page: 'bridge' })} onBridge={route.page === 'bridge'}>
            <Page route={route} />
          </ErrorBoundary>
        </main>
      </div>
      <WindowBoundary {...WINDOW_GUARDS.palette}>
        <CommandPalette />
      </WindowBoundary>
      <WindowBoundary {...WINDOW_GUARDS.docking}>
        <DockingDialog />
      </WindowBoundary>
      <WindowBoundary {...WINDOW_GUARDS.celebration}>
        <GameCelebrations />
      </WindowBoundary>
      {/* Days without the bank's data due to freeze (AP-14): asked before they freeze. */}
      <WindowBoundary {...WINDOW_GUARDS.freeze}>
        <FreezeQuestion />
      </WindowBoundary>
      <WindowBoundary {...WINDOW_GUARDS.tray}>
        <TrayStatus />
      </WindowBoundary>
      <WindowBoundary {...WINDOW_GUARDS.detached}>
        <BridgeDetachHost />
      </WindowBoundary>
      <WindowBoundary {...WINDOW_GUARDS.shortcuts}>
        <ShortcutsHelp />
      </WindowBoundary>
      <WindowBoundary {...WINDOW_GUARDS.remote}>
        <RemoteChangesDialog />
      </WindowBoundary>
      {/* „Zmienić operację?” – kept when its editor is left (AP-8). */}
      <WindowBoundary {...WINDOW_GUARDS.guard} resetKey={route.page}>
        <GuardDialog />
      </WindowBoundary>
      <WindowBoundary {...WINDOW_GUARDS.toasts}>
        <Toasts />
      </WindowBoundary>
    </div>
  )
}

/** Starting with the remembered folder: its reading, step by step (1.4.1), with „Przerwij”. */
function BootScreen() {
  const [progress] = useOpenProgress()
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-muted" data-testid="boot">
      <span>Wczytywanie…</span>
      {progress && (
        <div className="w-[600px]">
          <OpenProgressPanel progress={progress} />
        </div>
      )}
    </div>
  )
}
