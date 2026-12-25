// adapted from ICTTJ src/renderer/app/App.tsx @ 84a8339
import { budgetNameOf } from '@shared/schema'
import { useEffect, type ReactNode } from 'react'
import { boot, saveNow, useData } from '../store/data'
import { goBack, goForward, navigate, setPalette, toast, useUi, type Route } from '../store/ui'
import { KEYS, pageKeys } from '../components/shortcuts'
import { initUpdates } from '../store/update'
import { initBankFiles } from '../store/bankFiles'
import { FolderSetup } from '../features/setup/FolderSetup'
import { OpenProgressPanel, useOpenProgress } from '../features/setup/OpenProgress'
import { SettingsPage } from '../features/settings/SettingsPage'
import { SyncPage } from '../features/sync/SyncPage'
import { useSameCopiesGone } from '../features/sync/sameCopies'
import { RemoteChangesDialog } from '../features/sync/RemoteChangesDialog'
import { GuardDialog } from '../features/operations/OperationEditor'
import { CommandPalette } from '../features/palette/CommandPalette'
import { PAGES } from '../features/screens/pages'
import { OperationsPage } from '../features/operations/OperationsPage'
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
import { IntelPage } from '../features/intel/IntelPage'
import { ReportsPage } from '../features/reports/ReportsPage'
import { InboxPage } from '../features/inbox/InboxPage'
import { useInboxCountHost } from '../features/inbox/state'
import { DockingDialog } from '../features/dock/DockingDialog'
import { initIctj, openIctj } from '../store/ictj'
import { noticeReplacedShortcut, toggleHideAmounts, useMachine } from '../store/machine'
import { initQuickHost, newEntry } from '../store/quickHost'
import { initNotifier } from '../store/notifier'
import { useFleet } from '../store/fleet'
import { api, errorMessage } from '../lib/api'
import { plnText, setAmountsHidden } from '../components/fields'
import { capNote } from '@shared/calc/why'
import { shortcutLabel } from '@shared/machine'
import { useFocusPlace } from '../components/focus'
import { Toasts } from '../components/Toasts'
import { IconChevronDown, IconExternal, IconInbox, IconSliders, IconSync } from '../components/icons'
import { Kbd, cx } from '../components/ui'
import { Popover } from '../components/Popover'
import { PageBar } from './PageBar'
import { fileErrorCount } from './syncNotices'
import { SaveIndicator } from './SaveIndicator'
import { Banners } from './Banners'
import { ErrorBoundary } from './ErrorBoundary'
import { WindowBoundary } from './WindowBoundary'
import { WINDOW_GUARDS } from './windowGuards'
import { ShortcutsHelp } from './ShortcutsHelp'
import { DiscardUnsavedDialog } from './DiscardUnsavedDialog'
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
        // A new operation from every screen (B64) – the quick entry over it, in Operacje the editor (D6); not over the
        // palette or a dialog.
        if (useUi.getState().paletteOpen || document.querySelector('[role="dialog"]')) return
        e.preventDefault()
        newEntry()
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
  hint,
  badge,
  testId
}: {
  active: boolean
  onClick: () => void
  icon: ReactNode
  label: string
  /** What the screen holds – only in the tooltip (6a: no subtitles under the names). */
  sub?: string
  /** The shortcut, only in the tooltip (UX-43). */
  hint?: string
  badge?: number
  testId?: string
}) {
  const named = sub ? `${label} – ${sub}` : label
  return (
    <button
      onClick={onClick}
      title={hint ? `${named} (${hint})` : named}
      data-testid={testId}
      data-badge={badge || undefined}
      aria-current={active ? 'page' : undefined}
      className={cx(
        'relative flex h-8 w-full shrink-0 items-center gap-2.5 rounded-lg border px-2.5 text-left text-[14px] transition-colors duration-150',
        active ? 'border-line bg-panel font-semibold text-fg-strong' : 'border-transparent text-fg hover:bg-line/50'
      )}
    >
      <span className={cx('shrink-0', active ? 'text-accent' : 'text-muted')}>{icon}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {badge ? <span className="num min-w-[20px] rounded-md bg-accent px-1.5 text-center text-[12px] leading-[20px] font-semibold text-on-accent">{badge}</span> : null}
    </button>
  )
}

/** A row of the foot menu (the data folder, the quick entry, the help): a text and its shortcut. */
function FootRow({ onClick, children, keys, testId, title }: { onClick: () => void; children: ReactNode; keys?: string; testId: string; title?: string }) {
  return (
    <button className="flex h-8 w-full items-center gap-2 rounded-lg px-2 text-left text-[13px] text-fg hover:bg-hover" onClick={onClick} title={title} data-testid={testId}>
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {keys && <Kbd>{keys}</Kbd>}
    </button>
  )
}

/** The button at the foot of the menu (6a's „Konto i synchronizacja”): the data folder, the quick entry and the help. */
function FootMenu() {
  const dataDir = useData((s) => s.status?.dataDir ?? '')
  const quick = useMachine((s) => s.prefs.quickShortcut)
  return (
    <Popover
      label={
        <>
          <span className="min-w-0 flex-1 truncate text-left">Folder i synchronizacja</span>
          <IconChevronDown size={16} className="shrink-0 text-muted" />
        </>
      }
      title="Folder danych, szybki wpis, skróty klawiszowe"
      buttonClassName="btn h-9 w-full justify-between bg-panel px-2.5 font-normal"
      wrapperClassName="w-full"
      side="up"
      width={200}
      testId="account-menu"
      panelTestId="account-menu-panel"
    >
      {(close) => (
        <>
          <div className="flex flex-col gap-1 px-1">
            <span className="text-[12px] text-muted">Folder danych</span>
            {/* UX-83: the folder opens in the file manager. */}
            <button
              className="num min-w-0 text-left text-[12px] break-all text-fg hover:underline"
              title={dataDir ? `${dataDir} – kliknij, żeby pokazać folder w Eksploratorze` : undefined}
              onClick={() => void api.showInFolder(null).catch((e) => toast(errorMessage(e), 'error'))}
              data-testid="data-dir"
            >
              {dataDir}
            </button>
          </div>
          <div className="h-px bg-line" />
          <FootRow
            onClick={() => {
              close()
              void api.quickOpen()
            }}
            keys={quick ? shortcutLabel(quick) : undefined}
            title="Szybki wpis – okno nad wszystkimi"
            testId="menu-quick"
          >
            Szybki wpis
          </FootRow>
          <FootRow
            onClick={() => {
              close()
              window.dispatchEvent(new Event('fi:shortcuts'))
            }}
            keys="F1"
            title={`Skróty klawiszowe (${KEYS.help})`}
            testId="nav-help"
          >
            Skróty klawiszowe
          </FootRow>
        </>
      )}
    </Popover>
  )
}

/**
 * The side menu (6a, decisions D44, D116): 224 px on the `side` ground; the app's name and the budget's at the top, the
 * screens in order, a line, then Import and the side trips (Do zrobienia, Synchronizacja, Ustawienia, ICTTJ); the
 * save state and the foot menu at the bottom. Rows of 32 px, no subtitles (they are the tooltips), the shortcuts only
 * in the tooltips too.
 */
function SideMenu({ route }: { route: Route }) {
  const shipName = useData((s) => s.fi?.settings.shipName ?? '')
  const issues = useData((s) => s.conflicts.length + fileErrorCount(s.problems))
  const reports = useInboxCountHost()
  const row = (p: (typeof PAGES)[number]) => (
    <NavItem key={p.page} active={route.page === p.page} onClick={() => navigate({ page: p.page })} icon={p.icon(16)} label={p.label} sub={p.sub} hint={pageKeys(p.key)} testId={`nav-${p.page}`} />
  )
  return (
    <nav className="flex w-[224px] shrink-0 flex-col overflow-y-auto border-r border-line bg-side px-3 pt-5 pb-4 [scrollbar-width:none]" data-testid="side-menu">
      <div className="flex shrink-0 flex-col px-2.5">
        <span className="text-[14px] leading-6 font-semibold text-fg-strong">Financial Intel</span>
        <span className="truncate text-[12px] text-muted" data-testid="menu-ship-name">
          {budgetNameOf(shipName)}
        </span>
      </div>
      <div className="mt-5 flex flex-col gap-0.5">{PAGES.filter((p) => p.page !== 'import').map(row)}</div>
      <div className="mx-2.5 my-2.5 h-px shrink-0 bg-line" />
      <div className="flex flex-col gap-0.5">
        {PAGES.filter((p) => p.page === 'import').map(row)}
        <NavItem
          active={route.page === 'inbox'}
          onClick={() => navigate({ page: 'inbox' })}
          icon={<IconInbox size={16} />}
          label="Do zrobienia"
          sub="sprawy czekające na decyzję"
          hint={KEYS.inbox}
          badge={reports}
          testId="nav-inbox"
        />
        <NavItem active={route.page === 'sync'} onClick={() => navigate({ page: 'sync' })} icon={<IconSync size={16} />} label="Synchronizacja" hint={KEYS.sync} badge={issues} testId="nav-sync" />
        <NavItem active={route.page === 'settings'} onClick={() => navigate({ page: 'settings' })} icon={<IconSliders size={16} />} label="Ustawienia" hint={KEYS.settings} testId="nav-settings" />
        <NavItem
          active={false}
          onClick={() => void openIctj(() => navigate({ page: 'settings', tab: 'ictj' }))}
          icon={<IconExternal size={16} />}
          label="Otwórz ICTTJ"
          sub="ICT Trade Journal"
          testId="nav-open-ictj"
        />
      </div>
      <div className="min-h-4 flex-1" />
      <div className="flex shrink-0 flex-col gap-2.5 pt-4">
        <span className="px-2.5">
          <SaveIndicator />
        </span>
        <FootMenu />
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
  if (route.page === 'intel') return <IntelPage />
  if (route.page === 'reports') return <ReportsPage />
  // A screen this version does not have (Dowództwo's route – B3, T728): Pulpit, never an empty window.
  return <BridgePage />
}

/** Today's energy in the tray's tooltip (masked with the amounts). */
function TrayStatus() {
  const fleet = useFleet()
  useMachine((s) => s.prefs.hideAmounts)
  // F29: where today's number comes from, in a line – the allowance less today's spending; less than that, the month's
  // energy and why (AP-13, T371).
  const d = fleet?.daily
  const text = d
    ? `Na dziś: ${plnText(d.energy)} zł${d.cap ? ` (${capNote(d.cap, (g) => `${plnText(g)} zł`)})` : d.spentToday ? ` (przydział ${plnText(d.allowance)} − dziś ${plnText(d.spentToday)})` : ''}`
    : null
  useEffect(() => {
    void api.setTrayStatus(text)
  }, [text])
  return null
}

/**
 * The work in the background (the ICTTJ goals, the household's start, identical conflict copies): its own component – a
 * change of the records renders it, never the whole window (W5). The game freezes no day any more (B3, T715, T729): its
 * files stay as they are.
 */
function Background() {
  useIctjGoalSync()
  useHouseholdSinceSeed()
  useSameCopiesGone()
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
  useFocusPlace()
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
      {/* „Otwórz mimo to?” – another folder while this one is gone with changes no write can save (D148). */}
      <WindowBoundary {...WINDOW_GUARDS.discard}>
        <DiscardUnsavedDialog />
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
