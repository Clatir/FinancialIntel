// adapted from RegulatedDay src/renderer/lib/useKeyboardInset.ts @ eb54cd3
/**
 * The phone's keyboard (1.22.0, T577): how high the keyboard stands from the bottom of the screen, in the CSS variable `--kb-inset` on
 * `<html>` (and `data-kb` while it is up). The quick entry's sheet and the windows rest on it, and without a sheet the shell ends above it
 * (`phone.css`) – a field is never under the keyboard; the native part keeps the web view whole (`Keyboard.resize: none`,
 * `capacitor.config.json`), nothing else resizes it.
 *
 * The source: the native plugin's events (`KeyboardSource`, `keyboard.ts`) – and where the plugin is not (the browser of the tests and of
 * `dev:mobile`) the page's `visualViewport`, shorter by what the keyboard covers. A computer never mounts the hook.
 */
import { useEffect } from 'react'

export const KB_INSET_VAR = '--kb-inset'
/** The attribute on `<html>` while the keyboard is up (the bars' safe-area padding is the keyboard's then). */
export const KB_ATTR = 'data-kb'
/** A change of the visible height smaller than this is not a keyboard (a bar of the browser, a pinch). The shortest keyboard (landscape) is ~ 160 px. */
export const KB_MIN_PX = 100

export interface KeyboardSource {
  /** `cb` gets the height of the keyboard (px; 0 – down) at every change; returns the way to stop. */
  subscribe(cb: (px: number) => void): () => void
}

/** What the hook writes on: `<html>` (a stand-in in the tests). */
export interface InsetRoot {
  style: Pick<CSSStyleDeclaration, 'getPropertyValue' | 'setProperty' | 'removeProperty'>
  setAttribute(name: string, value: string): void
  removeAttribute(name: string): void
}

type Viewport = Pick<VisualViewport, 'height' | 'offsetTop' | 'scale'>

/**
 * The page's own scale: „Rozmiar tekstu” 115 / 130 % makes the layout viewport narrower than the screen (`textSize.ts`, `initial-scale`), so a
 * point of the screen is 1,3 CSS px less. Screen width ÷ layout width; 1 where it cannot be told – never outside a sane range.
 */
export function pageScale(win: Window = window): number {
  const scale = win.screen?.width / win.innerWidth
  return scale >= 0.99 && scale <= 1.6 ? scale : 1
}

/**
 * What the visual viewport says of the keyboard: the layout viewport's rest below the visible part; a small change or a pinch zoom is none.
 * `base` – the page's own scale (`pageScale`): the visual viewport may say it (1,3) or the zoom over the layout (1) – both are no pinch.
 */
export function viewportInset(vv: Viewport, innerHeight: number, base = 1): number {
  if (vv.scale > Math.max(1, base) + 0.01) return 0
  const px = Math.round(innerHeight - vv.height - vv.offsetTop)
  return px >= KB_MIN_PX ? px : 0
}

/** The fallback source: `window.visualViewport`, none when the browser has not one. */
export function viewportSource(win: Window = window): KeyboardSource | null {
  const vv = win.visualViewport
  if (!vv) return null
  return {
    subscribe(cb) {
      const read = () => cb(viewportInset(vv, win.innerHeight, pageScale(win)))
      vv.addEventListener('resize', read)
      vv.addEventListener('scroll', read)
      read()
      return () => {
        vv.removeEventListener('resize', read)
        vv.removeEventListener('scroll', read)
      }
    }
  }
}

const FIELD = 'input, textarea, select, [contenteditable="true"]'

/** The field with the cursor into the view of the scroll it stands in (the sheet's body, the screen) once it ends above the keyboard. */
function showFocusedField(doc: Pick<Document, 'activeElement'>): void {
  const el = doc.activeElement as (Element & Partial<Pick<HTMLElement, 'scrollIntoView'>>) | null
  if (el && typeof el.matches === 'function' && el.matches(FIELD)) el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
}

/** Writes the height to `<html>`; true when it changed. */
export function applyInset(root: InsetRoot, px: number): boolean {
  const was = root.style.getPropertyValue(KB_INSET_VAR)
  const next = px > 0 ? `${px}px` : ''
  if (was === next) return false
  if (next) {
    root.style.setProperty(KB_INSET_VAR, next)
    root.setAttribute(KB_ATTR, '')
  } else {
    root.style.removeProperty(KB_INSET_VAR)
    root.removeAttribute(KB_ATTR)
  }
  return true
}

/** The hook's effect: the source's heights on `root`; the focused field shown after a new height. Returns the stop (the inset taken off). */
export function watchKeyboard(src: KeyboardSource, root: InsetRoot = document.documentElement, doc: Pick<Document, 'activeElement'> = document): () => void {
  let frame = 0
  const stop = src.subscribe((px) => {
    if (!applyInset(root, Math.max(0, Math.round(px)))) return
    if (px <= 0) return
    // After the layout of the new bottom (two frames: the sheet's own transition does not wait for us).
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => showFocusedField(doc))))
  })
  return () => {
    stop()
    cancelAnimationFrame(frame)
    applyInset(root, 0)
  }
}

/** Mount once in the phone's shell. `source` – the native plugin's (null/undefined – the visual viewport's). */
export function useKeyboardInset(source?: KeyboardSource | null): void {
  useEffect(() => {
    const src = source ?? viewportSource()
    return src ? watchKeyboard(src) : undefined
  }, [source])
}
