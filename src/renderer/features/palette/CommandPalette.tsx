// adapted from ICTTJ src/renderer/features/palette/CommandPalette.tsx @ 84a8339
import { useDeferredValue, useMemo, useRef, useState } from 'react'
import { useFocusTrap } from '../../components/trap'
import { Command } from 'cmdk'
import { byWords, searchRecords, type SearchHits, type SettingsItem } from '@shared/search'
import type { ThemePref } from '@shared/theme'
import type { LayoutPreset } from '@shared/schema'
import { plnText } from '../../components/fields'
import { plDate } from '../../lib/format'
import { useAccounts, useCategories } from '../operations/pickers'
import { api, errorMessage } from '../../lib/api'
import { listOf, saveFirst, saveNow, useData } from '../../store/data'
import { focusPlace, focusRecord, navigate, setPalette, toast, useUi, type SettingsTab } from '../../store/ui'
import { checkForUpdates } from '../../store/update'
import { applyPageLayout } from '../../store/layout'
import { useFleet } from '../../store/fleet'
import { newEntry } from '../../store/quickHost'
import { Kbd, cx } from '../../components/ui'
import { PAGES } from '../screens/pages'
import { SETTINGS_TABS } from '../settings/settingsNav'
import { startWizard } from '../wizard/state'
import { revealAmounts, toggleHideAmounts, useMachine } from '../../store/machine'
import { openOperation, resetFilter } from '../operations/state'
import { openIctj } from '../../store/ictj'
import { openFirstDocking } from '../dock/state'
import { KEYS, pageKeys } from '../../components/shortcuts'
import { readRecent, rememberRecent } from './recent'
import { settlementsShown } from '../radar/settlements'
import { ACTION_WORDS, PLACES, placePanel } from './places'
import { SETTINGS_ITEMS } from './settingsItems'
import { PALETTE_THEMES, PALETTE_TOGGLES, chooseTheme, toggleState, turn, type PaletteToggle } from './toggles'

const GROUP =
  '[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-group-heading]]:text-muted'

const NO_PRESETS: LayoutPreset[] = []

interface Action {
  id: string
  label: string
  keys?: string
  /** More words it is found by, and – of a place within a screen – the screen, said on the right (O3). */
  words?: string
  at?: string
  run: () => void
}

const ITEM = 'flex h-8 items-center gap-2 rounded-lg px-2.5 text-[14px] data-[selected=true]:bg-selected data-[selected=true]:text-fg-strong'
/** Where a row leads (its screen, its tab of Ustawienia) – on the right, as in 6a. */
const AT = 'max-w-[45%] shrink-0 truncate text-[13px] text-muted'
const NO_HITS: SearchHits = { operations: [], containers: [], goals: [], loans: [], members: [], settings: [] }

/**
 * Ctrl+K: every screen, the settings tabs, the commands of the app – and the records (F19): operations (the search of
 * Operacje, the amount too), containers, goals, loans, members and the settings' items; Enter opens one on its screen. What
 * is typed also finds the panels, lists and tabs within the screens (`places.ts`) and this computer's switches, turned at
 * once (`toggles.ts`, O3).
 */
export function CommandPalette() {
  const open = useUi((s) => s.paletteOpen)
  // Each opening its own palette – its typing and its results: the search follows the typing a moment later, and the
  // results of the last opening shown for that moment were opened by an Enter typed fast (the record searched before).
  return open ? <Palette /> : null
}

function Palette() {
  const layoutPresets = useData((s) => s.fi?.settings.layoutPresets ?? NO_PRESETS)
  const page = useUi((s) => s.route.page)
  // „Pokaż na 5 minut” / „do końca sesji” only with the amounts hidden (F40): nothing to hide again otherwise.
  const hidden = useMachine((s) => s.prefs.hideAmounts)
  // Tab never leaves the palette for the page under it (Esc then still closes it); closed – the focus back (AP-34, IN.28).
  const box = useRef<HTMLDivElement>(null)
  useFocusTrap(box)

  const actions: Action[] = useMemo(
    () => [
      { id: 'new-operation', label: 'Nowa operacja', keys: KEYS.newOperation, run: () => newEntry() },
      { id: 'wizard', label: 'Kreator startu budżetu', run: () => startWizard() },
      { id: 'quick', label: 'Szybki wpis (okno nad wszystkimi)', run: () => void api.quickOpen() },
      { id: 'hide-amounts', label: 'Ukryj / pokaż kwoty', keys: KEYS.hideAmounts, run: () => toggleHideAmounts() },
      ...(hidden
        ? [
            { id: 'reveal-5', label: 'Pokaż ukryte kwoty na 5 minut', run: () => void revealAmounts(5) },
            { id: 'reveal-session', label: 'Pokaż ukryte kwoty do końca sesji', run: () => void revealAmounts(null) }
          ]
        : []),
      { id: 'open-ictj', label: 'Otwórz ICT Trade Journal', run: () => void openIctj(() => navigate({ page: 'settings', tab: 'ictj' })) },
      { id: 'dock', label: 'Podział wpływu: następny wpływ z XTB', run: () => (openFirstDocking() ? navigate({ page: 'bridge' }) : toast('Brak wpływów z XTB do podziału.')) },
      ...PAGES.map((p) => ({ id: `page-${p.page}`, label: `${p.label} – ${p.sub}`, keys: pageKeys(p.key), run: () => navigate({ page: p.page }) })),
      { id: 'sync', label: 'Synchronizacja i problemy', keys: KEYS.sync, run: () => navigate({ page: 'sync' }) },
      { id: 'inbox', label: 'Do zrobienia – sprawy czekające na decyzję', keys: KEYS.inbox, run: () => navigate({ page: 'inbox' }) },
      ...SETTINGS_TABS.map((t) => ({ id: `settings-${t.id}`, label: `Ustawienia: ${t.label}`, run: () => navigate({ page: 'settings', tab: t.id }) })),
      ...layoutPresets
        .filter((p) => p.page === page)
        .map((p) => ({ id: `layout-${p.id}`, label: `Układ tej strony: „${p.name}”`, run: () => applyPageLayout(page, p, `Układ „${p.name}”.`) })),
      {
        id: 'save',
        label: 'Zapisz teraz',
        keys: KEYS.save,
        run: () => void saveNow()
      },
      {
        id: 'backup',
        label: 'Kopia zapasowa teraz',
        run: () =>
          void saveFirst('kopia')
            .then(() => api.backupNow())
            .then(
              (path) => toast(`Utworzono kopię: ${path}`, 'success', 6000),
              (e) => toast(errorMessage(e), 'error')
            )
      },
      // UX-78: what the filter of Operacje keeps is cleared from anywhere, and the list shown.
      {
        id: 'clear-filters',
        label: 'Wyczyść filtry Operacji',
        run: () => {
          resetFilter()
          navigate({ page: 'operations' })
        }
      },
      { id: 'folder', label: 'Pokaż folder danych w Eksploratorze', run: () => void api.showInFolder(null) },
      { id: 'logs', label: 'Otwórz folder logów', run: () => void api.openLogs().catch((e) => toast(errorMessage(e), 'error')) },
      { id: 'updates', label: 'Sprawdź aktualizacje', run: () => void checkForUpdates().then(() => navigate({ page: 'settings', tab: 'updates' })) },
      { id: 'help', label: 'Skróty klawiszowe', keys: '?', run: () => window.dispatchEvent(new Event('fi:shortcuts')) },
      // The app quits through its usual close (the writes first); never offered under „Ostatnio” (`recent.ts`).
      { id: 'quit', label: 'Zakończ aplikację', run: () => void api.quitApp().catch((e) => toast(errorMessage(e), 'error')) }
    ].map((a) => (ACTION_WORDS[a.id] ? { ...a, words: ACTION_WORDS[a.id] } : a)),
    [layoutPresets, page, hidden]
  )
  // The panels, lists and tabs within the screens (O3): offered once something is typed.
  const settled = useSettlementsShown()
  const places = useMemo(() => PLACES.filter((p) => settled || p.id !== 'place-settlements'), [settled])

  const [query, setQuery] = useState('')
  const deferred = useDeferredValue(query)
  const hits = useRecordHits(deferred)
  // The commands and the places by the words typed (no Polish letters): named so first, each in its order.
  // An amount typed is looked for among the records only, as before.
  const named = /\p{L}/u.test(query)
  const shownActions = useMemo(() => (query.trim() ? byWords<Action>(query, named ? [...actions, ...places] : actions) : actions), [actions, places, query, named])
  // „Ostatnio” (UX-78): the commands used last, before the rest, while nothing is typed (read at each opening).
  const [recentIds] = useState(readRecent)
  const recent = useMemo(
    () => (query.trim() ? [] : recentIds.map((id) => [...actions, ...places].find((a) => a.id === id)).filter((a): a is Action => !!a)),
    [recentIds, actions, places, query]
  )
  const rest = useMemo(() => (recent.length ? shownActions.filter((a) => !recent.includes(a)) : shownActions), [shownActions, recent])

  const run = (fn: () => void, id?: string) => {
    setPalette(false)
    if (id) rememberRecent(id)
    fn()
  }
  // By what is typed now, not a moment ago (`deferred`): Enter never turns a switch the query does not name.
  const switches = useMemo(() => (named ? byWords<SwitchRow>(query, SWITCHES) : []), [query, named])
  const any = switches.length + shownActions.length + hits.operations.length + hits.containers.length + hits.goals.length + hits.loans.length + hits.members.length + hits.settings.length > 0
  return (
    <div className="fixed inset-0 z-50 flex animate-fade-in items-start justify-center scrim pt-[12vh]" onMouseDown={() => setPalette(false)}>
      <div ref={box} className="w-[640px] animate-pop-in overflow-hidden rounded-lg border border-line-strong bg-panel" onMouseDown={(e) => e.stopPropagation()} data-trap data-testid="palette">
        <Command
          label="Paleta komend"
          loop
          shouldFilter={false}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault()
              setPalette(false)
            }
          }}
        >
          <Command.Input
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder="Komenda, ekran albo wpis: kontrahent, kwota, stała opłata, cel…"
            className="h-12 w-full border-b border-line bg-transparent px-4 text-[14px] text-fg-strong outline-none placeholder:text-dim"
            data-testid="palette-input"
          />
          <Command.List className="max-h-[52vh] overflow-y-auto p-1">
            {!any && <div className="px-3 py-4 text-muted">Nic nie znaleziono.</div>}
            {recent.length > 0 && (
              <Command.Group heading="Ostatnio" className={GROUP} data-testid="palette-recent">
                {recent.map((a) => (
                  <Command.Item key={a.id} value={`recent:${a.id}`} onSelect={() => run(a.run, a.id)} className={ITEM} data-testid="palette-recent-item">
                    <span className="min-w-0 flex-1 truncate">{a.label}</span>
                    {a.at && <span className={AT}>{a.at}</span>}
                    {a.keys && <Kbd>{a.keys}</Kbd>}
                  </Command.Item>
                ))}
              </Command.Group>
            )}
            {rest.length > 0 && (
              <Command.Group heading="Akcje" className={GROUP}>
                {rest.map((a) => (
                  <Command.Item key={a.id} value={`action:${a.id}`} onSelect={() => run(a.run, a.id)} className={ITEM}>
                    <span className="min-w-0 flex-1 truncate">{a.label}</span>
                    {a.at && <span className={AT}>{a.at}</span>}
                    {a.keys && <Kbd>{a.keys}</Kbd>}
                  </Command.Item>
                ))}
              </Command.Group>
            )}
            <RecordGroups hits={hits} run={run} />
            <SettingsGroup hits={hits.settings} switches={switches} query={query} run={run} />
          </Command.List>
        </Command>
      </div>
    </div>
  )
}

type SwitchRow = { id: string; label: string; words?: string } & ({ toggle: PaletteToggle } | { theme: ThemePref })
const SWITCHES: readonly SwitchRow[] = [...PALETTE_THEMES, ...PALETTE_TOGGLES.map((toggle) => ({ id: toggle.id, label: toggle.label, words: toggle.words, toggle }))]

/** „Rozliczenia z domownikami” in Nadchodzące is there – the rule of Pulpit's link to it. */
function useSettlementsShown(): boolean {
  const fleet = useFleet()
  const members = useData((s) => s.fi?.settings.household.members)
  return !!fleet && !!members && settlementsShown(fleet.receivables.members, members)
}

/** The records a query names (F19) – the search of the window's records, once per query. */
function useRecordHits(query: string): SearchHits {
  const transactions = useData((s) => s.records.transactions)
  const containers = useData((s) => s.records.containers)
  const goals = useData((s) => s.records.goals)
  const loans = useData((s) => s.records.loans)
  const fi = useData((s) => s.fi)
  const categories = useCategories()
  const accounts = useAccounts()
  return useMemo(() => {
    if (!fi || !query.trim()) return NO_HITS
    return searchRecords(query, {
      transactions: listOf(transactions),
      containers: listOf(containers),
      goals: listOf(goals),
      loans: listOf(loans),
      members: fi.settings.household.members,
      settings: SETTINGS_ITEMS,
      ctx: { categories, accounts, orders: fi.settings.orders }
    })
  }, [query, transactions, containers, goals, loans, fi, categories, accounts])
}

function RecordGroups({ hits, run }: { hits: SearchHits; run: (fn: () => void) => void }) {
  const accounts = useAccounts()
  const name = (id: string) => accounts.find((a) => a.id === id)?.name ?? ''
  const zl = (g: number) => `${plnText(g)} zł`
  return (
    <>
      {hits.operations.length > 0 && (
        <Command.Group heading="Operacje" className={GROUP}>
          {hits.operations.map((t) => (
            <Command.Item key={t.id} value={`operation:${t.id}`} onSelect={() => run(() => openOperation(t))} className={ITEM} data-testid="palette-operation">
              <span className="num w-[78px] shrink-0 text-muted">{plDate(t.date)}</span>
              <span className="min-w-0 flex-1 truncate">{t.counterparty || t.title || '—'}</span>
              <span className="w-[90px] shrink-0 truncate text-right text-[12px] text-dim">{name(t.accountId)}</span>
              <span className="num w-[100px] shrink-0 text-right text-fg-strong">{zl(t.amount)}</span>
            </Command.Item>
          ))}
        </Command.Group>
      )}
      {hits.containers.length > 0 && (
        <Command.Group heading="Stałe koszty" className={GROUP}>
          {hits.containers.map((c) => (
            <Command.Item key={c.id} value={`container:${c.id}`} onSelect={() => run(() => focusRecord('container', c.id, { page: 'cargo' }))} className={ITEM} data-testid="palette-container">
              <span className="min-w-0 flex-1 truncate">{c.name}</span>
              {c.archived && <span className="text-[12px] text-dim">archiwum</span>}
              <span className="num w-[100px] shrink-0 text-right">{zl(c.amount)}</span>
            </Command.Item>
          ))}
        </Command.Group>
      )}
      {hits.goals.length > 0 && (
        <Command.Group heading="Cele" className={GROUP}>
          {hits.goals.map((g) => (
            <Command.Item key={g.id} value={`goal:${g.id}`} onSelect={() => run(() => focusRecord('goal', g.id, { page: 'starmap' }))} className={ITEM} data-testid="palette-goal">
              <span className="min-w-0 flex-1 truncate">{g.name}</span>
              {g.archived && <span className="text-[12px] text-dim">archiwum</span>}
              {g.target > 0 && <span className="num w-[100px] shrink-0 text-right">{zl(g.target)}</span>}
            </Command.Item>
          ))}
        </Command.Group>
      )}
      {hits.loans.length > 0 && (
        <Command.Group heading="Pożyczki" className={GROUP}>
          {hits.loans.map((l) => (
            <Command.Item key={l.id} value={`loan:${l.id}`} onSelect={() => run(() => focusRecord('loan', l.id, { page: 'radar' }))} className={ITEM} data-testid="palette-loan">
              <span className="min-w-0 flex-1 truncate">{l.name}</span>
              {l.closedAt && <span className="text-[12px] text-dim">zamknięta</span>}
              <span className="num w-[100px] shrink-0 text-right">{zl(l.amount)}</span>
            </Command.Item>
          ))}
        </Command.Group>
      )}
      {hits.members.length > 0 && (
        <Command.Group heading="Domownicy" className={GROUP}>
          {hits.members.map((m) => (
            <Command.Item key={m.id} value={`member:${m.id}`} onSelect={() => run(() => focusRecord('member', m.id, { page: 'settings', tab: 'household' }))} className={ITEM} data-testid="palette-member">
              <span className="min-w-0 flex-1 truncate">{m.name}</span>
              {m.archived && <span className="text-[12px] text-dim">archiwum</span>}
            </Command.Item>
          ))}
        </Command.Group>
      )}
    </>
  )
}

/** The settings a query names: this computer's switches turned at once (their state shown), the rest opened at their field. */
function SettingsGroup({ hits, switches, query, run }: { hits: readonly SettingsItem[]; switches: readonly SwitchRow[]; query: string; run: (fn: () => void) => void }) {
  const prefs = useMachine((s) => s.prefs)
  if (!hits.length && !switches.length) return null
  // One list: named so first, the switches before the places of the same kind. A setting found for what was typed a moment
  // ago and not named now is out.
  const rows = byWords<SwitchRow | SettingsItem>(query, [...switches, ...hits])
  if (!rows.length) return null
  return (
    <Command.Group heading="Ustawienia" className={GROUP}>
      {rows.map((x) => {
        if ('toggle' in x) {
          const on = x.toggle.isOn(prefs)
          return (
            <Command.Item key={x.id} value={`toggle:${x.id}`} onSelect={() => run(() => void turn(x.toggle))} className={ITEM} data-testid="palette-toggle" data-state={on ? 'on' : 'off'}>
              <span className="min-w-0 flex-1 truncate">{x.label}</span>
              <span className={AT}>{toggleState(x.toggle, on)}</span>
              <SwitchMark on={on} />
            </Command.Item>
          )
        }
        if ('theme' in x) {
          const on = prefs.theme === x.theme
          return (
            <Command.Item key={x.id} value={`toggle:${x.id}`} onSelect={() => run(() => void chooseTheme(x.theme))} className={ITEM} data-testid="palette-toggle" data-state={on ? 'on' : 'off'}>
              <span className="min-w-0 flex-1 truncate">{x.label}</span>
              <span className={AT}>{on ? 'wybrany' : 'wybierz'}</span>
            </Command.Item>
          )
        }
        return (
          <Command.Item key={x.id} value={`setting:${x.id}`} onSelect={() => run(() => openSetting(x))} className={ITEM} data-testid="palette-setting">
            <span className="min-w-0 flex-1 truncate">{x.label}</span>
            <span className={AT}>{SETTINGS_TABS.find((t) => t.id === x.tab)?.label}</span>
          </Command.Item>
        )
      })}
    </Command.Group>
  )
}

/** The state of a switch drawn as `Toggle` draws it – the row itself is what is pressed. */
function SwitchMark({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={cx('relative h-[16px] w-[28px] shrink-0 border', on ? 'border-accent bg-accent-soft' : 'border-line-strong bg-bg')}>
      <span className={cx('absolute top-[2px] h-[10px] w-[10px]', on ? 'left-[14px] bg-accent' : 'left-[2px] bg-muted')} />
    </span>
  )
}

function openSetting({ label, tab, panel, field }: SettingsItem): void {
  const route = { page: 'settings', tab: tab as SettingsTab } as const
  if (field) focusPlace({ field, label }, route)
  else if (panel) focusPlace({ panel: placePanel('settings', panel), label }, route)
  else navigate(route)
}
