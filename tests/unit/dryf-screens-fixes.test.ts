/**
 * Fixes carried over from ICTTJ to the screens (drift report of 21.12.2026, items 15–18): files waiting for OneDrive apart
 * from damaged ones; Enter on a refused number said like leaving the field; a detached window with its own error boundary;
 * the „Układ” menu scrolling instead of running off the window.
 */
import * as React from 'react'
import { createElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand'
import type { ConflictEntry, ConflictSide, Problem, SameCopy } from '@shared/api'
import type { UpdateState } from '@shared/update'
import type { TrayView } from '../../src/renderer/store/tray'
import { createDefaultSettings } from '@shared/defaults'
import { COLLECTIONS } from '@shared/paths'

const api = { onDetachProps: vi.fn(), detachReady: vi.fn(async () => null), openLogs: vi.fn(async () => undefined), setTrayStatus: vi.fn(async () => undefined), dismissUpdateNotice: vi.fn(async () => updateState({ justUpdated: { version: '1.29.0', notes: '', said: true } })), resolveConflicts: vi.fn(async (items: Array<{ id: string }>): Promise<Array<{ id: string; error?: string }>> => items.map((i) => ({ id: i.id }))), putVersions: vi.fn(async (): Promise<{ fi: null; done: string[]; failed: Array<{ id: string; error: string }> }> => ({ fi: null, done: [], failed: [] })), discardSameCopies: vi.fn(async (): Promise<SameCopy[]> => []) }
const stored = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k, v), removeItem: (k: string) => stored.delete(k) })
const close = vi.fn()
vi.stubGlobal('window', Object.assign(new EventTarget(), { fi: api, close }))
;(globalThis as { React?: unknown }).React = React

// `renderToStaticMarkup` reads a zustand store through its server snapshot – here the state of now.
vi.mock('zustand', async (importOriginal) => {
  const z = await importOriginal<typeof import('zustand')>()
  const { useSyncExternalStore } = await import('react')
  const create = (init: StateCreator<unknown>) => {
    const store = z.createStore(init)
    const hook = (selector: (s: unknown) => unknown = (s) => s) => useSyncExternalStore(store.subscribe, () => selector(store.getState()), () => selector(store.getState()))
    return Object.assign(hook, store)
  }
  return { ...z, create }
})

const data = await import('../../src/renderer/store/data')
const ui = await import('../../src/renderer/store/ui')
const { Banners } = await import('../../src/renderer/app/Banners')
const { useUpdate } = await import('../../src/renderer/store/update')
const { useTray } = await import('../../src/renderer/store/tray')
const { UpdatesTab } = await import('../../src/renderer/features/settings/UpdatesTab')
const { useMatters } = await import('../../src/renderer/features/inbox/state')
const { NumberField } = await import('../../src/renderer/components/ui')
const { ErrorBoundary } = await import('../../src/renderer/app/ErrorBoundary')
const { DetachedApp } = await import('../../src/renderer/features/detach/DetachedApp')
const { Toasts } = await import('../../src/renderer/components/Toasts')
const { acceptNewer } = await import('../../src/renderer/features/sync/acceptNewer')
const { discardWaiting, sameCopyRows } = await import('../../src/renderer/features/sync/sameCopies')
const { usePresence } = await import('../../src/renderer/store/presence')
const { setAmountsHidden } = await import('../../src/renderer/components/fields')

const waiting = (name: string): Problem => ({ relPath: `transactions/${name}.json`, kind: 'corrupt', message: 'Nie można odczytać pliku', unreadable: true })
const damaged: Problem = { relPath: 'transactions/zly.json', kind: 'corrupt', message: 'Uszkodzony JSON' }
const unknown: Problem = { relPath: 'notatki.json', kind: 'unknown-file', message: 'Nieznany plik JSON' }

function open(problems: Problem[], over: { conflicts?: ConflictEntry[]; transactions?: object[]; readOnly?: boolean } = {}): void {
  const records = { ...Object.fromEntries(COLLECTIONS.map((c) => [c, []])), transactions: (over.transactions ?? []).map((record) => ({ record, relPath: 'transactions/a.json', readOnly: false })) } as never
  data.applySnapshot({
    fi: createDefaultSettings('2026-01-01T00:00:00.000Z'),
    records,
    problems,
    conflicts: over.conflicts ?? [],
    status: { dataDir: '/dane', available: true, readOnly: over.readOnly ?? true, readOnlyReason: null, folderSchemaVersion: 1, appSchemaVersion: 1, otherMachines: [], migratedFrom: null, backupPath: null },
    loadMs: 0
  })
}

function updateState(patch: Partial<UpdateState> = {}): UpdateState {
  return {
    phase: 'up-to-date',
    currentVersion: '1.28.1',
    mode: 'installer',
    modeNote: null,
    release: null,
    progress: null,
    error: null,
    lastCheckAt: null,
    justUpdated: null,
    prefs: { autoCheck: true, autoDownload: true },
    token: { present: false, hint: null, encrypted: false },
    ...patch
  }
}
const tray = (patch: Partial<TrayView> = {}): void =>
  useTray.setState({ prefs: { closeToTray: true, launchAtLogin: true, notified: true, autostartAsked: true, loginSupported: true, loginEntry: true, loginDisabled: false, ...patch } })

describe('aktualizacja: kiedy się zainstaluje – baner, stan i opis wersji mówią to samo (O1, N98)', () => {
  const ready = (patch: Partial<UpdateState> = {}) => updateState({ phase: 'ready', atStart: true, release: { version: '1.29.0', notes: '', publishedAt: null, htmlUrl: 'https://github.com' }, ...patch })
  const both = () => [Banners, UpdatesTab].map((c) => renderToStaticMarkup(createElement(c)))
  beforeEach(() => open([]))

  it('zamykanie do zasobnika i start z Windows: ten sam tekst w banerze, stanie i opisie; nigdzie „po zamknięciu aplikacji”', () => {
    tray()
    useUpdate.setState({ state: ready() })
    const when = 'przy najbliższym starcie Windows, po „Zakończ” w menu ikony przy zegarze albo po „Uruchom ponownie teraz”'
    const [banner, tab] = both() as [string, string]
    expect(banner).toContain(`Wersja 1.29.0 jest pobrana – zainstaluje się ${when}.`)
    expect(tab).toContain(`Zainstaluje się sama ${when}.`)
    for (const html of [banner, tab]) expect(html).not.toMatch(/(po|przy) zamknięciu aplikacji/)
    // The way out named there is the button of that name.
    expect(banner).toContain('Uruchom ponownie teraz</button>')
    expect(tab).toContain('Uruchom ponownie teraz</button>')
  })

  it('bez startu z Windows albo po nieudanej próbie: bez obietnicy instalacji przy starcie', () => {
    for (const [login, atStart] of [[false, true], [true, false]] as const) {
      tray({ launchAtLogin: login, loginEntry: login })
      useUpdate.setState({ state: ready({ atStart }) })
      const [banner, tab] = both() as [string, string]
      expect(banner).toContain('zainstaluje się po „Zakończ” w menu ikony przy zegarze albo po „Uruchom ponownie teraz”.')
      expect(tab).toContain('Zainstaluje się sama po „Zakończ” w menu ikony')
      expect(banner).not.toContain('starcie Windows')
    }
  })

  it('bez zasobnika: zamknięcie okna zamyka aplikację – wtedy, i tylko wtedy, mowa o zamknięciu', () => {
    tray({ closeToTray: false, launchAtLogin: false, loginEntry: false })
    useUpdate.setState({ state: ready() })
    const [banner, tab] = both() as [string, string]
    expect(banner).toContain('zainstaluje się po zamknięciu aplikacji.')
    expect(tab).toContain('Zainstaluje się sama po zamknięciu aplikacji.')
  })

  it('przed pobraniem: opis wersji i przełącznik mówią, kiedy nowa wersja wejdzie sama; pobieranie wyłączone – że sama nie wejdzie', () => {
    tray()
    useUpdate.setState({ state: updateState({ atStart: true }) })
    const html = renderToStaticMarkup(createElement(UpdatesTab))
    expect(html).toContain('Pobieraj w tle i instaluj automatycznie')
    expect(html).toContain('Pobrana wersja instaluje się przy najbliższym starcie Windows, po „Zakończ”')
    expect(html).toContain('Zamknięcie okna krzyżykiem tylko je chowa i niczego nie instaluje.')
    expect(html).not.toMatch(/(po|przy) zamknięciu aplikacji/)
    useUpdate.setState({ state: updateState({ prefs: { autoCheck: true, autoDownload: false } }) })
    expect(renderToStaticMarkup(createElement(UpdatesTab))).not.toContain('starcie Windows')
    // Installed for all users: Windows would ask for the administrator's consent, so nothing at its start.
    useUpdate.setState({ state: updateState({ atStart: false }) })
    expect(renderToStaticMarkup(createElement(UpdatesTab))).toContain('Pobrana wersja instaluje się po „Zakończ”')
  })

  it('„Zaktualizowano do wersji…” to krótki komunikat, który sam znika – bez paska z „×”; mówiony raz', async () => {
    const { sayUpdated } = await import('../../src/renderer/store/update')
    ui.useUi.setState({ toasts: [] })
    const state = updateState({ currentVersion: '1.29.0', justUpdated: { version: '1.29.0', notes: '' } })
    useUpdate.setState({ state })
    expect(renderToStaticMarkup(createElement(Banners))).not.toContain('Zaktualizowano')
    vi.useFakeTimers()
    try {
      sayUpdated(state)
      expect(ui.useUi.getState().toasts).toMatchObject([{ text: 'Zaktualizowano do wersji 1.29.0.', action: { label: 'Co nowego' } }])
      vi.advanceTimersByTime(15_000)
      expect(ui.useUi.getState().toasts).toEqual([])
    } finally {
      vi.useRealTimers()
    }
    // The window loaded anew gets the state with „said”: nothing again.
    await vi.waitFor(() => expect(useUpdate.getState().state?.justUpdated?.said).toBe(true))
    sayUpdated(useUpdate.getState().state)
    expect(ui.useUi.getState().toasts).toEqual([])
    expect(api.dismissUpdateNotice).toHaveBeenCalledTimes(1)
  })
})

describe('pliki czekające na OneDrive osobno od uszkodzonych', () => {
  beforeEach(() => useUpdate.setState({ state: null }))

  it('same nieczytelne: łagodny baner, bez „Pliki z błędami” i „Rozstrzygnij”', () => {
    open([waiting('a'), waiting('b')])
    const html = renderToStaticMarkup(createElement(Banners))
    expect(html).toContain('data-testid="banner-pending"')
    expect(html).toContain('Pliki czekają na pobranie z OneDrive: 2.')
    expect(html).not.toContain('banner-sync')
    expect(html).not.toContain('Pliki z błędami')
    expect(html).not.toContain('Rozstrzygnij')
    expect(html).not.toContain('btn-accent')
    expect(html).not.toContain('text-down')
    expect(html).not.toContain('text-accent')
  })

  it('razem: błędy liczone bez czekających i bez nieznanych plików', () => {
    open([waiting('a'), waiting('b'), damaged, unknown])
    const html = renderToStaticMarkup(createElement(Banners))
    expect(html).toContain('Pliki z błędami: 1.')
    expect(html).toContain('Rozstrzygnij')
    expect(html).toContain('Pliki czekają na pobranie z OneDrive: 2.')
  })

  it('„Do zrobienia” (komputer i telefon): czekający plik nie jest sprawą o błędzie', () => {
    const Probe = () => createElement('i', null, useMatters().rows.map((m) => m.said).join('|'))
    open([waiting('a')])
    expect(renderToStaticMarkup(createElement(Probe))).not.toContain('z błędem')
    open([waiting('a'), damaged])
    expect(renderToStaticMarkup(createElement(Probe))).toContain('1 plik z błędem')
  })
})

describe('pasek konfliktu i „Zaakceptuj nowszą” (O2)', () => {
  const op = { id: '01K6H3Z0W8Q4M2N5P7R9S1T3VC', date: '2026-12-20', counterparty: 'Biedronka', amount: -14830, note: '', updatedAt: '2026-12-20T10:00:00.000Z', updatedBy: 'PC' }
  const side = (record: object, minute: number, file: string): ConflictSide => {
    const updatedAt = `2026-12-20T10:0${minute}:00.000Z`
    return { relPath: `transactions/${file}.json`, record: { ...record, updatedAt }, error: null, updatedAt, mtimeMs: minute }
  }
  const conflict = (older: object, newer: object, n = 'a'): ConflictEntry => ({ id: `transactions/${n}-LAPTOP.json`, kind: 'transactions', type: 'copy', source: 'OneDrive', canonical: side(older, 0, n), copy: side(newer, 5, `${n}-LAPTOP`) })
  const real = conflict(op, { ...op, note: 'zakupy na święta' })
  const banners = () => renderToStaticMarkup(createElement(Banners))
  const toasts = () => ui.useUi.getState().toasts
  const undo = () => toasts().find((t) => t.action?.label === 'Cofnij')!.action!.run()
  beforeEach(() => {
    useUpdate.setState({ state: null })
    setAmountsHidden(false)
    ui.useUi.setState({ toasts: [] })
    stored.clear()
    for (const f of [api.resolveConflicts, api.putVersions, api.discardSameCopies]) f.mockClear()
  })

  it('pasek nazywa wpis i różnicę, z treścią nowszej wersji; dwa przyciski, bez „Rozstrzygnij”; uszkodzone pliki osobno', () => {
    open([damaged], { conflicts: [real], transactions: [op], readOnly: false })
    const html = banners()
    expect(html.replace(/<[^>]+>/g, '')).toContain('Biedronka 148,30 zł: dwie wersje, inna notatka: „zakupy na święta”Zaakceptuj nowsząPorównaj')
    expect(html).not.toContain('Konflikty synchronizacji')
    expect(html).toContain('data-testid="banner-sync-errors"')
    expect(html).toContain('Pliki z błędami: 1.')
    expect(html).not.toMatch(/disabled=""[^>]*data-testid="banner-sync-accept-newer"/)
  })

  it('ukryte kwoty: na pasku kropki zamiast liczb – także w podpowiedzi', () => {
    setAmountsHidden(true)
    open([], { conflicts: [conflict(op, { ...op, amount: -15230 })], transactions: [op], readOnly: false })
    const html = banners()
    expect(html).toContain('Biedronka ••• zł')
    expect(html).not.toMatch(/148|152/)
  })

  it('folder tylko do odczytu: „Zaakceptuj nowszą” nieaktywne i nic nie pisze; „Porównaj” działa', async () => {
    open([], { conflicts: [real], transactions: [op] })
    expect(banners()).toMatch(/disabled=""[^>]*data-testid="banner-sync-accept-newer"/)
    expect(banners()).not.toMatch(/disabled=""[^>]*data-testid="banner-sync-compare"/)
    expect(await acceptNewer([real.id])).toBe(false)
    expect(api.resolveConflicts).not.toHaveBeenCalled()
  })

  it('jedno kliknięcie zostawia nowszą wersję; „Cofnij” przywraca starszą', async () => {
    open([], { conflicts: [real], transactions: [op], readOnly: false })
    expect(await acceptNewer([real.id])).toBe(true)
    expect(api.resolveConflicts).toHaveBeenCalledWith([expect.objectContaining({ id: real.id, keep: 'copy' })])
    expect(toasts()).toMatchObject([{ text: 'Zaakceptowano nowszą wersję, starsza jest w historii.', action: { label: 'Cofnij' } }])
    open([], { transactions: [real.copy.record as object], readOnly: false })
    undo()
    await vi.waitFor(() => expect(api.putVersions).toHaveBeenCalledWith([{ collection: 'transactions', record: expect.objectContaining({ id: op.id, note: '' }) }], null))
    await vi.waitFor(() => expect(toasts().at(-1)!.text).toBe('Przywrócono starszą wersję, nowsza jest w historii.'))
  })

  it('„Cofnij” nie nadpisuje zmiany zrobionej po zaakceptowaniu', async () => {
    open([], { conflicts: [real], transactions: [op], readOnly: false })
    await acceptNewer([real.id])
    open([], { transactions: [{ ...op, note: 'poprawione później' }], readOnly: false })
    const n = toasts().length
    undo()
    await vi.waitFor(() => expect(toasts().length).toBeGreaterThan(n))
    expect(api.putVersions).not.toHaveBeenCalled()
  })

  it('odmowa zapisu (Kosz, plik zmieniony): powód w komunikacie, bez „Zaakceptowano”', async () => {
    open([], { conflicts: [real], transactions: [op], readOnly: false })
    api.resolveConflicts.mockResolvedValueOnce([{ id: real.id, error: 'Kosz odmówił' }])
    expect(await acceptNewer([real.id])).toBe(false)
    expect(toasts().map((t) => t.text)).toEqual(['Kosz odmówił'])
  })

  it('identyczna kopia: bez paska, proszona raz i tylko na komputerze w użyciu; zostaje wiersz do „Dziennika zmian”', async () => {
    const same = conflict(op, op)
    open([], { conflicts: [same], transactions: [op], readOnly: false })
    expect(banners()).not.toContain('banner-sync')
    usePresence.setState({ inUse: false })
    await discardWaiting()
    expect(api.discardSameCopies).not.toHaveBeenCalled()
    usePresence.setState({ inUse: true })
    const row: SameCopy = { kind: 'transactions', id: op.id, at: new Date().toISOString(), by: 'PC' }
    api.discardSameCopies.mockResolvedValueOnce([row])
    await discardWaiting()
    expect(sameCopyRows('/dane')).toEqual([row])
    // It stayed after all (the bin refused): not asked again and again – an ordinary conflict on the banner.
    await discardWaiting()
    expect(api.discardSameCopies).toHaveBeenCalledTimes(1)
    expect(banners()).toContain('dwie kopie o tej samej treści')
  })

  it('identyczna kopia w folderze tylko do odczytu: nic nie pisze, konflikt widać', async () => {
    const same = conflict(op, op, 'b')
    open([], { conflicts: [same], transactions: [op] })
    usePresence.setState({ inUse: true })
    await discardWaiting()
    expect(api.discardSameCopies).not.toHaveBeenCalled()
    expect(banners()).toContain('dwie kopie o tej samej treści')
  })
})

type Input = ReactElement<{ onChange: (e: unknown) => void; onKeyDown: (e: unknown) => void; onBlur: () => void }>

/** The field with `typed` in it, not yet left: its input's handlers as the next key would find them. */
function typedField(props: Record<string, unknown>, typed: string): Input['props'] {
  const render = (NumberField as unknown as { render: (p: unknown, ref: null) => Input }).render
  let input: Input | null = null
  const Probe = () => {
    input = render(props, null)
    const done = React.useRef(false)
    if (!done.current) {
      done.current = true
      input.props.onChange({ currentTarget: { value: typed } })
    }
    return null
  }
  renderToStaticMarkup(createElement(Probe))
  return input!.props
}

const enter = { key: 'Enter', shiftKey: false, preventDefault: () => undefined, currentTarget: { blur: () => undefined } }

describe('Enter w polu liczbowym z odrzuconym tekstem', () => {
  beforeEach(() => ui.useUi.setState({ toasts: [] }))

  it('pole „na żywo” mówi to samo co przy wyjściu z pola', () => {
    const onChange = vi.fn()
    typedField({ value: 7, onChange }, '12,,5').onKeyDown(enter)
    expect(ui.useUi.getState().toasts.map((t) => t.text)).toEqual(['To nie jest liczba – zostaje poprzednia.'])
    expect(onChange).not.toHaveBeenCalled()
  })

  it('z onReject – woła je zamiast toastu', () => {
    const onReject = vi.fn()
    typedField({ value: 7, onChange: vi.fn(), onReject, isValid: (v: number | null) => v != null && v <= 24 }, '30').onKeyDown(enter)
    expect(onReject).toHaveBeenCalledWith(30)
    expect(ui.useUi.getState().toasts).toEqual([])
  })

  it('wyjście z pola przed przerysowaniem (Ctrl+Enter, szybki wpis) nie mówi drugi raz', () => {
    const onReject = vi.fn()
    const field = typedField({ value: 7, onChange: vi.fn(), onReject }, 'abc')
    field.onKeyDown(enter)
    field.onBlur()
    expect(onReject).toHaveBeenCalledTimes(1)
  })

  it('przyjęty tekst: Enter milczy', () => {
    const onReject = vi.fn()
    typedField({ value: 7, onChange: vi.fn(), onReject }, '8').onKeyDown(enter)
    expect(onReject).not.toHaveBeenCalled()
    expect(ui.useUi.getState().toasts).toEqual([])
  })
})

/** Every element of a tree, the props' children walked (nothing rendered). */
function elements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(elements)
  if (!React.isValidElement<Record<string, unknown>>(node)) return []
  return [node, ...elements(node.props.children as ReactNode)]
}

describe('okno odłączonego panelu', () => {
  it('panel stoi w granicy błędów, z powrotem do okna głównego', () => {
    let tree: ReactNode = null
    const Probe = () => {
      tree = DetachedApp()
      return null
    }
    renderToStaticMarkup(createElement(Probe))
    const boundary = elements(tree).find((e) => e.type === ErrorBoundary)
    expect(boundary?.props.detached).toBe(true)
    // The boundary's „Folder logów” says its failure in a toast – this window draws them.
    expect(elements(tree).some((e) => e.type === Toasts)).toBe(true)
  })

  it('granica w tym oknie: „Wróć do okna głównego” zamyka okno', () => {
    const boundary = new ErrorBoundary({ detached: true, children: null })
    boundary.state = { error: new Error('x') }
    boundary.setState = () => undefined
    const view = boundary.render() as ReactElement
    const html = renderToStaticMarkup(view)
    expect(html).toContain('Wróć do okna głównego')
    expect(html).toContain('albo wrócić do okna głównego.')
    expect(html).not.toContain('Pulpit')
    const back = elements(view).find((e) => e.props['data-testid'] === 'error-boundary-close')
    ;(back!.props.onClick as () => void)()
    expect(close).toHaveBeenCalledTimes(1)
  })
})
