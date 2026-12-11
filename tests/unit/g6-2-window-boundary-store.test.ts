// G6-2 (review 1.24.0, R2-4 – T707): a rendering error in one of the window's global windows (the docking of an ICTTJ payout
// with a note longer than 5000 characters) never blanks the whole window – the window is closed in its store, a toast says
// so, the rest goes on. React does not render in this project's node tests: the boundary's steps are called as React calls
// them (the error's state, the commit, the catch), the stores are the real ones. The shells' wiring: `g6-2-window-wiring.test.ts`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactElement, ReactNode } from 'react'
import type { Delivery } from '@shared/calc/dock'

const api = { historyKeep: vi.fn(), historyList: vi.fn(async () => []), saveRecords: vi.fn(), deleteRecords: vi.fn(), setTrayStatus: vi.fn(async (_text: string | null) => undefined) }
const storage = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
vi.stubGlobal('window', { fi: api })
const { WindowBoundary, windowErrorText } = await import('../../src/renderer/app/WindowBoundary')
const { WINDOW_GUARDS } = await import('../../src/renderer/app/windowGuards')
const ui = await import('../../src/renderer/store/ui')
const dock = await import('../../src/renderer/features/dock/state')
const { walletOperation } = await import('../../src/renderer/features/dock/actions')
const game = await import('../../src/renderer/store/game')
const remote = await import('../../src/renderer/store/remote')
const guard = await import('../../src/renderer/store/guard')
const { isConflictBinError, errorMessage } = await import('../../src/renderer/lib/api')

type Boundary = InstanceType<typeof WindowBoundary>
const SAFE = 'Dane na dysku nie zostały naruszone.'

/** The marker's cleanups of the boundaries drawn (its effect's return – React calls it when the marker unmounts). */
const undraw = new Map<Boundary, () => void>()

/**
 * The marker the boundary draws after its part (R2 of G6): its effect, as React runs it – after the part's own effects
 * of the drawing. None drawn (a hidden part, or a boundary without a marker) – nothing.
 */
function markerEffect(b: Boundary): void {
  const out = b.render() as ReactElement<{ children?: ReactNode }> | string | null
  const parts = out && typeof out === 'object' && Array.isArray(out.props.children) ? (out.props.children as unknown[]) : []
  const drawn = (parts.at(-1) as ReactElement<{ drawn?: () => () => void }> | undefined)?.props?.drawn
  if (drawn) undraw.set(b, drawn())
}

/** The part not drawn any more (the boundary renders null): the marker unmounted with it. */
function unmountMarker(b: Boundary): void {
  undraw.get(b)?.()
  undraw.delete(b)
}

/** What a marker's effect leaves for later has run (its timer). */
const settle = () => vi.advanceTimersByTime(1)

/** A boundary drawn once with its window shown (React: the constructor, the render, `componentDidMount`, the effects). */
function mounted(props: ConstructorParameters<typeof WindowBoundary>[0]): Boundary & { setState: ReturnType<typeof vi.fn> } {
  const b = new WindowBoundary(props)
  const setState = vi.fn((s: Partial<Boundary['state']>) => {
    b.state = { ...b.state, ...s }
  })
  Object.assign(b, { setState })
  b.componentDidMount?.()
  markerEffect(b)
  settle()
  return b as Boundary & { setState: typeof setState }
}

/** A boundary whose first drawing fails (React: the constructor, the error's state, `componentDidMount`, the catch). */
function failsAtMount(props: ConstructorParameters<typeof WindowBoundary>[0], error: Error): Boundary & { setState: ReturnType<typeof vi.fn> } {
  const b = new WindowBoundary(props)
  const setState = vi.fn((s: Partial<Boundary['state']>) => {
    b.state = { ...b.state, ...s }
  })
  Object.assign(b, { setState })
  b.state = { ...b.state, ...WindowBoundary.getDerivedStateFromError(error) }
  b.componentDidMount?.()
  b.componentDidCatch(error)
  return b as Boundary & { setState: typeof setState }
}

/** React's steps when a child throws in render: the error's state, the commit (marker gone, `componentDidUpdate`), the catch. */
function fails(b: Boundary, error: Error): void {
  b.state = { ...b.state, ...WindowBoundary.getDerivedStateFromError(error) }
  unmountMarker(b)
  b.componentDidUpdate?.({} as never, {} as never)
  b.componentDidCatch(error)
  settle()
}

/**
 * React's steps when a child throws in its effect (`useEffect`): the drawing's commit (`componentDidUpdate`), the effects –
 * the child's throws, the marker's after it still runs –, then the error's state, its commit and the catch.
 */
function failsInEffect(b: Boundary, error: Error): void {
  b.componentDidUpdate?.({} as never, {} as never)
  markerEffect(b)
  b.state = { ...b.state, ...WindowBoundary.getDerivedStateFromError(error) }
  unmountMarker(b)
  b.componentDidUpdate?.({} as never, {} as never)
  b.componentDidCatch(error)
  settle()
}

/** A drawing without an error: its commit and its effects, the marker's last. */
function drawn(b: Boundary): void {
  b.componentDidUpdate?.({} as never, {} as never)
  markerEffect(b)
  settle()
}

/** The ICTTJ payout of the review: no pair in the bank, its note longer than an operation's (5000 characters). */
const payout = (): Delivery =>
  ({
    key: 'ictj:01KPAYG6200000000000000001',
    direction: 'in',
    state: 'waiting',
    date: '2026-12-01',
    amount: 150_000,
    entry: { id: '01KPAYG6200000000000000001', kind: 'withdrawal', date: '2026-12-01', amount: 150_000, pool: 'current', note: 'x'.repeat(5001), updatedAt: null }
  }) as unknown as Delivery

const toasts = () => ui.useUi.getState().toasts.map((t) => [t.kind, t.text])
const closedText = (closed: string, reason: string, after = '') => `${closed} po błędzie widoku (${reason}).${after ? ` ${after}` : ''} ${SAFE}`
const gaveUpText = (hidden: string, reason: string, after = '') => `${hidden} do ponownego uruchomienia aplikacji – widok pada znowu (${reason}).${after ? ` ${after}` : ''} ${SAFE}`

describe('R2-4: błąd widoku w globalnym oknie zamyka to okno, reszta aplikacji działa (T707)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    ui.useUi.setState({ toasts: [], paletteOpen: false })
    dock.closeDocking()
  })
  afterEach(() => {
    for (const a of guard.useGuard.getState().asks) guard.answerGuard(a.seq, false)
    vi.useRealTimers()
  })

  it('wypłata ICTTJ z notatką ponad 5000 znaków: okno dokowania zamknięte w sklepie, toast mówi to i przyczynę, rysowane od nowa', () => {
    // The trigger of the review is real: the operation of Portfel XTB does not pass the schema.
    const error = (() => {
      try {
        walletOperation(payout(), '2026-12-06T10:00:00.000Z')
      } catch (e) {
        return e as Error
      }
      throw new Error('walletOperation przyjęło notatkę ponad 5000 znaków')
    })()
    dock.openDocking('ictj:01KPAYG6200000000000000001')
    const b = mounted({ ...WINDOW_GUARDS.docking, children: null })
    fails(b, error)
    expect(dock.useDocking.getState().key).toBeNull()
    expect(toasts()).toEqual([['error', `Okno podziału wpływu zamknięte po błędzie widoku (note: wartość za duża). ${SAFE}`]])
    // Drawn again – closed, it draws nothing; the next docking opens as before.
    expect(b.setState).toHaveBeenCalledWith({ error: null })
    expect(b.state.error).toBeNull()
  })

  it('okno, które pada od razu znowu (zamknięcie nie pomogło): porzucone i schowane, mówi to jeden toast – bez pętli', () => {
    const b = mounted({ ...WINDOW_GUARDS.palette, children: 'paleta' })
    ui.setPalette(true)
    fails(b, new Error('boom'))
    expect(ui.useUi.getState().paletteOpen).toBe(false)
    expect(b.setState).toHaveBeenCalledTimes(1)
    // Drawn again and failing before any good drawing: given up and hidden until the app starts again – said once.
    ui.setPalette(true)
    fails(b, new Error('boom'))
    expect(ui.useUi.getState().paletteOpen).toBe(false)
    expect(b.setState).toHaveBeenCalledTimes(1)
    expect(b.render()).toBeNull()
    expect(toasts()).toEqual([
      ['error', closedText('Paleta poleceń zamknięta', 'boom')],
      ['error', gaveUpText('Paleta poleceń zamknięta', 'boom')]
    ])
  })

  it('po dobrym narysowaniu kolejny błąd znowu zamyka okno i znowu to mówi', () => {
    const b = mounted({ ...WINDOW_GUARDS.palette, children: 'paleta' })
    ui.setPalette(true)
    fails(b, new Error('pierwszy'))
    drawn(b) // drawn again without an error
    ui.setPalette(true)
    fails(b, new Error('drugi'))
    expect(ui.useUi.getState().paletteOpen).toBe(false)
    expect(b.setState).toHaveBeenCalledTimes(2)
    expect(toasts().map(([, t]) => t)).toEqual([`Paleta poleceń zamknięta po błędzie widoku (pierwszy). ${SAFE}`, `Paleta poleceń zamknięta po błędzie widoku (drugi). ${SAFE}`])
  })

  it('część bez zamknięcia (pasek nad ekranem): schowana do zmiany ekranu, toast mówi „ukryty”', () => {
    const b = mounted({ ...WINDOW_GUARDS.pageBar, resetKey: 'bridge', children: 'pasek' })
    fails(b, Object.assign(new Error("ENOENT: no such file or directory, open 'C:\\x.json'")))
    expect(b.setState).not.toHaveBeenCalled()
    expect(b.render()).toBeNull()
    expect(toasts()).toEqual([['error', `Pasek nad ekranem ukryty po błędzie widoku (nie ma takiego pliku ani folderu (może dysk jest odłączony)). ${SAFE}`]])
    // Another screen: drawn again.
    expect(WindowBoundary.getDerivedStateFromProps({ ...WINDOW_GUARDS.pageBar, resetKey: 'operations', children: 'pasek' }, b.state)).toEqual({ error: null, resetKey: 'operations' })
    expect(WindowBoundary.getDerivedStateFromProps({ ...WINDOW_GUARDS.pageBar, resetKey: 'bridge', children: 'pasek' }, b.state)).toBeNull()
  })

  it('pytanie „Zmienić operację?”: zamknięte jak „Anuluj” – zmiana nie wprowadzona, i to mówi toast', () => {
    const run = vi.fn()
    guard.askGuard({ id: '01KG62000000000000000000AA', changes: [], bankAmount: -1000, run })
    const b = mounted({ ...WINDOW_GUARDS.guard, children: null })
    fails(b, new Error('boom'))
    expect(guard.useGuard.getState().asks).toEqual([])
    expect(run).not.toHaveBeenCalled()
    expect(toasts()).toEqual([['error', `Pytanie „Zmienić operację?” zamknięte po błędzie widoku (boom). Zmiana operacji nie została wprowadzona. ${SAFE}`]])
  })

  it('każde globalne okno z zamknięciem zamyka się w swoim sklepie', () => {
    ui.setPalette(true)
    WINDOW_GUARDS.palette.onClose()
    expect(ui.useUi.getState().paletteOpen).toBe(false)
    dock.openDocking('k')
    WINDOW_GUARDS.docking.onClose()
    expect(dock.useDocking.getState().key).toBeNull()
    const big = { key: 'a', kind: 'rank', change: 'up' } as never
    const next = { key: 'b', kind: 'rank', change: 'up' } as never
    game.useCelebrations.setState({ queue: [big, next] })
    WINDOW_GUARDS.celebration.onClose()
    expect(game.useCelebrations.getState().queue).toEqual([next])
    game.useFreezeAsk.setState({ ask: { key: 'k1', late: [] } as never, dismissed: null })
    WINDOW_GUARDS.freeze.onClose()
    expect(game.useFreezeAsk.getState().dismissed).toBe('k1')
    remote.setRemoteDialog(true)
    WINDOW_GUARDS.remote.onClose()
    expect(remote.useRemote.getState().open).toBe(false)
    ui.toast('jeden')
    ui.toast('dwa', 'success')
    WINDOW_GUARDS.toasts.onClose()
    expect(ui.useUi.getState().toasts).toEqual([])
  })

  it('R1 G6: błąd już przy pierwszym rysowaniu – zamknięte, narysowane raz od nowa; „znowu” dopiero po tej próbie', () => {
    ui.setPalette(true)
    const b = failsAtMount({ ...WINDOW_GUARDS.palette, children: 'paleta' }, new Error('od razu'))
    expect(ui.useUi.getState().paletteOpen).toBe(false)
    expect(b.setState).toHaveBeenCalledWith({ error: null })
    expect(toasts()).toEqual([['error', `Paleta poleceń zamknięta po błędzie widoku (od razu). ${SAFE}`]])
    // The drawing again fails too: given up and hidden now, said once more.
    fails(b, new Error('od razu'))
    expect(b.setState).toHaveBeenCalledTimes(1)
    expect(b.render()).toBeNull()
    expect(toasts().map(([, t]) => t)).toEqual([closedText('Paleta poleceń zamknięta', 'od razu'), gaveUpText('Paleta poleceń zamknięta', 'od razu')])
  })

  it('R2 G6: „Zmienić operację?” pada znowu po ponownym rysowaniu – wszystkie czekające pytania odrzucone jak „Anuluj”, jeden toast; nic nie czeka bez odpowiedzi', () => {
    const runs = [vi.fn(), vi.fn(), vi.fn()]
    runs.forEach((run, i) => guard.askGuard({ id: `01KG62000000000000000000B${i}`, changes: [], bankAmount: -1000 * (i + 1), run }))
    const b = mounted({ ...WINDOW_GUARDS.guard, children: null })
    fails(b, new Error('boom'))
    expect(guard.useGuard.getState().asks.map((a) => a.id)).toEqual(['01KG62000000000000000000B1', '01KG62000000000000000000B2'])
    // Drawn again with the next question and failing before any good drawing: the part's queue given up, the part hidden.
    fails(b, new Error('boom'))
    expect(guard.guardsWaiting()).toBe(0)
    for (const run of runs) expect(run).not.toHaveBeenCalled()
    expect(b.setState).toHaveBeenCalledTimes(1)
    expect(b.render()).toBeNull()
    expect(toasts()).toEqual([
      ['error', closedText('Pytanie „Zmienić operację?” zamknięte', 'boom', 'Zmiana operacji nie została wprowadzona.')],
      ['error', gaveUpText('Pytania „Zmienić operację?” wyłączone', 'boom', 'Czekające zmiany operacji nie zostały wprowadzone (jak po „Anuluj”).')]
    ])
  })

  it('R2 G6: część bez własnego porzucenia porzuca jak zamknięcie (awans: następny z kolejki zdjęty, i to mówi toast)', () => {
    const big = { key: 'a', kind: 'rank', change: 'up' } as never
    const next = { key: 'b', kind: 'rank', change: 'up' } as never
    game.useCelebrations.setState({ queue: [big, next] })
    const c = mounted({ ...WINDOW_GUARDS.celebration, children: null })
    fails(c, new Error('boom'))
    expect(game.useCelebrations.getState().queue).toEqual([next])
    fails(c, new Error('boom'))
    expect(game.useCelebrations.getState().queue).toEqual([])
    expect(toasts().map(([, t]) => t)).toEqual([closedText('Okno awansu zamknięte', 'boom'), gaveUpText('Okno awansu zamknięte', 'boom')])
  })

  it('R2 G6: część pada w efekcie przy każdym rysowaniu (zasobnik) – drugi raz porzucona i schowana, bez pętli zamknięć i toastów', () => {
    const real = api.setTrayStatus
    const sent: Array<string | null> = []
    api.setTrayStatus = (async (text: string | null) => void sent.push(text)) as never
    try {
      const b = mounted({ ...WINDOW_GUARDS.tray, children: null })
      failsInEffect(b, new Error('boom'))
      expect(b.setState).toHaveBeenCalledTimes(1)
      // Drawn again, its effect fails again: the marker's effect after it is no good drawing.
      failsInEffect(b, new Error('boom'))
      expect(b.setState).toHaveBeenCalledTimes(1)
      expect(b.render()).toBeNull()
      expect(sent).toEqual([null, null])
      expect(toasts().map(([, t]) => t)).toEqual([
        closedText('Kwota „Na dziś” przy ikonie w zasobniku odświeżona', 'boom'),
        gaveUpText('Kwota „Na dziś” przy ikonie w zasobniku wyłączona', 'boom')
      ])
    } finally {
      api.setTrayStatus = real
    }
  })

  it('R2 G6: dobre rysowanie liczy się dopiero po efektach części – późniejszy błąd w efekcie znowu zamyka i to mówi', () => {
    const b = mounted({ ...WINDOW_GUARDS.palette, children: 'paleta' })
    ui.setPalette(true)
    failsInEffect(b, new Error('pierwszy'))
    drawn(b)
    ui.setPalette(true)
    failsInEffect(b, new Error('drugi'))
    expect(ui.useUi.getState().paletteOpen).toBe(false)
    expect(b.setState).toHaveBeenCalledTimes(2)
    expect(toasts().map(([, t]) => t)).toEqual([closedText('Paleta poleceń zamknięta', 'pierwszy'), closedText('Paleta poleceń zamknięta', 'drugi')])
  })

  it('R1 G6: stan energii w zasobniku po błędzie – podpis ikony wyczyszczony i narysowany od nowa, błąd wywołania połknięty', async () => {
    vi.useRealTimers()
    // A plain function, not `vi.fn` – a mock's own record of the result would handle the rejection itself.
    const real = api.setTrayStatus
    const sent: Array<string | null> = []
    const unhandled = vi.fn()
    // Node's own (this file is typed as the window's – no node types).
    type Listener = (reason: unknown) => void
    const proc = (globalThis as unknown as { process: { on(event: string, f: Listener): void; off(event: string, f: Listener): void } }).process
    proc.on('unhandledRejection', unhandled)
    try {
      api.setTrayStatus = ((text: string | null) => {
        sent.push(text)
        return Promise.reject(new Error('IPC zamknięte'))
      }) as never
      const b = new WindowBoundary({ ...WINDOW_GUARDS.tray, children: null })
      const setState = vi.fn((st: Partial<Boundary['state']>) => void (b.state = { ...b.state, ...st }))
      Object.assign(b, { setState })
      b.componentDidMount?.()
      b.state = { ...b.state, ...WindowBoundary.getDerivedStateFromError(new Error('boom')) }
      b.componentDidUpdate?.({} as never, {} as never)
      b.componentDidCatch(new Error('boom'))
      expect(sent).toEqual([null])
      expect(setState).toHaveBeenCalledWith({ error: null })
      await new Promise((resolve) => setTimeout(resolve, 10))
      expect(unhandled).not.toHaveBeenCalled()
      expect(toasts()).toEqual([['error', closedText('Kwota „Na dziś” przy ikonie w zasobniku odświeżona', 'boom')]])
    } finally {
      proc.off('unhandledRejection', unhandled)
      api.setTrayStatus = real
    }
  })

  it('toast okna komunikatów przeżywa ich zamknięcie (najpierw zamknięcie, potem słowo)', () => {
    ui.toast('zepsuty')
    const b = mounted({ ...WINDOW_GUARDS.toasts, children: null })
    fails(b, new Error('boom'))
    expect(toasts()).toEqual([['error', windowErrorText(WINDOW_GUARDS.toasts, new Error('boom'))]])
  })
})

describe('R2 G6: odmowa Kosza po zapisie rozpoznana w oknie (T706)', () => {
  it('`isConflictBinError` – błąd z IPC z nazwą `ConflictBinError`; jego tekst bez przedrostków', () => {
    const ipc = new Error("Error invoking remote method 'fi:mergeConflict': ConflictBinError: Wybrana wersja została zapisana. Nie udało się przenieść pliku a.json do Kosza.")
    expect(isConflictBinError(ipc)).toBe(true)
    expect(errorMessage(ipc)).toBe('Wybrana wersja została zapisana. Nie udało się przenieść pliku a.json do Kosza.')
    expect(isConflictBinError(new Error("Error invoking remote method 'fi:mergeConflict': Error: Konflikt już nie istnieje."))).toBe(false)
    expect(isConflictBinError(undefined)).toBe(false)
    // Without IPC (the same process): by its name.
    expect(isConflictBinError(Object.assign(new Error('Wybrana wersja została zapisana.'), { name: 'ConflictBinError' }))).toBe(true)
  })
})
