// 1.22.0 (T578): the phone's „Rozmiar tekstu” 100 / 115 / 130 % – the layout viewport narrower by the size and scaled to the screen (the
// whole screen grows, every coordinate with it), kept in the phone's own values (`fi.phone.textSize`, never in the data folder), read before
// the first screen. The scale is fixed at every size (minimum = maximum = initial) – iOS never zooms in on a field that takes the focus.
// Adapted from RegulatedDay tests/mobile/text-size.test.ts @ eb54cd3 – without jsdom (the page's `<meta>` a stand-in); the field in the
// settings is checked by `tests/e2e-mobile/phone-klawiatura.spec.ts`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { KeyValue } from '../../src/mobile/host/host'
import indexHtml from '../../src/mobile/index.html?raw'
import { applyTextSize, loadTextSize, resetTextSize, setTextSize, TEXT_SIZE_KEY, TEXT_SIZE_WAIT_MS, TEXT_SIZES, textSizeOf, useTextSize, VIEWPORT_100, viewportContent } from '../../src/mobile/textSize'

let kv: Map<string, string>
const store = (): KeyValue => ({ get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) })

/** The page's `<meta name="viewport">` (as `index.html` has it). */
let meta: { content: string }
const doc = () => ({ querySelector: (sel: string) => (sel === 'meta[name="viewport"]' ? meta : null) }) as unknown as Document

beforeEach(() => {
  kv = new Map()
  resetTextSize()
  meta = { content: VIEWPORT_100 }
  vi.stubGlobal('document', doc())
  vi.stubGlobal('screen', { width: 390 })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** The scales a viewport sets. */
function scales(content: string): { initial: number; minimum: number | null; maximum: number | null } {
  const of = (name: string) => {
    const m = new RegExp(`${name}=([0-9.]+)`).exec(content)
    return m ? Number(m[1]) : null
  }
  return { initial: of('initial-scale') ?? NaN, minimum: of('minimum-scale'), maximum: of('maximum-scale') }
}

describe('rozmiar tekstu telefonu', () => {
  it('viewport: 100 % – jak w index.html; 115 % i 130 % – węższy układ powiększony do szerokości ekranu', () => {
    expect(viewportContent(1, 390)).toBe(VIEWPORT_100)
    expect(viewportContent(1.15, 390)).toBe('width=339, initial-scale=1.1504, minimum-scale=1.1504, maximum-scale=1.1504, viewport-fit=cover')
    expect(viewportContent(1.3, 390)).toBe('width=300, initial-scale=1.3, minimum-scale=1.3, maximum-scale=1.3, viewport-fit=cover')
    expect(viewportContent(1.3, 375)).toBe('width=288, initial-scale=1.3021, minimum-scale=1.3021, maximum-scale=1.3021, viewport-fit=cover')
    // No screen width known (a page without `screen`): 100 %.
    expect(viewportContent(1.3, 0)).toBe(VIEWPORT_100)
  })

  it('index.html ma viewport 100 % – start bez zapamiętanego rozmiaru niczego nie przestawia', () => {
    expect(indexHtml).toContain(`<meta name="viewport" content="${VIEWPORT_100}" />`)
  })

  it('pole z kursorem nie powiększa strony: przy każdym rozmiarze skala jest stała (maximum = initial)', () => {
    for (const size of TEXT_SIZES)
      for (const width of [375, 390, 430]) {
        const s = scales(viewportContent(size, width))
        expect(s.maximum, `${size} na ${width}`).toBe(s.initial)
        if (size !== 1) expect(s.minimum, `${size} na ${width}`).toBe(s.initial)
      }
  })

  it('zapamiętana wartość: tylko jedna z trzech, inaczej 100 %', () => {
    expect(textSizeOf('1.3')).toBe(1.3)
    expect(textSizeOf('1.15')).toBe(1.15)
    expect(textSizeOf('1')).toBe(1)
    expect(textSizeOf('2')).toBe(1)
    expect(textSizeOf('abc')).toBe(1)
    expect(textSizeOf(null)).toBe(1)
  })

  it('start: zapamiętany rozmiar na stronie przed pierwszym ekranem', async () => {
    kv.set(TEXT_SIZE_KEY, '1.3')
    await loadTextSize(store())
    expect(meta.content).toContain('width=300')
    expect(useTextSize.getState().size).toBe(1.3)
  })

  it('klucz to wartość telefonu (Preferences), nie plik folderu danych', () => {
    expect(TEXT_SIZE_KEY).toBe('fi.phone.textSize')
  })

  it('odczyt pada: 100 %, start idzie dalej', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await loadTextSize({ ...store(), get: async () => Promise.reject(new Error('Preferences')) })
    expect(meta.content).toBe(VIEWPORT_100)
    expect(useTextSize.getState().size).toBe(1)
  })

  it('odczyt bez odpowiedzi: start czeka najwyżej chwilę (pierwszy ekran nie jest pusty); rozmiar przychodzi, gdy odczyt odpowie', async () => {
    vi.useFakeTimers()
    try {
      let answer!: (v: string | null) => void
      const slow: KeyValue = { ...store(), get: () => new Promise<string | null>((r) => (answer = r)) }
      let started = false
      const loading = loadTextSize(slow).then(() => (started = true))
      await vi.advanceTimersByTimeAsync(TEXT_SIZE_WAIT_MS - 1)
      expect(started).toBe(false)
      await vi.advanceTimersByTimeAsync(1)
      await loading
      expect(started).toBe(true)
      expect(meta.content).toBe(VIEWPORT_100)
      answer('1.3')
      await vi.advanceTimersByTimeAsync(0)
      expect(meta.content).toContain('width=300')
      expect(useTextSize.getState().size).toBe(1.3)
    } finally {
      vi.useRealTimers()
    }
  })

  it('odczyt odpowiada po wyborze w ustawieniach: wybór zostaje', async () => {
    vi.useFakeTimers()
    try {
      let answer!: (v: string | null) => void
      const slow: KeyValue = { ...store(), get: () => new Promise<string | null>((r) => (answer = r)) }
      const loading = loadTextSize(slow)
      await vi.advanceTimersByTimeAsync(TEXT_SIZE_WAIT_MS)
      await loading
      setTextSize(1.15)
      answer('1.3')
      await vi.advanceTimersByTimeAsync(0)
      expect(useTextSize.getState().size).toBe(1.15)
      expect(meta.content).toContain('width=339')
    } finally {
      vi.useRealTimers()
    }
  })

  it('wybór w ustawieniach: strona od razu, zapamiętany na następny start; powrót do 100 % – viewport z index.html', async () => {
    await loadTextSize(store())
    setTextSize(1.15)
    expect(meta.content).toContain('width=339')
    expect(useTextSize.getState().size).toBe(1.15)
    await Promise.resolve()
    expect(kv.get(TEXT_SIZE_KEY)).toBe('1.15')
    setTextSize(1)
    expect(meta.content).toBe(VIEWPORT_100)
    await Promise.resolve()
    expect(kv.get(TEXT_SIZE_KEY)).toBe('1')
  })

  it('zapis nieudany: rozmiar zostaje na stronie, błąd w dzienniku', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await loadTextSize({ ...store(), set: async () => Promise.reject(new Error('Preferences')) })
    setTextSize(1.3)
    await new Promise((r) => setTimeout(r, 0))
    expect(meta.content).toContain('width=300')
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('rozmiar tekstu'), expect.any(Error))
  })

  it('applyTextSize bez zmiany nie dotyka strony', () => {
    const touched = vi.fn()
    let content = VIEWPORT_100
    const watched = { get content() {
      return content
    }, set content(v: string) {
      touched()
      content = v
    } }
    applyTextSize(1, { querySelector: () => watched } as unknown as Document, 390)
    expect(touched).not.toHaveBeenCalled()
    applyTextSize(1.3, { querySelector: () => watched } as unknown as Document, 390)
    expect(touched).toHaveBeenCalledTimes(1)
  })
})
