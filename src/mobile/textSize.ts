// adapted from RegulatedDay src/mobile/textSize.ts @ eb54cd3
/**
 * The phone's „Rozmiar tekstu” (1.22.0, T578): 100 / 115 / 130 % of the whole screen – the text and the controls with it, so nothing breaks.
 * The page's layout viewport is made narrower by the size (`width` = the screen's width ÷ the size) and iOS scales it to the screen
 * (`initial-scale`) – the same zoom for every coordinate (a touch, a sheet, the keyboard's height – `keyboard.ts`). The scale is fixed at
 * every size (minimum = maximum = initial): iOS never zooms in on a field smaller than 16 px that takes the focus, and the bars stay put.
 * Kept in the phone's own values (Preferences), never in the data folder and never synced.
 */
import { create } from 'zustand'
import type { KeyValue } from './host/host'

export const TEXT_SIZES = [1, 1.15, 1.3] as const
export type TextSize = (typeof TEXT_SIZES)[number]

/** The phone's value (Preferences) – this phone's only. */
export const TEXT_SIZE_KEY = 'fi.phone.textSize'
/** The viewport of `index.html` – the size of 100 %. */
export const VIEWPORT_100 = 'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover'

export const useTextSize = create<{ size: TextSize }>(() => ({ size: 1 }))

let store: KeyValue | null = null
/** A size chosen in the settings since the start: a kept one read late never replaces it. */
let chosen = false

/** The start waits this long at most for the kept size: a read of the phone's values that does not answer never keeps the page blank. */
export const TEXT_SIZE_WAIT_MS = 500

/** A kept value read back: one of the sizes, else 100 %. */
export function textSizeOf(raw: string | null): TextSize {
  const n = Number(raw)
  return (TEXT_SIZES as readonly number[]).includes(n) ? (n as TextSize) : 1
}

/** The viewport for `size` on a screen `screenWidth` CSS px wide (portrait – the iPhone app's only orientation). */
export function viewportContent(size: TextSize, screenWidth: number): string {
  if (size === 1 || !(screenWidth > 0)) return VIEWPORT_100
  const width = Math.round(screenWidth / size)
  const scale = Math.round((screenWidth / width) * 10_000) / 10_000
  return `width=${width}, initial-scale=${scale}, minimum-scale=${scale}, maximum-scale=${scale}, viewport-fit=cover`
}

/** The size on the page now: the viewport's meta changed (iOS follows a change of it at once). */
export function applyTextSize(size: TextSize, doc: Document = document, screenWidth: number = screen.width): void {
  const meta = doc.querySelector<HTMLMetaElement>('meta[name="viewport"]')
  const content = viewportContent(size, screenWidth)
  if (meta && meta.content !== content) meta.content = content
  useTextSize.setState({ size })
}

/**
 * The start: the kept size on the page before the first screen (a failed read – 100 %), waited for `waitMs` at most – a read that answers
 * later puts its size on the page then (unless one was chosen meanwhile).
 */
export async function loadTextSize(kv: KeyValue, waitMs = TEXT_SIZE_WAIT_MS): Promise<void> {
  store = kv
  const read = (async () => {
    let raw: string | null = null
    try {
      raw = await kv.get(TEXT_SIZE_KEY)
    } catch (e) {
      console.warn('rozmiar tekstu: odczyt nie powiódł się', e)
    }
    if (!chosen) applyTextSize(textSizeOf(raw))
  })()
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([read, new Promise<void>((r) => (timer = setTimeout(r, waitMs)))]).finally(() => clearTimeout(timer))
}

/** „Rozmiar tekstu” chosen: on the page at once, kept for the next start (a failed write loses only the memory). */
export function setTextSize(size: TextSize): void {
  chosen = true
  applyTextSize(size)
  void store?.set(TEXT_SIZE_KEY, String(size)).catch((e: unknown) => console.warn('rozmiar tekstu: zapis nie powiódł się', e))
}

/** Tests: a start with an empty memory. */
export function resetTextSize(): void {
  store = null
  chosen = false
  useTextSize.setState({ size: 1 })
}
