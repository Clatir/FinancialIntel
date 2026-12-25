/**
 * The second click of a double click never lands on what nobody has looked at (T1090). A click often takes away what was
 * clicked – a row, a question, a hint – and another control comes under the pointer: the hand's second click would press
 * it. One guard for the whole window, before any handler: a repeated press in one place on ANOTHER element than the first
 * one is dropped. The same button pressed again and again („+”, a month's arrows) goes on, and so does a press after a
 * pause or after something typed.
 *
 * Told apart by the element itself: a button that changes its meaning in place (a question replaced by the next one) needs a
 * `key` of its own.
 */

/** A finger: the time and the room (px) of its two taps – iOS counts each as the first; a mouse's are counted for us (`detail`). */
const ECHO_MS = 500
const ECHO_PX = 24

const CONTROL = 'button, a[href], input, select, textarea, summary, [role="button"], [role="option"], [role="menuitem"], [role="radio"], [role="checkbox"], [role="switch"], [role="tab"]'

/** What a press at `target` means: its control (a label's – the field it names), else the element itself. */
function pressedAt(target: EventTarget | null): unknown {
  const el = target as Element | null
  if (typeof el?.closest !== 'function') return el
  return el.closest(CONTROL) ?? el.closest<HTMLLabelElement>('label')?.control ?? el
}

/** Returns how to take it off. */
export function installClickEcho(page: EventTarget = window): () => void {
  let last: { on: unknown; x: number; y: number; at: number } | null = null
  let echo = false
  let finger = false
  const drop = (e: Event) => {
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  const onPointer = (e: Event) => {
    finger = (e as PointerEvent).pointerType === 'touch'
    // A new press: a panel's edge keeps the `mousedown` of its own to itself, its click is not the one dropped before.
    echo = false
  }
  const onPress = (event: Event) => {
    const e = event as MouseEvent
    if (!e.isTrusted || e.button !== 0) return
    const on = pressedAt(e.target)
    const again = !!last && (e.detail > 1 || (finger && e.timeStamp - last.at < ECHO_MS && Math.hypot(e.clientX - last.x, e.clientY - last.y) <= ECHO_PX))
    echo = again && last!.on !== on
    if (echo) {
      // Tapped on and on, still without a look: only a pause ends it.
      last!.at = e.timeStamp
      drop(e)
    } else last = { on, x: e.clientX, y: e.clientY, at: e.timeStamp }
  }
  // The press decides for the click it makes; a key's click (`detail` 0) and one of the code are nobody's second click.
  const onClick = (event: Event) => {
    if (echo && event.isTrusted && (event as MouseEvent).detail > 0) drop(event)
  }
  // Something typed between: the hand did something else, the next press is a first one.
  const onType = (e: Event) => {
    // A box ticked is a click's own `input`, not typing.
    const { type } = (e.target ?? {}) as { type?: unknown }
    if (e.type === 'input' && (type === 'checkbox' || type === 'radio')) return
    last = null
  }
  const events = [['pointerdown', onPointer], ['keydown', onType], ['input', onType], ['mousedown', onPress], ['click', onClick], ['dblclick', onClick]] as const
  for (const [type, fn] of events) page.addEventListener(type, fn, { capture: true })
  return () => events.forEach(([type, fn]) => page.removeEventListener(type, fn, { capture: true }))
}
