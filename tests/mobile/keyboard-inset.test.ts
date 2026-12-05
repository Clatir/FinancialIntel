// 1.22.0 (T577): the phone's keyboard – its height in `--kb-inset` on <html> (and `data-kb` while it is up), from the native plugin
// `@capacitor/keyboard` (`resize: none` – iOS leaves the web view whole) when the app has it, else from the page's visual viewport (the
// browser of the tests, `dev:mobile`). The sheets and the screen resting on it are checked by `tests/e2e-mobile/phone-klawiatura.spec.ts`.
// Adapted from RegulatedDay tests/mobile/keyboard-inset.test.ts @ eb54cd3 – without jsdom: the effect's body (`watchKeyboard`) over stand-ins.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { applyInset, KB_ATTR, KB_INSET_VAR, KB_MIN_PX, pageScale, viewportInset, viewportSource, watchKeyboard, type InsetRoot, type KeyboardSource } from '../../src/mobile/keyboardInset'

/** `<html>`'s style and attributes. */
function fakeRoot(): InsetRoot & { props: Map<string, string>; attrs: Map<string, string> } {
  const props = new Map<string, string>()
  const attrs = new Map<string, string>()
  return {
    props,
    attrs,
    style: {
      getPropertyValue: (k: string) => props.get(k) ?? '',
      setProperty: (k: string, v: string | null) => void props.set(k, v ?? ''),
      removeProperty: (k: string) => {
        const v = props.get(k) ?? ''
        props.delete(k)
        return v
      }
    },
    setAttribute: (k, v) => void attrs.set(k, v),
    removeAttribute: (k) => void attrs.delete(k)
  }
}

type FakeViewport = EventTarget & { height: number; offsetTop: number; scale: number }

function fakeWindow(o: { innerHeight?: number; innerWidth?: number; screenWidth?: number; vv?: FakeViewport | null } = {}): Window {
  return { innerHeight: o.innerHeight ?? 844, innerWidth: o.innerWidth ?? 390, screen: { width: o.screenWidth ?? 390 }, visualViewport: o.vv === undefined ? null : o.vv } as unknown as Window
}

function fakeViewport(height: number, scale = 1): FakeViewport {
  return Object.assign(new EventTarget(), { height, offsetTop: 0, scale })
}

const noFocus = { activeElement: null } as Pick<Document, 'activeElement'>

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('viewportInset', () => {
  it('wysokość klawiatury = reszta układu pod widoczną częścią; mała zmiana albo powiększenie palcami – nic', () => {
    expect(viewportInset({ height: 508, offsetTop: 0, scale: 1 }, 844)).toBe(336)
    // The page scrolled by the system: the keyboard's top is where the visible part ends.
    expect(viewportInset({ height: 400, offsetTop: 108, scale: 1 }, 844)).toBe(336)
    expect(viewportInset({ height: 844 - (KB_MIN_PX - 1), offsetTop: 0, scale: 1 }, 844)).toBe(0)
    expect(viewportInset({ height: 508, offsetTop: 0, scale: 2 }, 844)).toBe(0)
  })
})

describe('skala strony (rozmiar tekstu 115 / 130 %)', () => {
  it('pageScale = szerokość ekranu ÷ szerokość układu; bez ekranu albo poza rozsądkiem – 1', () => {
    expect(pageScale(fakeWindow({ innerWidth: 300, screenWidth: 390 }))).toBeCloseTo(1.3, 5)
    expect(pageScale(fakeWindow({ innerWidth: 390, screenWidth: 390 }))).toBe(1)
    expect(pageScale(fakeWindow({ innerWidth: 390, screenWidth: 0 }))).toBe(1)
    expect(pageScale(fakeWindow({ innerWidth: 100, screenWidth: 390 }))).toBe(1)
  })

  it('zapas visualViewport: skala strony 1,3 to nie powiększenie palcami – klawiatura w px CSS; prawdziwe powiększenie nadal nic', () => {
    expect(viewportInset({ height: 510, offsetTop: 0, scale: 1.3 }, 768, 1.3)).toBe(258)
    // The page says its scale relative to the layout (1) – the same.
    expect(viewportInset({ height: 510, offsetTop: 0, scale: 1 }, 768, 1.3)).toBe(258)
    expect(viewportInset({ height: 510, offsetTop: 0, scale: 2.6 }, 768, 1.3)).toBe(0)
  })
})

describe('applyInset', () => {
  it('wpisuje zmienną i znacznik, zdejmuje je przy 0; powtórzenie nie jest zmianą', () => {
    const root = fakeRoot()
    expect(applyInset(root, 336)).toBe(true)
    expect(root.props.get(KB_INSET_VAR)).toBe('336px')
    expect(root.attrs.has(KB_ATTR)).toBe(true)
    expect(applyInset(root, 336)).toBe(false)
    expect(applyInset(root, 0)).toBe(true)
    expect(root.props.has(KB_INSET_VAR)).toBe(false)
    expect(root.attrs.has(KB_ATTR)).toBe(false)
  })
})

describe('watchKeyboard (ciało haka useKeyboardInset)', () => {
  it('wtyczka: zdarzenia dają wysokość, zejście klawiatury ją zdejmuje, koniec sprząta', () => {
    vi.stubGlobal('requestAnimationFrame', () => 1)
    vi.stubGlobal('cancelAnimationFrame', () => undefined)
    const root = fakeRoot()
    let push: (px: number) => void = () => undefined
    const stopped = vi.fn()
    const stop = watchKeyboard({ subscribe: (cb) => ((push = cb), stopped) }, root, noFocus)
    push(336)
    expect(root.props.get(KB_INSET_VAR)).toBe('336px')
    push(0)
    expect(root.props.has(KB_INSET_VAR)).toBe(false)
    push(291.4)
    expect(root.props.get(KB_INSET_VAR)).toBe('291px')
    stop()
    expect(stopped).toHaveBeenCalled()
    expect(root.props.has(KB_INSET_VAR)).toBe(false)
    expect(root.attrs.has(KB_ATTR)).toBe(false)
  })

  it('bez wtyczki: zapasowo visualViewport (zmiana wysokości = klawiatura)', () => {
    const vv = fakeViewport(844)
    const win = fakeWindow({ vv })
    const src = viewportSource(win)!
    const seen: number[] = []
    const stop = src.subscribe((px) => seen.push(px))
    vv.height = 844 - 336
    vv.dispatchEvent(new Event('resize'))
    vv.height = 844
    vv.dispatchEvent(new Event('resize'))
    stop()
    vv.height = 500
    vv.dispatchEvent(new Event('resize'))
    // The first reading at the start, then the two changes; nothing after the stop.
    expect(seen).toEqual([0, 336, 0])
  })

  it('bez wtyczki przy rozmiarze tekstu 130 %: wysokość z visualViewport nie jest zerem', () => {
    const vv = fakeViewport(768 - 258, 1.3)
    const seen: number[] = []
    viewportSource(fakeWindow({ innerHeight: 768, innerWidth: 300, screenWidth: 390, vv }))!.subscribe((px) => seen.push(px))
    expect(seen).toEqual([258])
  })

  it('brak visualViewport – brak źródła', () => {
    expect(viewportSource(fakeWindow({ vv: null }))).toBeNull()
  })

  it('pole z kursorem trafia w widok przewijania, w którym stoi, gdy arkusz zjedzie nad klawiaturę – raz na wysokość', () => {
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (cb(0), 1))
    vi.stubGlobal('cancelAnimationFrame', () => undefined)
    const scroll = vi.fn()
    const field = { matches: (sel: string) => sel.includes('input'), scrollIntoView: scroll }
    let push: (px: number) => void = () => undefined
    watchKeyboard({ subscribe: (cb) => ((push = cb), () => undefined) }, fakeRoot(), { activeElement: field } as unknown as Pick<Document, 'activeElement'>)
    push(336)
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' })
    // The same height said again (the plugin's „Did” after „Will”) – no second scroll.
    push(336)
    expect(scroll).toHaveBeenCalledTimes(1)
    // A button with the focus is not a field: never scrolled.
    const button = { matches: () => false, scrollIntoView: vi.fn() }
    watchKeyboard({ subscribe: (cb) => ((push = cb), () => undefined) }, fakeRoot(), { activeElement: button } as unknown as Pick<Document, 'activeElement'>)
    push(300)
    expect(button.scrollIntoView).not.toHaveBeenCalled()
  })
})

describe('nativeKeyboard (wtyczka w aplikacji)', () => {
  afterEach(() => {
    vi.resetModules()
    vi.doUnmock('@capacitor/core')
    vi.doUnmock('@capacitor/keyboard')
  })
  async function load(native: boolean, available: boolean) {
    const handles: Array<{ event: string; cb: (e: { keyboardHeight: number }) => void; remove: ReturnType<typeof vi.fn> }> = []
    const setAccessoryBarVisible = vi.fn<(o: { isVisible: boolean }) => Promise<void>>(async () => undefined)
    vi.doMock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => native, isPluginAvailable: (name: string) => available && name === 'Keyboard' } }))
    vi.doMock('@capacitor/keyboard', () => ({
      Keyboard: {
        setAccessoryBarVisible,
        addListener: (event: string, cb: (e: { keyboardHeight: number }) => void) => {
          const remove = vi.fn(async () => undefined)
          handles.push({ event, cb, remove })
          return Promise.resolve({ remove })
        }
      }
    }))
    const { nativeKeyboard, startKeyboard } = await import('../../src/mobile/keyboard')
    return { source: nativeKeyboard(), handles, setAccessoryBarVisible, startKeyboard }
  }

  it('poza telefonem albo bez wtyczki w aplikacji – brak źródła, hak czyta visualViewport', async () => {
    expect((await load(false, true)).source).toBeNull()
    expect((await load(true, false)).source).toBeNull()
  })

  it('z wtyczką: „Will/Did show” dają wysokość, „Will/Did hide” – 0; zdjęcie nasłuchu', async () => {
    const { source, handles, setAccessoryBarVisible } = await load(true, true)
    const seen: number[] = []
    const stop = (source as KeyboardSource).subscribe((px) => seen.push(px))
    // Not here – at the start (`startKeyboard`): the fields of the connecting screen have the bar too.
    expect(setAccessoryBarVisible).not.toHaveBeenCalled()
    expect(handles.map((h) => h.event)).toEqual(['keyboardWillShow', 'keyboardDidShow', 'keyboardWillHide', 'keyboardDidHide'])
    handles[0]!.cb({ keyboardHeight: 336 })
    handles[1]!.cb({ keyboardHeight: 336 })
    handles[2]!.cb({ keyboardHeight: 0 })
    expect(seen).toEqual([336, 336, 0])
    stop()
    await Promise.resolve()
    await Promise.resolve()
    expect(handles.every((h) => h.remove.mock.calls.length === 1)).toBe(true)
  })

  it('z wtyczką przy rozmiarze tekstu 130 %: punkty iOS → px CSS przez rozmiar tekstu (336 pt = 258 px)', async () => {
    const { source, handles } = await load(true, true)
    const { useTextSize } = await import('../../src/mobile/textSize')
    const seen: number[] = []
    source!.subscribe((px) => seen.push(Math.round(px)))
    useTextSize.setState({ size: 1.3 })
    handles[0]!.cb({ keyboardHeight: 336 })
    useTextSize.setState({ size: 1 })
    handles[1]!.cb({ keyboardHeight: 336 })
    expect(seen).toEqual([258, 336])
  })

  it('pasek formularza systemu (◀ ▶ ✓) wraca przy starcie; poza telefonem i bez wtyczki – nic', async () => {
    const a = await load(true, true)
    a.startKeyboard()
    expect(a.setAccessoryBarVisible).toHaveBeenCalledTimes(1)
    expect(a.setAccessoryBarVisible).toHaveBeenCalledWith({ isVisible: true })
    const b = await load(false, true)
    b.startKeyboard()
    expect(b.setAccessoryBarVisible).not.toHaveBeenCalled()
    const c = await load(true, false)
    c.startKeyboard()
    expect(c.setAccessoryBarVisible).not.toHaveBeenCalled()
  })

  it('odmowa wtyczki trafia do dziennika, nie jest połykana po cichu', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { startKeyboard, setAccessoryBarVisible } = await load(true, true)
    setAccessoryBarVisible.mockRejectedValueOnce(new Error('odmowa'))
    startKeyboard()
    await new Promise((r) => setTimeout(r, 0))
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('klawiatura'), expect.any(Error))
  })
})
