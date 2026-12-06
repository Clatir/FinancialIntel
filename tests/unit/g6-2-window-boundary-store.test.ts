// G6-2 (review 1.24.0, R2-4 – T707): a rendering error in one of the window's global windows (the docking of an ICTTJ payout
// with a note longer than 5000 characters) never blanks the whole window – the window is closed in its store, a toast says
// so, the rest goes on. React does not render in this project's node tests: the boundary's steps are called as React calls
// them (the error's state, the commit, the catch), the stores are the real ones. The shells' wiring: `g6-2-window-wiring.test.ts`.
import { beforeEach, describe, expect, it, vi } from 'vitest'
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

type Boundary = InstanceType<typeof WindowBoundary>
const SAFE = 'Dane na dysku nie zostały naruszone.'

/** A boundary drawn once with its window shown (React: the constructor, the render, `componentDidMount`). */
function mounted(props: ConstructorParameters<typeof WindowBoundary>[0]): Boundary & { setState: ReturnType<typeof vi.fn> } {
  const b = new WindowBoundary(props)
  const setState = vi.fn((s: Partial<Boundary['state']>) => {
    b.state = { ...b.state, ...s }
  })
  Object.assign(b, { setState })
  b.componentDidMount()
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
  b.componentDidMount()
  b.componentDidCatch(error)
  return b as Boundary & { setState: typeof setState }
}

/** React's steps when a child throws in render: the error's state, the commit (`componentDidUpdate`), the catch. */
function fails(b: Boundary, error: Error): void {
  b.state = { ...b.state, ...WindowBoundary.getDerivedStateFromError(error) }
  b.componentDidUpdate()
  b.componentDidCatch(error)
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

describe('R2-4: błąd widoku w globalnym oknie zamyka to okno, reszta aplikacji działa (T707)', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    ui.useUi.setState({ toasts: [], paletteOpen: false })
    dock.closeDocking()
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
    expect(toasts()).toEqual([['error', `Okno dokowania zamknięte po błędzie widoku (note: wartość za duża). ${SAFE}`]])
    // Drawn again – closed, it draws nothing; the next docking opens as before.
    expect(b.setState).toHaveBeenCalledWith({ error: null })
    expect(b.render()).toBeNull()
  })

  it('okno, które pada od razu znowu (zamknięcie nie pomogło): zostaje schowane, drugi toast się nie powtarza', () => {
    const b = mounted({ ...WINDOW_GUARDS.palette, children: 'paleta' })
    ui.setPalette(true)
    fails(b, new Error('boom'))
    expect(ui.useUi.getState().paletteOpen).toBe(false)
    expect(b.setState).toHaveBeenCalledTimes(1)
    // Drawn again and failing before any good drawing: hidden for good, the same toast not twice.
    fails(b, new Error('boom'))
    expect(b.setState).toHaveBeenCalledTimes(1)
    expect(b.render()).toBeNull()
    expect(toasts()).toEqual([['error', `Paleta poleceń zamknięta po błędzie widoku (boom). ${SAFE}`]])
  })

  it('po dobrym narysowaniu kolejny błąd znowu zamyka okno i znowu to mówi', () => {
    const b = mounted({ ...WINDOW_GUARDS.palette, children: 'paleta' })
    ui.setPalette(true)
    fails(b, new Error('pierwszy'))
    b.componentDidUpdate() // drawn again without an error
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
    // The drawing again fails too: hidden now, said once.
    fails(b, new Error('od razu'))
    expect(b.setState).toHaveBeenCalledTimes(1)
    expect(b.render()).toBeNull()
    expect(toasts()).toHaveLength(1)
  })

  it('R1 G6: pada znowu po ponownym rysowaniu – bez drugiego zamknięcia: następne pytanie z kolejki nie znika po cichu', () => {
    const first = vi.fn()
    const second = vi.fn()
    guard.askGuard({ id: '01KG62000000000000000000AB', changes: [], bankAmount: -1000, run: first })
    guard.askGuard({ id: '01KG62000000000000000000AC', changes: [], bankAmount: -2000, run: second })
    const b = mounted({ ...WINDOW_GUARDS.guard, children: null })
    fails(b, new Error('boom'))
    expect(guard.useGuard.getState().asks.map((a) => a.id)).toEqual(['01KG62000000000000000000AC'])
    // Drawn again with the next question and failing before any good drawing: that question stays in the queue.
    fails(b, new Error('boom'))
    expect(guard.useGuard.getState().asks.map((a) => a.id)).toEqual(['01KG62000000000000000000AC'])
    expect(second).not.toHaveBeenCalled()
    expect(toasts()).toHaveLength(1)
    guard.answerGuard(guard.useGuard.getState().asks[0]!.seq, false)
    // The promotions' queue the same: the next one is not taken without being shown.
    const big = { key: 'a', kind: 'rank', change: 'up' } as never
    const next = { key: 'b', kind: 'rank', change: 'up' } as never
    game.useCelebrations.setState({ queue: [big, next] })
    const c = mounted({ ...WINDOW_GUARDS.celebration, children: null })
    fails(c, new Error('boom'))
    fails(c, new Error('boom'))
    expect(game.useCelebrations.getState().queue).toEqual([next])
  })

  it('R1 G6: stan energii w zasobniku po błędzie – podpis ikony wyczyszczony, błąd wywołania połknięty', async () => {
    // A plain function, not `vi.fn` – a mock's own record of the result would handle the rejection itself.
    const sent: Array<string | null> = []
    const unhandled = vi.fn()
    // Node's own (this file is typed as the window's – no node types).
    type Listener = (reason: unknown) => void
    const proc = (globalThis as unknown as { process: { on(event: string, f: Listener): void; off(event: string, f: Listener): void } }).process
    proc.on('unhandledRejection', unhandled)
    api.setTrayStatus = ((text: string | null) => {
      sent.push(text)
      return Promise.reject(new Error('IPC zamknięte'))
    }) as never
    const b = mounted({ ...WINDOW_GUARDS.tray, children: null })
    fails(b, new Error('boom'))
    expect(sent).toEqual([null])
    expect(b.setState).toHaveBeenCalledWith({ error: null })
    await new Promise((resolve) => setTimeout(resolve, 10))
    proc.off('unhandledRejection', unhandled)
    expect(unhandled).not.toHaveBeenCalled()
    expect(toasts()).toEqual([['error', `Stan energii przy ikonie w zasobniku wstrzymany po błędzie widoku (boom). ${SAFE}`]])
  })

  it('toast okna komunikatów przeżywa ich zamknięcie (najpierw zamknięcie, potem słowo)', () => {
    ui.toast('zepsuty')
    const b = mounted({ ...WINDOW_GUARDS.toasts, children: null })
    fails(b, new Error('boom'))
    expect(toasts()).toEqual([['error', windowErrorText(WINDOW_GUARDS.toasts, new Error('boom'))]])
  })
})
