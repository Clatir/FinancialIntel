// adapted from ICTTJ src/renderer/features/settings/SettingsPage.tsx and TransferTab.tsx @ 84a8339
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { BackupInfo, TrayPrefs } from '@shared/api'
import { budgetNameOf } from '@shared/schema'
import { daysBetween, warsawNow } from '@shared/calc/dates'
import { api, errorMessage } from '../../lib/api'
import { countLabel, fmtBytes, plDateTime } from '../../lib/format'
import { saveFirst, switchFolder, unsavedReport, updateSettings, useData, useFolderLocked } from '../../store/data'
import { OpenProgressPanel, useOpenProgress } from '../setup/OpenProgress'
import { rescanWithToast } from '../sync/rescan'
import { navigate, toast, useUi, type SettingsTab } from '../../store/ui'
import { autostartOf, refreshTrayPrefs, setTrayPrefs, useTray } from '../../store/tray'
import { openExternalSafe, UpdatesTab } from './UpdatesTab'
import { FOLDER_FORMAT_PAGE } from '@shared/update'
import { AccountsTab } from './AccountsTab'
import { CategoriesTab } from './CategoriesTab'
import { ImportTab } from './ImportTab'
import { LayersTab, NotifyTab, QuickEntryPanel, ViewTab } from './MachineTabs'
import { IctjTab } from './IctjTab'
import { HouseholdTab } from './HouseholdTab'
import { RecoverDialog } from './RecoverDialog'
import { IconFolder, IconPlus, IconSync } from '../../components/icons'
import { Field, NameInput, Panel, Segmented, Toggle, cx } from '../../components/ui'
import { PaneEdge, usePaneWidth } from '../../components/layout'
import { MachineOnly } from './MachineOnly'
import { openMachineSetup } from './MachineSetup'
import { SETTINGS_GROUPS, SETTINGS_TABS, readSettingsTab, rememberSettingsTab } from './settingsNav'

export { SETTINGS_TABS }

export function SettingsPage() {
  const nav = usePaneWidth('menu', 224, 180, 320)
  const route = useUi((s) => s.route)
  // No tab named (Ctrl+, the menu): the one shown last on this computer (UX-78).
  const tab = (route.page === 'settings' && route.tab) || readSettingsTab()
  useEffect(() => {
    rememberSettingsTab(tab)
  }, [tab])
  const fi = useData((s) => s.fi)
  const readOnly = useFolderLocked()
  const switching = useData((s) => s.switching)
  if (!fi) return null
  // The budget's settings (fi.json) in a read-only folder: to look at only (N2); this computer's ones stay at hand.
  const budgetTab = tab === 'general' || tab === 'accounts' || tab === 'categories' || tab === 'layers' || tab === 'household'
  const locked = readOnly && budgetTab
  return (
    <div className="flex h-full min-h-0">
      <nav className="flex shrink-0 flex-col overflow-y-auto border-r border-line bg-side p-3" style={{ width: nav.width }}>
        {/* UX-68: where the changes are saved – the fields keep a draft until they are left, the switches act at once. */}
        <p className="px-2.5 pb-1 text-[12px] leading-snug text-muted" data-testid="settings-autosave">
          Zmiany zapisują się od razu – po wyjściu z pola, puszczeniu suwaka albo kliknięciu.
        </p>
        {SETTINGS_GROUPS.map((g) => (
          <div key={g.id} className="flex flex-col" data-testid={`settings-group-${g.id}`}>
            <div className="label mt-3 px-2.5 py-1">{g.label}</div>
            {g.tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => navigate({ page: 'settings', tab: t.id })}
                className={cx(
                  'min-h-8 rounded-lg px-2.5 py-1 text-left text-[14px] leading-tight transition-colors duration-150',
                  tab === t.id ? 'bg-selected font-semibold text-fg-strong' : 'text-fg hover:bg-selected'
                )}
                data-testid={`settings-tab-${t.id}`}
              >
                {t.label}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <PaneEdge pane={nav} side="left" />
      <div className="min-w-0 flex-1 overflow-y-auto px-8 pb-6">
        <div className="flex max-w-[980px] flex-col">
          {/* On every tab (AP-28, US.31): Import z banku and ICTTJ hold the budget's settings beside this computer's. */}
          {readOnly && (
            <p className="mb-4 text-[13px] text-warn" data-testid="settings-read-only" data-tab={budgetTab ? 'budget' : 'machine'}>
              {switching ? 'Trwa otwieranie innego folderu – ustawień budżetu nie można teraz zmieniać.' : 'Folder jest tylko do odczytu – ustawienia budżetu można tylko oglądać.'}
              {!budgetTab && ' Ustawienia oznaczone „tylko ten komputer” działają jak zwykle.'}
            </p>
          )}
          <fieldset disabled={locked} className="contents">
            {tab === 'general' && <GeneralTab />}
            {tab === 'accounts' && <AccountsTab />}
            {tab === 'categories' && <CategoriesTab />}
            {tab === 'layers' && <LayersTab />}
            {tab === 'household' && <HouseholdTab />}
            {tab === 'import' && <ImportTab />}
            {tab === 'ictj' && <IctjTab />}
            {tab === 'notify' && <NotifyTab />}
            {tab === 'view' && <ViewTab />}
            {tab === 'folder' && <FolderTab />}
            {tab === 'system' && <SystemTab />}
            {tab === 'updates' && <UpdatesTab />}
          </fieldset>
        </div>
      </div>
    </div>
  )
}

function Row({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('grid items-center gap-2 border-b border-line/70 py-1', className)}>{children}</div>
}

// ---------------------------------------------------------------- general

function GeneralTab() {
  const shipName = useData((s) => budgetNameOf(s.fi?.settings.shipName))
  return (
    <>
      <Panel title="Nazwa budżetu">
        <div className="flex flex-col gap-2">
          <Field label="Nazwa budżetu">
            <NameInput
              className="w-[260px]"
              value={shipName}
              maxLength={40}
              emptyMessage="Budżet musi mieć nazwę."
              onChange={(name) => updateSettings((f) => ({ ...f, settings: { ...f.settings, shipName: name } }))}
              aria-label="Nazwa budżetu"
              data-testid="ship-name-input"
            />
          </Field>
          <p className="text-[12px] text-muted">Widać ją w menu bocznym i na Pulpicie. Wspólna dla wszystkich Twoich komputerów (zapisana w fi.json).</p>
        </div>
      </Panel>
    </>
  )
}

/** What happens when the folder changes on another computer while it is open here (settings.sync.remoteChanges). */
function TwoComputersPanel() {
  const mode = useData((s) => s.fi?.settings.sync.remoteChanges ?? 'merge')
  const others = useData((s) => s.status?.otherMachines ?? [])
  const readOnly = useFolderLocked()
  return (
    <Panel title="Praca na kilku komputerach" testId="settings-two-computers">
      <fieldset disabled={readOnly} className="flex flex-col gap-2 text-[12px]">
        <Segmented
          size="sm"
          value={mode}
          onChange={(remoteChanges) => updateSettings((f) => ({ ...f, settings: { ...f.settings, sync: { ...f.settings.sync, remoteChanges } } }))}
          options={[
            { value: 'merge', label: 'Scalaj zmiany, pytaj tylko przy konflikcie' },
            { value: 'ask', label: 'Zawsze pytaj przed przyjęciem zmian' }
          ]}
          aria-label="Zmiany z drugiego komputera"
        />
        <p className="text-[12px] text-muted">
          Gdy na jednym komputerze zmienisz wpis, drugi dostaje tę zmianę przez OneDrive. „Scalaj”: zmiana jest przyjmowana od razu, a gdy ten sam wpis
          edytujesz właśnie tutaj, zmiany z obu komputerów łączą się pole po polu – pytanie pojawia się tylko o pola zmienione po obu stronach. „Zawsze
          pytaj”: każdą zmianę z drugiego komputera najpierw widzisz i wybierasz scal / zachowaj moją / weź z drugiego. Odrzucona wersja zostaje w
          historii wpisu.
        </p>
        {others.length > 0 && (
          <div className="text-[12px] text-warn" data-testid="settings-other-machines">
            Folder otwarty też na: {others.map((m) => `${m.machine} (${m.inUse !== false ? 'w użyciu' : 'w zasobniku'})`).join(', ')}. Komputer w zasobniku nie zapisuje
            nic w tle (cele z ICTTJ) i zostawia powiadomienia komputerowi w użyciu.
          </div>
        )}
      </fieldset>
    </Panel>
  )
}

// ---------------------------------------------------------------- folder

const BACKUP_KIND: Record<BackupInfo['kind'], string> = {
  daily: 'dzienna',
  weekly: 'tygodniowa',
  manual: 'ręczna',
  'pre-import': 'przed importem',
  'pre-migration': 'przed migracją'
}

/** A backup this old or older is a warning (F2): the daily one is made every day the app runs. */
const BACKUP_STALE_DAYS = 3

/** How old the newest backup is, in whole days of Warsaw ('dziś', 'wczoraj', 'N dni temu'); null = none. */
function backupAge(files: readonly BackupInfo[], now = new Date()): { text: string; days: number } | null {
  if (!files.length) return null
  const newest = Math.max(...files.map((f) => f.mtimeMs))
  const days = daysBetween(warsawNow(new Date(newest)).date, warsawNow(now).date)
  return { text: days <= 0 ? 'dziś' : days === 1 ? 'wczoraj' : `${days} dni temu`, days }
}

/** The newest backup's age; a warning when it is older than 3 days (F2), and why the last daily one did not come (B123). */
function BackupAge({ files, failure }: { files: readonly BackupInfo[]; failure: { at: string; message: string; file?: string } | null }) {
  const age = backupAge(files.filter((f) => f.kind !== 'pre-migration'))
  const stale = !!age && age.days > BACKUP_STALE_DAYS
  return (
    <>
      {age && (
        <p className={cx('mb-2 text-[12px]', stale ? 'text-warn' : 'text-muted')} data-testid="backup-age" data-stale={stale ? '1' : '0'}>
          Ostatnia kopia: {age.text}
          {stale && ' – starsza niż 3 dni: sprawdź folder kopii albo zrób kopię teraz.'}
        </p>
      )}
      {failure && (
        <p className="mb-2 text-[12px] text-warn" data-testid="backup-failure">
          Kopia dzienna nie powstała ({plDateTime(failure.at, true)}): {failure.message}
          {/* A data file not read (OneDrive) – the message names it; the folder of backups is no cause then. */}
          {!failure.file && ' – sprawdź, czy folder kopii jest dostępny (np. dysk podłączony).'}
        </p>
      )}
    </>
  )
}

function BackupRow({ b, disabled, onRecover }: { b: BackupInfo; disabled: boolean; onRecover: (b: BackupInfo) => void }) {
  return (
    <div className="grid grid-cols-[120px_minmax(0,1fr)_90px_150px_auto] items-center gap-2 border-b border-line/60 py-[3px] text-[12px] last:border-b-0" data-testid="backup-row">
      <span className="text-muted">{BACKUP_KIND[b.kind]}</span>
      <button className="num truncate text-left hover:text-fg-strong" onClick={() => api.showPath(b.path)} title={b.path}>
        {b.name}
      </button>
      <span className="num text-right text-muted">{fmtBytes(b.bytes)}</span>
      <span className="num text-right text-dim">{plDateTime(b.mtimeMs, true)}</span>
      <button className="btn px-1.5 text-[12px]" disabled={disabled} title="Porównaj z bieżącym folderem i odzyskaj wybrane wpisy albo cały folder" onClick={() => onRecover(b)} data-testid="backup-recover">
        Odzyskaj…
      </button>
    </div>
  )
}

function FolderTab() {
  const status = useData((s) => s.status)
  const info = useData((s) => s.appInfo)
  const loadMs = useData((s) => s.loadMs)
  const count = useData((s) => Object.values(s.records).reduce((n, m) => n + Object.keys(m).length, 0))
  const [recent, setRecent] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [backups, setBackups] = useState<Awaited<ReturnType<typeof api.listBackups>> | null>(null)
  // The backup whose recovery window is open (F3).
  const [recovering, setRecovering] = useState<BackupInfo | null>(null)
  const loadBackups = useCallback(async () => {
    try {
      setBackups(await api.listBackups())
    } catch (e) {
      toast(errorMessage(e), 'error')
    }
  }, [])
  useEffect(() => {
    void api.getConfig().then((c) => setRecent(c.recentDirs))
    void loadBackups()
  }, [status?.dataDir, loadBackups])
  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      toast(errorMessage(e), 'error', 7000)
    } finally {
      setBusy(false)
    }
  }
  // While another folder opens (B31): its progress and „Przerwij” here, the buttons off, no edits anywhere.
  const switching = useData((s) => s.switching)
  const [progress, resetProgress] = useOpenProgress()
  const switchTo = async (fn: () => ReturnType<typeof api.pickDataDir>, dropNewer = false): Promise<void> => {
    // Changes this version can never write (B67): another folder drops them – asked first, as closing the window does.
    const newer = unsavedReport().newer
    if (newer && !dropNewer)
      return toast(
        `Zmian wpisów zapisanych przez nowszą wersję aplikacji (${newer}) ta wersja nie zapisze – po zmianie folderu przepadną. Zaktualizuj aplikację albo zmień folder mimo to.`,
        'error',
        12000,
        { label: 'Zmień mimo to', run: () => void switchTo(fn, true) }
      )
    resetProgress()
    const res = await switchFolder(fn)
    if ('unsaved' in res) toast(`${res.unsaved} Folder nie został zmieniony.`, 'error', 8000)
    else if (res.ok) toast('Otwarto folder danych.', 'success')
    else if (res.reason !== 'cancelled') {
      // As on the setup screen (B53): new data in a remembered folder found empty or missing only on purpose; a folder
      // of other files – its FinancialIntel subfolder.
      const dir = res.dir
      const startOver = res.remembered && (res.problem === 'empty' || res.problem === 'missing') && dir
      const action = startOver
        ? { label: 'Utwórz tu nowe dane', run: () => void switchTo(() => api.openDataDir(dir, true, true)) }
        : res.problem === 'other' && res.subfolder
          ? { label: 'Utwórz podfolder FinancialIntel', run: () => void switchTo(() => api.openDataDir(res.subfolder!, true)) }
          : undefined
      toast(res.message, 'error', action ? 12000 : 6000, action)
    }
  }
  return (
    <>
      <Panel title="Bieżący folder danych" actions={<MachineOnly />}>
        <div className="flex flex-col gap-2">
          <div className="num text-[13px] break-all text-fg-strong" data-testid="settings-data-dir">
            {status?.dataDir}
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn" onClick={() => api.showInFolder(null)}>
              <IconFolder size={13} /> Pokaż w Eksploratorze
            </button>
            <button className="btn" disabled={switching} onClick={() => switchTo(() => api.pickDataDir('open'))}>
              Otwórz inny folder…
            </button>
            <button className="btn" disabled={switching} onClick={() => switchTo(() => api.pickDataDir('create'))}>
              <IconPlus size={13} /> Nowe dane w innym folderze…
            </button>
            <button className="btn" onClick={() => void rescanWithToast()}>
              <IconSync size={13} /> Przeskanuj
            </button>
          </div>
          {switching && progress && <OpenProgressPanel progress={progress} />}
          <p className="text-[12px] text-muted">
            Żeby przenieść dane, zamknij aplikację, przenieś cały folder w Eksploratorze i wskaż go tutaj. Wszystkie ścieżki w plikach są względne, więc
            folder działa w nowym miejscu bez zmian.
          </p>
          {/* The folder's format for one's own tools (AP-47, T476): the description in the public repository. */}
          <p className="text-[12px] text-muted">
            Własne narzędzia (skrypt, arkusz) mogą czytać pliki folderu – tylko do odczytu, nie zapisuj do niego, gdy aplikacja działa.{' '}
            <button type="button" className="text-accent hover:underline" onClick={() => openExternalSafe(FOLDER_FORMAT_PAGE)} data-testid="settings-folder-format">
              Opis formatu folderu i przykładowy skrypt ›
            </button>
          </p>
        </div>
      </Panel>
      <TwoComputersPanel />
      <Panel title="Informacje">
        {/* Two columns while each is wide enough for a label and a button (T776); one in the narrowest window. */}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-x-6 gap-y-1 text-[12px]">
          <Field label="Format danych">
            <span className="num">
              v{status?.folderSchemaVersion} (aplikacja obsługuje v{status?.appSchemaVersion})
            </span>
          </Field>
          <Field label="Wersja aplikacji">
            <span className="num" data-testid="app-version">
              {info?.version}
            </span>
          </Field>
          <Field label="Ten komputer">
            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <span className="num min-w-0 truncate" title={info?.machineName}>{info?.machineName}</span>
              <button type="button" className="btn shrink-0 text-[12px]" onClick={openMachineSetup} title="ICTTJ, skrót, start z Windows, powiadomienia, token – ustawienia tego komputera" data-testid="machine-setup-open">
                Ustaw na tym komputerze…
              </button>
            </span>
          </Field>
          <Field label="Wczytanie">
            <span className="num">
              {countLabel(count, 'wpis', 'wpisy', 'wpisów')} · {loadMs} ms
            </span>
          </Field>
          <Field label="Ustawienia lokalne">
            <span className="flex min-w-0 items-center gap-2">
              <span className="num truncate text-[12px] text-muted" title={info?.userDataDir}>
                {info?.userDataDir}
              </span>
              <button
                type="button"
                className="btn shrink-0 text-[12px]"
                title="Folder logs z plikiem main.log (do zgłaszania problemów)"
                onClick={() => api.openLogs().catch((e) => toast(errorMessage(e), 'error'))}
                data-testid="open-logs"
              >
                Otwórz folder logów
              </button>
            </span>
          </Field>
        </div>
      </Panel>
      <Panel
        title="Kopie zapasowe"
        actions={
          <div className="flex gap-1">
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await saveFirst('kopia')
                  const path = await api.backupNow()
                  toast(`Utworzono kopię: ${path}`, 'success', 6000)
                  await loadBackups()
                })
              }
              data-testid="backup-now"
            >
              Kopia teraz
            </button>
            {backups && (
              <button className="btn" title="Pokaż folder kopii" onClick={() => api.showPath(backups.dir)}>
                <IconFolder size={12} />
              </button>
            )}
          </div>
        }
      >
        <p className="mb-2 text-[12px] text-muted">
          Raz dziennie – przy starcie i w tle, gdy aplikacja działa w zasobniku – ZIP danych bez historii zmian (zostaje 14 dziennych i 8
          tygodniowych); „Kopia teraz” – 5 ostatnich ręcznych (szósta usuwa najstarszą); przed każdym importem z banku (10 ostatnich) i przed migracją formatu
          zawsze. Folder kopii wybierasz na każdym komputerze osobno:{' '}
          <span className="num">{backups?.dir}</span>
        </p>
        {backups && <BackupAge files={[...backups.files, ...(backups.earlier ?? []).flatMap((e) => e.files)]} failure={backups.failure} />}
        {backups && backups.files.length === 0 && (
          <span className="text-[12px] text-dim">{backups.earlier?.length ? 'W tym folderze kopii jeszcze nie ma – wcześniejsze są niżej.' : 'Brak kopii.'}</span>
        )}
        {backups?.files.map((b) => <BackupRow key={b.path} b={b} disabled={switching} onRecover={setRecovering} />)}
        {/* The folder of backups changed (AP-28, DA.14): the backups made before stay on the list, under their folder. */}
        {backups?.earlier?.map((e) => (
          <div key={e.dir} className="mt-2" data-testid="backup-earlier">
            <div className="mb-1 flex items-center gap-2 text-[12px] text-muted">
              <span className="min-w-0 truncate">
                Wcześniejszy folder kopii ({countLabel(e.files.length, 'kopia', 'kopie', 'kopii')}): <span className="num">{e.dir}</span>
              </span>
              <button className="btn btn-ghost shrink-0 px-1.5" title="Pokaż ten folder" onClick={() => api.showPath(e.dir)}>
                <IconFolder size={12} />
              </button>
            </div>
            {e.files.map((b) => (
              <BackupRow key={b.path} b={b} disabled={switching} onRecover={setRecovering} />
            ))}
          </div>
        ))}
        {recovering && (
          <RecoverDialog
            backup={recovering}
            label={BACKUP_KIND[recovering.kind]}
            onClose={() => setRecovering(null)}
            onFolder={() => {
              const path = recovering.path
              setRecovering(null)
              // A large folder's backup takes a while to unpack before the new folder opens.
              toast('Rozpakowywanie kopii do nowego folderu…', 'info', 4000)
              void switchTo(() => api.backupToFolder(path))
            }}
          />
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button className="btn" disabled={busy} onClick={() => run(async () => void (await api.setBackupDir('pick'), await loadBackups()))}>
            Zmień folder kopii…
          </button>
          <button className="btn" disabled={busy} onClick={() => run(async () => void (await api.setBackupDir('default'), await loadBackups()))}>
            Domyślny (backups/ w folderze danych)
          </button>
          <span className="text-[12px] text-dim">ustawienie tego komputera – np. dysk lokalny zamiast OneDrive</span>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <button
            className="btn"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await saveFirst('eksport')
                const path = await api.exportZip()
                if (path) toast(`Zapisano ZIP: ${path}`, 'success', 6000)
              })
            }
            data-testid="export-zip"
          >
            Eksport: ZIP całego folderu…
          </button>
          <span className="text-[12px] text-dim">
            Z historią zmian (kopie dzienne są bez niej). Odzyskanie: „Odzyskaj…” przy kopii – wybrane wpisy albo cały folder do nowego folderu obok.
          </span>
        </div>
      </Panel>
      {recent.length > 1 && (
        <Panel title="Ostatnio używane foldery" actions={<MachineOnly />}>
          {recent
            .filter((d) => d !== status?.dataDir)
            .map((d) => (
              <Row key={d} className="grid-cols-[1fr_auto]">
                <span className="num truncate text-[12px]">{d}</span>
                <button className="btn" disabled={switching} onClick={() => switchTo(() => api.openDataDir(d, false))} data-testid="recent-folder-open">
                  Otwórz
                </button>
              </Row>
            ))}
        </Panel>
      )}
    </>
  )
}

// ---------------------------------------------------------------- system

/** Tray and start with Windows (decision D46): settings of this computer. */
function SystemTab() {
  const prefs = useTray((s) => s.prefs)
  // The system's entry as it is now, each time the tab is shown (przegląd 3 N5).
  useEffect(() => {
    void refreshTrayPrefs()
  }, [])
  const change = (patch: Partial<Pick<TrayPrefs, 'closeToTray' | 'launchAtLogin'>>) => setTrayPrefs(patch).catch((e: unknown) => toast(`Nie udało się zapisać: ${errorMessage(e)}`, 'error'))
  if (!prefs)
    return (
      <>
        <Panel title="Zasobnik i start z Windows">Wczytywanie…</Panel>
        <QuickEntryPanel />
      </>
    )
  const autostart = autostartOf(prefs)
  return (
    <>
      <Panel title="Zasobnik i start z Windows" name="Zasobnik i start z Windows (ten komputer)" actions={<MachineOnly />}>
        <div className="flex flex-col gap-2.5 text-[12px]">
          <Toggle
            checked={prefs.closeToTray}
            onChange={(closeToTray) => void change({ closeToTray })}
            label="Zamykaj do zasobnika – przypomnienia i powiadomienia działają dalej; „Zakończ” w menu ikony przy zegarze"
            data-testid="tray-close"
          />
          <Toggle
            checked={autostart.on}
            disabled={!prefs.loginSupported}
            onChange={(launchAtLogin) => void change({ launchAtLogin })}
            label="Uruchamiaj z Windows (ukryta w zasobniku)"
            data-testid="tray-login"
          />
          {autostart.note && (
            <p className="text-[12px] text-warn" data-testid="tray-login-note">
              {autostart.note}
            </p>
          )}
          {!prefs.loginSupported && <p className="text-[12px] text-dim">Start z systemem działa w zainstalowanej albo przenośnej wersji dla Windows.</p>}
          <p className="text-[12px] text-muted">
            Te ustawienia są zapisane na tym komputerze (nie w folderze danych). Start z Windows włączysz też w kreatorze startu. Ikona pokazuje w
            dymku kwotę „na dziś” (dzienny przydział), a jej menu – szybki wpis.
          </p>
        </div>
      </Panel>
      <QuickEntryPanel />
    </>
  )
}
