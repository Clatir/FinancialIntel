/**
 * A record the palette opened (1.7.0, F19): its screen shows it – `onFocus` selects it or opens its archive, then the
 * element `data-focus="<kind>:<id>"` is scrolled to (a closed `<details>` around it opened) and marked for 2 s.
 */
import { useEffect } from 'react'
import { setPanelLayout } from '../store/panels'
import { toast, useUi, type FocusKind, type PlaceTarget } from '../store/ui'

export const MARK_MS = 2000

export function useFocusRecord(kind: FocusKind, onFocus?: (id: string) => void): void {
  const focus = useUi((s) => (s.focus?.kind === kind ? s.focus.id : null))
  useEffect(() => {
    if (!focus) return
    let cancelled = false
    onFocus?.(focus)
    let tries = 0
    // The row renders after `onFocus` (an archive shown): looked for a few frames.
    const mark = () => {
      if (cancelled) return
      const el = document.querySelector<HTMLElement>(`[data-focus="${kind}:${CSS.escape(focus)}"]`)
      if (!el && ++tries < 20) return void setTimeout(mark, 50)
      useUi.setState({ focus: null })
      if (!el) return
      el.closest('details')?.setAttribute('open', '')
      el.scrollIntoView({ block: 'center' })
      el.classList.add('focus-mark')
      setTimeout(() => el.classList.remove('focus-mark'), MARK_MS)
    }
    setTimeout(mark, 0)
    return () => {
      cancelled = true
    }
    // `onFocus` is the screen's – called for the focus asked, not again for a new function.
  }, [focus, kind])
}

const mark = (el: Element) => {
  el.classList.add('focus-mark')
  setTimeout(() => el.classList.remove('focus-mark'), MARK_MS)
}

/** In view: a panel from its top, a row in the middle – kept so while its content still comes (a list read from the disk). */
function keepInView(el: Element, block: ScrollLogicalPosition): void {
  const show = () => el.scrollIntoView({ block })
  show()
  const resized = new ResizeObserver(show)
  resized.observe(el)
  const stop = () => {
    resized.disconnect()
    for (const e of ['wheel', 'pointerdown', 'keydown'] as const) window.removeEventListener(e, stop)
  }
  // The user's own move ends it at once.
  for (const e of ['wheel', 'pointerdown', 'keydown'] as const) window.addEventListener(e, stop)
  setTimeout(stop, MARK_MS)
}

/** Panels on the page folded or hidden (a place asked for is shown – for this session only, the kept layout stays). */
function unfold(panels: Iterable<HTMLElement>): void {
  for (const p of panels) if (p.dataset.collapsed || p.dataset.hidden) setPanelLayout(p.dataset.panel!, { collapsed: false, hidden: false }, false)
}

/**
 * A panel or a field of the screen Ctrl+K opened (O3, `focusPlace`) – once in the window, for every screen: unfolded,
 * scrolled to and marked for 2 s; a field also takes the focus with its value selected, ready to be typed over. Nothing
 * there (a panel shown only with its data) – said.
 */
export function useFocusPlace(): void {
  const asked = useUi((s) => (s.focus?.kind === 'place' ? s.focus.id : null))
  useEffect(() => {
    if (!asked) return
    const target = JSON.parse(asked) as PlaceTarget
    const page = useUi.getState().route.page
    let cancelled = false
    let tries = 0
    const look = () => {
      if (cancelled) return
      // Another screen opened meanwhile: nothing to look for there.
      if (useUi.getState().route.page !== page) return useUi.setState({ focus: null })
      const panels = [...document.querySelectorAll<HTMLElement>('[data-panel]')]
      const shut = 'panel' in target ? panels.filter((p) => p.dataset.panel === target.panel) : panels
      const el = 'panel' in target ? shut.find((p) => !p.dataset.collapsed && !p.dataset.hidden) : document.querySelector<HTMLElement>(`[data-testid="${CSS.escape(target.field)}"]`)
      if (!el) {
        unfold(shut)
        if (++tries < 40) return void setTimeout(look, 50)
      }
      useUi.setState({ focus: null })
      if (!el) return toast(`${target.label}: na tym ekranie nie ma teraz czego pokazać.`, 'info', 5000)
      el.closest('details')?.setAttribute('open', '')
      if ('panel' in target) {
        mark(el)
        return keepInView(el, 'start')
      }
      const row = el.closest('[data-field-row]') ?? el
      mark(row)
      keepInView(row, 'center')
      const input = el.matches('input, select, textarea, button') ? el : (el.querySelector<HTMLElement>('[aria-checked="true"]') ?? el.querySelector<HTMLElement>('input, select, textarea, button'))
      input?.focus({ preventScroll: true })
      if (input instanceof HTMLInputElement && input.type === 'text') input.select()
    }
    setTimeout(look, 0)
    return () => {
      cancelled = true
    }
  }, [asked])
}
