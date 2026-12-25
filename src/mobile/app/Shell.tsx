/**
 * The phone's window (T307, IP0.3, IP1, IP2): the bar with the budget's name, the sync, „zł” and „+” (the quick entry), the
 * screen under its large title, the tabs at the bottom and the quick entry as a sheet over everything (6a, W5 – T764,
 * T765). The screens are the computers' renderer (the same stores, the same numbers) in one column; what the phone does
 * not have yet says so. 1.24.0: the docking window (IP15) and the work in the background of a computer in use (IP24 –
 * `PhoneBackground`); the computers' Ustawienia → ICTTJ is „Telefon” here.
 */
import { budgetNameOf } from '@shared/schema'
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
import { IconBars, IconBox, IconChevronRight, IconEnvelope, IconGrid, IconImage, IconInbox, IconList, IconMore, IconPlus, IconRadar, IconSliders, IconStar } from '@renderer/components/icons'
import { CompactTitle } from '@renderer/components/PageHeader'
import { api } from '@renderer/lib/api'
import { useInboxCount } from '@renderer/store/inboxCount'
import { openScreenFile, useScreen } from '@renderer/features/import/screen'
import { plural } from '@shared/format'
import { signIn, usePhone } from '../phone'
import { phoneHost } from '../hostRef'
import { PhoneBridge } from './PhoneBridge'
import { MemoryOnlyBanner } from './Connect'
import { PhoneSettings } from './PhoneSettings'
import { PhoneOperations } from './PhoneOperations'
import { PhoneInbox, PhoneInboxWatcher } from './PhoneInbox'
import { PhoneDuplicates } from './PhoneDuplicates'
import { PhoneScreenshot, showEarlier } from './PhoneScreenshot'
import { useImagePick } from './useImagePick'
import { MonthPage } from '@renderer/features/month/MonthPage'
import { RadarPage } from '@renderer/features/radar/RadarPage'
import { CargoPage } from '@renderer/features/cargo/CargoPage'
import { StarMapPage } from '@renderer/features/starmap/StarMapPage'
import { PhoneBudgetSettings, PhoneGlyph, PhoneIntel, PhoneStartNote, PhoneTip } from './PhoneScreens'
import { NoticePlanner, installPlannedDue } from './notices'
import { PhoneBackground } from './PhoneBackground'
import { PHONE_TABS, currentTab, type PhoneTab, type PhoneTabId } from './tabs'

/**
 * `focus` – the part of „Telefon” a link opened it for (ICTTJ's folder: the docking's, the star map's); of the screenshot's
 * screen: 'earlier' – its list met instead of another image (T3).
 */
export const usePhoneTab = create<{ tab: PhoneTab; focus: string | null }>(() => ({ tab: 'main', focus: null }))

/** The screens the phone has (the rest says it is on a computer). */
type PhonePage = 'bridge' | 'operations' | 'inbox' | 'month' | 'radar' | 'cargo' | 'starmap' | 'intel' | 'settings'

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
    <button data-dense="" className={cx('phone-hit h-[24px] shrink-0 rounded-md border px-2 text-[11px]', tone)} onClick={() => setPhoneTab('settings')} data-testid="phone-sync" data-state={sync.state} data-pending={sync.pending}>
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

/**
 * The bar over the screen (6a, T764): the budget's name, the sync, „zł” and „+” at the right – a new operation in the quick entry
 * (the phone's „Nowa operacja”, as the computer's main button). The screen's title is the large one under it (`CompactTitle`).
 */
function TopBar() {
  const shipName = useData((s) => s.fi?.settings.shipName ?? '')
  const conflicts = useData((s) => s.conflicts.length)
  const hidden = useMachine((s) => s.prefs.hideAmounts)
  return (
    <header className="phone-top flex shrink-0 items-center gap-2 bg-bg pr-1 pl-4" data-testid="phone-top">
      <span className="min-w-0 flex-1 truncate text-[13px] text-muted" data-testid="phone-ship">
        {budgetNameOf(shipName)}
        {conflicts > 0 && <span className="text-down"> · konflikty: {conflicts}</span>}
      </span>
      <SyncPill />
      {/* U-7: named by its job, not by its „zł” / „•••” (a screen reader read „zł”); the toast without the computer's key (X-3). */}
      <button data-dense="" className={cx('phone-hit h-[28px] w-[34px] rounded-md border text-[12px]', hidden ? 'border-accent text-accent' : 'border-line-strong text-muted')} onClick={() => toggleHideAmounts({ keys: false })} title="Ukryj kwoty" aria-label="Ukryj kwoty" data-testid="phone-hide-amounts" aria-pressed={hidden}>
        {hidden ? '•••' : 'zł'}
      </button>
      <button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-accent active:bg-hover" onClick={() => void api.quickOpen()} aria-label="Nowa operacja" data-testid="phone-nav-quick">
        <IconPlus size={24} strokeWidth={line(24)} />
      </button>
    </header>
  )
}

/** A tab of the bar at the bottom: its icon (24 px, a 1.5 px line) over its name; the screen shown in the accent. */
function NavButton({ active, onClick, label, icon, testId, badge = 0 }: { active: boolean; onClick: () => void; label: string; icon: ReactNode; testId: string; badge?: number }) {
  return (
    <button
      type="button"
      className={cx('relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px]', active ? 'font-semibold text-accent' : 'text-muted')}
      onClick={onClick}
      data-testid={testId}
      data-badge={badge || undefined}
      aria-current={active ? 'page' : undefined}
    >
      {icon}
      {label}
      {badge > 0 && (
        <span className="num absolute top-[2px] left-[calc(50%+9px)] min-w-[18px] rounded-full bg-accent px-1 text-center text-[11px] leading-[16px] font-semibold text-on-accent" aria-hidden>
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </button>
  )
}

/** The stroke on the 16 px grid that draws a 1.5 px line at `size` (6a: every icon a 1.5 px line, the menu's 16 px ones too). */
const line = (size: number): number => (1.5 * 16) / size

/** The tabs' icons: the computers' menu's drawings for the screens (`features/screens/pages.tsx`), three dots for „Więcej”. */
const TAB_ICONS = { bridge: IconGrid, operations: IconList, month: IconEnvelope, starmap: IconStar, more: IconMore } as const
const tabIcon = (id: PhoneTabId): ReactNode => {
  const Icon = TAB_ICONS[id]
  return <Icon size={24} strokeWidth={line(24)} />
}

/** One of the phone's tabs opened: a screen of the budget, or the list of „Więcej”. */
function openTab(id: PhoneTabId): void {
  if (id === 'more') setPhoneTab('more')
  else goPage(id)
}

function BottomNav({ tab, page }: { tab: PhoneTab; page: string }) {
  // The count Pulpit reads (X-4, T694) – published by `PhoneInboxWatcher`; on „Więcej”, whose row „Do zrobienia” is (T765).
  const reports = useInboxCount()
  const current = currentTab(tab, page)
  return (
    <nav className="phone-bottom flex shrink-0 items-stretch border-t border-line bg-side px-1" aria-label="Ekrany" data-testid="phone-nav">
      {PHONE_TABS.map((t) => (
        <NavButton key={t.id} active={current === t.id} onClick={() => openTab(t.id)} label={t.label} icon={tabIcon(t.id)} badge={t.id === 'more' ? reports : 0} testId={`phone-nav-${t.id}`} />
      ))}
    </nav>
  )
}

/** A row of „Więcej” (6a's list): the icon, the name over what it holds, the count when there is one, a chevron. */
function MoreItem({ onClick, label, sub, glyph, testId, badge = 0 }: { onClick: () => void; label: string; sub: string; glyph: ReactNode; testId: string; badge?: number }) {
  return (
    <button type="button" className="group flex min-h-[60px] w-full items-center gap-3 pl-4 text-left active:bg-hover" onClick={onClick} data-testid={testId} data-badge={badge || undefined}>
      <span className="shrink-0 text-muted">{glyph}</span>
      <span className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 border-t border-line pr-3 group-first:border-t-0">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 py-2">
          <span className="text-[16px] text-fg-strong">{label}</span>
          <span className="text-[13px] text-muted">{sub}</span>
        </span>
        {badge > 0 && <span className="num shrink-0 rounded-full bg-accent px-2 text-[12px] leading-[20px] font-semibold text-on-accent">{badge > 99 ? '99+' : badge}</span>}
        <IconChevronRight size={16} className="shrink-0 text-muted" />
      </span>
    </button>
  )
}

/** A card of rows (6a): a surface with a 1 px line and an 8 px radius, 16 px from the screen's edges. */
function RowsCard({ children }: { children: ReactNode }) {
  return <div className="mx-4 overflow-hidden rounded-lg border border-line bg-panel">{children}</div>
}

/** The icons of „Więcej”'s rows: the computers' menu's, 20 px with the same line. */
const ROW_ICON = 20
const rowIcon = (Icon: typeof IconBox): ReactNode => <Icon size={ROW_ICON} strokeWidth={line(ROW_ICON)} />

/**
 * „Więcej” (T765): the screens without a tab of their own – the fixed costs, the coming 90 days, the analyses and what is
 * to do (its count, as on the tab) – then the budget's settings and this phone's (no Dowództwo – B3, T728). Plan miesiąca
 * and Cele are tabs. Under „Do zrobienia”: the operations of a screenshot (D118 (7), T800).
 */
function MoreScreen() {
  const reports = useInboxCount()
  return (
    <div className="flex flex-col gap-4 pb-4" data-testid="phone-more">
      <RowsCard>
        <MoreItem onClick={() => goPage('cargo')} label="Stałe koszty" sub="stałe opłaty, limit stałych kosztów, odkładki" glyph={rowIcon(IconBox)} testId="phone-more-cargo" />
        <MoreItem onClick={() => goPage('radar')} label="Nadchodzące" sub="90 dni, pożyczki, pozycje planowane, salda kont" glyph={rowIcon(IconRadar)} testId="phone-more-radar" />
        <MoreItem onClick={() => goPage('intel')} label="Analizy" sub="krzywa majątku, wydatki, prognozy" glyph={rowIcon(IconBars)} testId="phone-more-intel" />
        <MoreItem onClick={() => goPage('inbox')} label="Do zrobienia" sub="sprawy czekające na decyzję" glyph={rowIcon(IconInbox)} badge={reports} testId="phone-nav-inbox" />
        <MoreItem onClick={() => setPhoneTab('screenshot')} label="Dodaj ze zrzutu ekranu" sub="operacje z XTB albo banku" glyph={rowIcon(IconImage)} testId="phone-more-screenshot" />
      </RowsCard>
      <RowsCard>
        <MoreItem onClick={() => goPage('settings')} label="Ustawienia" sub="nazwa, konta, kategorie, rezerwy i limity, domownicy" glyph={rowIcon(IconSliders)} testId="phone-more-budget-settings" />
        <MoreItem onClick={() => setPhoneTab('settings')} label="Telefon" sub="synchronizacja, powiadomienia, skrót do wpisu, podpis" glyph={<PhoneGlyph size={ROW_ICON} />} testId="phone-nav-settings" />
      </RowsCard>
    </div>
  )
}

/** The screens that stay on a computer (D92: the import from mBank, the reports, the full Synchronizacja). */
const COMPUTER_ONLY: ReadonlySet<string> = new Set(['import', 'reports', 'sync'])

/** A screen of the computers the phone does not have (yet, or for good – `COMPUTER_ONLY`): said, with the way back. */
function NotOnPhone({ page }: { page: string }) {
  const def = PAGES.find((p) => p.page === page)
  const name = def?.label ?? (page === 'inbox' ? 'Do zrobienia' : page === 'sync' ? 'Synchronizacja' : page === 'settings' ? 'Ustawienia' : page)
  return (
    <div className="flex flex-col" data-testid="phone-not-here" data-page={page}>
      <CompactTitle title={name} />
      <div className="flex flex-col items-start gap-3 px-4 text-[14px]">
        <p className="text-fg">
          {COMPUTER_ONLY.has(page) ? `Ekran „${name}” jest tylko na komputerze.` : `Ekran „${name}” jest na razie tylko na komputerze – na telefonie dochodzi w kolejnych wersjach.`}
        </p>
        <button className="btn h-[40px] px-4 text-[13px]" onClick={goBridge}>
          Wróć na Pulpit
        </button>
      </div>
    </div>
  )
}

/**
 * The large title the window draws over a screen scrolled by the window (T764): „Więcej”, „Telefon” and the computers'
 * screens without a head of their own on the phone. Null – the screen draws its own (Pulpit with the day, Operacje and Plan
 * miesiąca inside their scroll, „Do zrobienia” with the count, Ustawienia with its note, the notes of a computer's screen).
 */
function windowTitle(tab: PhoneTab, page: string): string | null {
  if (tab === 'more') return 'Więcej'
  if (tab === 'settings') return 'Telefon'
  if (tab === 'screenshot') return 'Dodaj ze zrzutu ekranu'
  return ['radar', 'cargo', 'starmap', 'intel'].includes(page) ? (PAGES.find((p) => p.page === page)?.label ?? null) : null
}

/**
 * The quick entry: the computers' window as a sheet over everything (one window – `host.ts`). It ends on the keyboard's top edge
 * (`--kb-inset`, T577): the amount and „Zapisz” stay above the keyboard, the form scrolls between them.
 *
 * Opened from outside the app (T2) it may meet a dialog open (at the page's end, the same layer): it goes over it then, and the
 * dialog waits under it as it was. „Ze zrzutu ekranu” (T3): the photos over the sheet – closed without a choice, the entry is
 * still there; an image chosen is read on its screen, the entry's draft waits. Until the image comes (iOS closes the photos
 * first, a big one takes a moment, one of iCloud minutes) the sheet says so and takes no entry – it would vanish with the
 * sheet; closed, it waits for the image no more.
 */
function QuickSheet() {
  const [open, setOpen] = useState(false)
  const [over, setOver] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const shot = useImagePick((f) => {
    // The draft waits with the value of the field typed in.
    commitActiveField()
    void api.quickClose()
    setPhoneTab('screenshot')
    void openScreenFile(f)
  }, 'quick-screenshot-input')
  const { drop } = shot
  useEffect(
    () =>
      phoneHost().quickSheet.on((on) => {
        // Closed while the image is still coming: it is given up, and the sheet opened again takes an entry.
        if (!on) drop()
        setOpen(on)
        setOver(on && document.querySelector('.phone-sheet [aria-modal]') != null)
      }),
    [drop]
  )
  const fromScreenshot = () => {
    // A list read before and not added yet (or one being read) is not lost to another image: it is shown first.
    const { phase } = useScreen.getState().session
    if (phase !== 'review' && phase !== 'reading') return shot.pick()
    void api.quickClose()
    commitActiveField()
    usePhoneTab.setState({ tab: 'screenshot', focus: phase === 'review' ? 'earlier' : null })
    if (phase === 'review') showEarlier()
  }
  // U-7 (T693): open, a dialog for a screen reader with the focus kept inside; closed, nothing of it (it stays mounted – T582).
  return (
    <div
      ref={box}
      className={cx('phone-sheet fixed inset-x-0 top-0 bottom-[var(--kb-inset,0px)] bg-bg', over ? 'z-[55]' : 'z-50', !open && 'hidden')}
      role={open ? 'dialog' : undefined}
      aria-modal={open || undefined}
      aria-label={open ? 'Szybki wpis' : undefined}
      data-testid="phone-quick-sheet"
      data-open={open ? '1' : undefined}
    >
      {open && <SheetTrap box={box} />}
      <QuickApp onScreenshot={fromScreenshot} reading={shot.picking} />
      {shot.field}
    </div>
  )
}

/** The focus trap of the quick entry's sheet while it is open (the sheet itself is mounted for good). */
function SheetTrap({ box }: { box: RefObject<HTMLDivElement | null> }) {
  useFocusTrap(box)
  return null
}

/** The list of an earlier image added or discarded: the note about it goes with it. */
const earlierDone = () => usePhoneTab.setState({ focus: null })

export function Shell() {
  const phase = useData((s) => s.phase)
  const message = useData((s) => s.setupMessage)
  const route = useUi((s) => s.route)
  const tab = usePhoneTab((s) => s.tab)
  const focus = usePhoneTab((s) => s.focus)
  const title = windowTitle(tab, route.page)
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
    ) : phase === 'setup' && tab !== 'settings' ? (
      // A folder the phone cannot open (TEL-3): its reason; „Telefon” (the sync's pill) still opens – the sync, the account,
      // another folder.
      <div className="p-4 text-[13px] text-down" data-testid="phone-setup">
        {message ?? 'Folder danych nie jest gotowy.'}
      </div>
    ) : tab === 'settings' ? (
      <PhoneSettings focus={focus} />
    ) : tab === 'more' ? (
      <MoreScreen />
    ) : tab === 'screenshot' ? (
      <PhoneScreenshot onOpen={goPage} earlier={focus === 'earlier'} onEarlierDone={earlierDone} />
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
          <PhoneTip>
            {phase === 'ready' && title && <CompactTitle title={title} />}
            {screen}
          </PhoneTip>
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
