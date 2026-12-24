// adapted from ICTTJ src/renderer/app/TopBar.tsx @ 84a8339
import { addMonths } from '@shared/calc/dates'
import { PAGE_LABELS } from '@shared/panels'
import { useData } from '../store/data'
import { useToday } from '../store/fleet'
import { setPalette, useUi } from '../store/ui'
import { setFilter, useOperationsUi } from '../features/operations/state'
import { pageDef } from '../features/screens/pages'
import { dayOfMonthLabel, longDateLabel, monthLabel } from '../lib/format'
import { usePageHeaderStore, type HeaderMonth } from '../store/pageHeader'
import { newEntry } from '../store/quickHost'
import { KEYS } from '../components/shortcuts'
import { IconPlus, IconSearch } from '../components/icons'
import { Kbd } from '../components/ui'
import { PageHeader, type PageHeaderMonth } from '../components/PageHeader'
import { RemoteChangesChip } from '../features/sync/RemoteChangesDialog'
import { LayoutMenu } from '../features/layout/LayoutMenu'
import { MattersCount } from '../features/inbox/InboxPage'
import { revealAmounts, useMachine } from '../store/machine'

/** The amounts hidden (Ctrl+$, idleness, the start – F40): said, and shown for a while or for the session. */
function HiddenAmounts() {
  const hidden = useMachine((s) => s.prefs.hideAmounts)
  if (!hidden) return null
  return (
    <span className="flex shrink-0 items-center gap-2 text-[13px] text-muted" data-testid="amounts-hidden">
      <span className="max-[1180px]:hidden">Kwoty ukryte</span>
      <button className="btn" onClick={() => void revealAmounts(5)} title="Pokaż kwoty na 5 minut – potem znów ukryte" data-testid="reveal-5">
        Pokaż na 5 min
      </button>
      <button className="btn" onClick={() => void revealAmounts(null)} title="Pokaż kwoty do zamknięcia aplikacji – bez ukrywania po bezczynności (zablokowany ekran i tak je chowa)" data-testid="reveal-session">
        do końca sesji
      </button>
    </span>
  )
}

/**
 * The month of the switcher: what the screen gave the bar (`useHeaderMonth`), else – on Operacje – the month of the
 * list's period (the switcher is only there while the period is a month; a range or the whole history has none).
 */
function useBarMonth(page: string): PageHeaderMonth | null {
  const given: HeaderMonth | null = usePageHeaderStore((s) => s.month)
  const period = useOperationsUi((s) => s.filter.period)
  if (page === 'operations' && period.kind === 'month') {
    const month = period.month
    return {
      label: monthLabel(month),
      onPrev: () => setFilter({ period: { kind: 'month', month: addMonths(month, -1) } }),
      onNext: () => setFilter({ period: { kind: 'month', month: addMonths(month, 1) } })
    }
  }
  return page === 'operations' ? null : given
}

/**
 * The head of every screen (6a, `PageHeader`): its title, the date and the day of the month, the month switcher where
 * the screen has a month, the hidden amounts, changes from another computer, the page's layout, the search (the command
 * palette – Ctrl+K) and the main button „Nowa operacja”. The data folder and the save state are in the side menu.
 */
export function PageBar() {
  const page = useUi((s) => s.route.page)
  const readOnly = useData((s) => !!s.status?.readOnly)
  const readOnlyReason = useData((s) => s.status?.readOnlyReason ?? null)
  const month = useBarMonth(page)
  const def = pageDef(page)
  const title = def?.label ?? PAGE_LABELS[page] ?? page
  // The start wizard has no panels to show or hide (N61): no „Układ” there.
  const wizard = page === 'wizard'
  // Ticking (the review after 6a): the date under the title moves on at midnight with the window open.
  const today = useToday()
  return (
    <PageHeader title={title} subtitle={def ? `${longDateLabel(today)} · ${dayOfMonthLabel(today)}` : page === 'inbox' ? <MattersCount /> : undefined} month={month}>
      <HiddenAmounts />
      <RemoteChangesChip />
      {!wizard && <LayoutMenu />}
      <button
        className="flex h-8 w-[240px] shrink-0 items-center gap-2 rounded-lg border border-line-strong bg-panel px-2.5 text-left text-[13px] text-muted transition-colors duration-150 hover:border-fg/40 max-[1180px]:w-[168px]"
        onClick={() => setPalette(true)}
        title={`Szukaj i komendy (${KEYS.palette})`}
        data-testid="open-palette"
      >
        <IconSearch size={16} />
        <span className="flex-1">Szukaj</span>
        <Kbd>{KEYS.palette}</Kbd>
      </button>
      <button
        className={`btn btn-accent shrink-0${readOnly ? ' opacity-50' : ''}`}
        onClick={() => newEntry()}
        title={readOnly ? (readOnlyReason ?? 'Folder jest tylko do odczytu – zmiany nie są zapisywane.') : `Nowa operacja (${KEYS.newOperation})`}
        data-testid="header-new-operation"
      >
        <IconPlus size={16} /> Nowa operacja
      </button>
    </PageHeader>
  )
}
