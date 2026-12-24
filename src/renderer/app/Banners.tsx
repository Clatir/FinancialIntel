// adapted from ICTTJ src/renderer/app/Banners.tsx @ 84a8339
import { useEffect, useState, type ReactNode } from 'react'
import { warsawNow } from '@shared/calc/dates'
import { conflictNotice } from '@shared/conflictNotice'
import { plnText } from '../components/fields'
import { useDictNames } from '../features/history/HistoryDialog'
import { acceptNewer } from '../features/sync/acceptNewer'
import { useOpenConflicts } from '../features/sync/sameCopies'
import { useData, useFolderLocked } from '../store/data'
import { focusRecord, navigate, useUi } from '../store/ui'
import { finishStart, startLeftText, startWizard, useWizard, WIZARD_STEPS } from '../features/wizard/state'
import { downloadUpdate, restartToUpdate, sayUpdated, showUpdates, useUpdate } from '../store/update'
import { asksAutostart, loadTrayPrefs, setTrayPrefs, useInstallWhen, useTray } from '../store/tray'
import { openExternalSafe } from '../features/settings/UpdatesTab'
import { MachineSetupDialog, dismissMachineSetup, openMachineSetup, useMachineSetup } from '../features/settings/MachineSetup'
import { IconSync, IconWarn } from '../components/icons'
import { cx } from '../components/ui'
import { fileErrorCount, pendingFileCount, syncNotices } from './syncNotices'

interface BannerItem {
  key: string
  /** Which record it is about, in bold before the text. */
  lead?: string
  text: string
  /** After the text, always whole: what else waits. */
  more?: string
  /** Up to two lines instead of one: the words the choice is made on. */
  wrap?: true
  icon?: ReactNode
  actions?: Array<{ label: string; onClick: () => void; accent?: boolean; disabled?: boolean; testId?: string }>
  onClose?: () => void
}

function useUpdateBanners(): BannerItem[] {
  const s = useUpdate((x) => x.state)
  const when = useInstallWhen(s?.atStart)
  // Hidden for this session only ("later"); key = phase + version.
  const [hidden, setHidden] = useState<string | null>(null)
  useEffect(() => sayUpdated(s), [s])
  if (!s) return []
  const items: BannerItem[] = []
  const v = s.release?.version ?? ''
  const key = `${s.phase}:${v}`
  if (hidden === key) return items
  const close = () => setHidden(key)
  if (s.phase === 'ready')
    items.push({
      key: 'update-ready',
      icon: <IconSync size={16} className="shrink-0 text-accent" />,
      text: `Wersja ${v} jest pobrana – zainstaluje się ${when}.`,
      wrap: true,
      actions: [
        { label: 'Uruchom ponownie teraz', onClick: () => void restartToUpdate(), accent: true, testId: 'banner-restart-update' },
        { label: 'Szczegóły', onClick: showUpdates }
      ],
      onClose: close
    })
  else if (s.phase === 'available' && (s.mode === 'manual' || !s.prefs.autoDownload))
    items.push({
      key: 'update-available',
      icon: <IconSync size={16} className="shrink-0 text-accent" />,
      text: `Dostępna nowa wersja ${v}.`,
      actions: [
        s.mode === 'manual'
          ? { label: 'Pobierz ze strony', onClick: () => s.release && openExternalSafe(s.release.htmlUrl), accent: true }
          : { label: 'Pobierz', onClick: () => void downloadUpdate(), accent: true, testId: 'banner-download-update' },
        { label: 'Szczegóły', onClick: showUpdates }
      ],
      onClose: close
    })
  else if (s.phase === 'downloading' && !s.prefs.autoDownload) {
    const pct = s.progress?.total ? Math.round((s.progress.received / s.progress.total) * 100) : null
    items.push({
      key: 'update-downloading',
      icon: <IconSync size={16} className="shrink-0 text-accent" />,
      text: `Pobieranie wersji ${v}…${pct != null ? ` ${pct}%` : ''}`
    })
  }
  return items
}

/** The conflict to decide (O2): which record, what differs, the newer version in one click – or its card to compare. */
function useConflictBanner(): BannerItem[] {
  const conflicts = useOpenConflicts()
  const names = useDictNames()
  const locked = useFolderLocked()
  const notice = conflictNotice(conflicts, { amount: (g) => `${plnText(g)} zł`, foreign: (h) => plnText(h), names })
  if (!notice) return []
  return [
    {
      key: 'sync',
      lead: notice.lead,
      text: notice.text,
      wrap: true,
      more: notice.more,
      actions: [
        ...(notice.quick ? [{ label: 'Zaakceptuj nowszą', onClick: () => void acceptNewer(notice.ids), accent: true, disabled: locked, testId: 'banner-sync-accept-newer' }] : []),
        { label: notice.compare ? 'Porównaj' : 'Rozstrzygnij', onClick: () => focusRecord('conflict', notice.ids[0]!, { page: 'sync' }), accent: !notice.quick, testId: 'banner-sync-compare' }
      ]
    }
  ]
}

export function Banners() {
  const status = useData((s) => s.status)
  const conflict = useConflictBanner()
  const errors = useData((s) => fileErrorCount(s.problems))
  const pending = useData((s) => pendingFileCount(s.problems))
  const updates = useUpdateBanners()
  const budgetStart = useData((s) => (s.fi ? s.fi.settings.budget.start : undefined))
  // The engine already counts from an opening balance (N23, T25 – `budgetStartOf`: one dated today or before): the wizard
  // is still to run, the banner says what it adds. Looked at only before the start.
  const fromOpening = useData((s) => {
    if (!s.fi || s.fi.settings.budget.start) return false
    const today = warsawNow().date
    return Object.values(s.records.balances ?? {}).some((e) => e.record.kind === 'opening' && e.record.date <= today)
  })
  const page = useUi((s) => s.route.page)
  // The wizard under way (AF-11): the banner goes back to it, its answers kept.
  const wizardStep = useWizard((w) => (w.active ? w.step : null))
  const tray = useTray((s) => s.prefs)
  const machineSetup = useMachineSetup((s) => s.pending)
  // The budget's start not whole in the folder (T446): what it lacks – „Dokończ” writes it.
  const startLeft = useData((s) => s.startLeft)
  const startMissing = useData((s) => s.startMissing)
  useEffect(() => {
    void loadTrayPrefs()
  }, [])
  const items: BannerItem[] = []
  // The reason is a newer version's file (UX-18): the way out is an update – the banner leads to it.
  if (status?.readOnlyReason)
    items.push({
      key: 'ro',
      text: status.readOnlyReason,
      ...(/nowsza wersja aplikacji/i.test(status.readOnlyReason) ? { actions: [{ label: 'Aktualizacje', onClick: showUpdates, accent: true, testId: 'banner-ro-updates' }] } : {})
    })
  // Only a computer in use (a move in its window within 10 min – D86): one in the tray writes nothing in the background.
  const others = (status?.otherMachines ?? []).filter((m) => m.inUse !== false)
  if (others.length)
    items.push({
      key: 'other',
      text: `Ten folder jest też w użyciu na: ${others.map((m) => m.machine).join(', ')} (ruch w oknie w ostatnich 10 min). Skończ tam pracę albo zakończ tam aplikację (ikona w zasobniku → „Zakończ”), żeby uniknąć konfliktów.`
    })
  if (status?.migratedFrom != null)
    items.push({ key: 'mig', text: `Dane zaktualizowano z formatu v${status.migratedFrom} do v${status.appSchemaVersion}. Kopia sprzed migracji: ${status.backupPath}` })
  items.push(...conflict)
  for (const n of syncNotices(errors, pending))
    items.push({
      key: n.key,
      text: n.text,
      // Waiting for OneDrive is no warning: the sync's icon, muted.
      ...(n.key === 'pending' ? { icon: <IconSync size={16} className="shrink-0 text-muted" /> } : {}),
      actions: [{ ...n.action, onClick: () => navigate({ page: 'sync' }) }]
    })
  // A folder without a running budget: the start wizard (spec, „Kreator startu”) – not while it runs.
  if (budgetStart === null && page !== 'wizard' && !status?.readOnly)
    items.push({
      key: 'wizard',
      icon: <IconWarn size={16} className="shrink-0 text-warn" />,
      text:
        wizardStep != null
          ? `Kreator startu jest w toku (krok ${wizardStep + 1} z ${WIZARD_STEPS.length}) – wpisane odpowiedzi czekają; wróć do niego, żeby uruchomić budżet.`
          : fromOpening
            ? 'Budżet liczy się na razie od salda otwarcia, bez planu: kreator startu ustawi od dziś salda, pensję, warstwy budżetu i koperty.'
            : 'Budżet jeszcze nie wystartował: kreator startu ustawi salda, pensję, warstwy budżetu i koperty.',
      actions: [{ label: wizardStep != null ? 'Wróć do kreatora' : 'Kreator startu', onClick: startWizard, accent: true, testId: 'banner-wizard-start' }]
    })
  if (startLeft && startMissing.length && !status?.readOnly)
    items.push({
      key: 'start-left',
      text: startLeftText(startLeft, startMissing),
      actions: [{ label: 'Dokończ', onClick: () => void finishStart(), accent: true, testId: 'banner-start-finish' }]
    })
  // A budget opened on a new computer (AP-28): what is set on every computer apart – the start with Windows among them.
  const setupHere = machineSetup && !!budgetStart
  if (setupHere)
    items.push({
      key: 'machine-setup',
      text: 'Pierwsze otwarcie tego budżetu na tym komputerze – ICTTJ, skrót szybkiego wpisu, start z Windows, powiadomienia i token ustawiasz na każdym komputerze osobno.',
      actions: [{ label: 'Ustaw na tym komputerze', onClick: openMachineSetup, accent: true, testId: 'banner-machine-setup-open' }],
      onClose: dismissMachineSetup
    })
  // Another computer with the running budget (N100, D64): the start with Windows asked once – the wizard asked the first.
  if (asksAutostart(tray, !!budgetStart) && !status?.readOnly && !setupHere)
    items.push({
      key: 'autostart',
      text: 'Uruchamiać Financial Intel z Windows na tym komputerze? Przypomnienia i powiadomienia działają wtedy w tle (ukryta w zasobniku).',
      actions: [
        { label: 'Tak, z Windows', onClick: () => void setTrayPrefs({ launchAtLogin: true }), accent: true, testId: 'banner-autostart-yes' },
        { label: 'Nie', onClick: () => void setTrayPrefs({ autostartAsked: true }), testId: 'banner-autostart-no' }
      ]
    })
  items.push(...updates)
  if (!items.length) return <MachineSetupDialog />
  return (
    <div className="flex flex-col">
      <MachineSetupDialog />
      {items.map((b) => (
        <div
          key={b.key}
          className="mx-8 mb-3 flex min-h-[40px] items-center gap-3 rounded-lg border border-line bg-tint px-4 py-1 text-[13px] text-fg-strong"
          data-testid={`banner-${b.key}`}
        >
          {b.icon ?? <IconWarn size={16} className="shrink-0 text-warn" />}
          <span className={b.wrap ? 'line-clamp-2' : 'truncate'} title={b.lead ? `${b.lead}: ${b.text}` : b.text}>
            {b.lead && <strong className="font-semibold">{b.lead}: </strong>}
            {b.text}
          </span>
          {b.more && <span className="shrink-0 text-muted">{b.more}</span>}
          {(b.actions?.length || b.onClose) && (
            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              {b.actions?.map((a) => (
                <button key={a.label} className={cx('btn h-[28px]', a.accent && 'btn-accent')} disabled={a.disabled} onClick={a.onClick} data-testid={a.testId}>
                  {a.label}
                </button>
              ))}
              {b.onClose && (
                <button className="btn btn-ghost h-[28px] w-[28px] justify-center px-0" title="Ukryj" onClick={b.onClose}>
                  ×
                </button>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
