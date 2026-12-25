import { flushSync } from 'react-dom'

/**
 * A form opened behind its „+ …” button (UX-75): its first field is scrolled to and focused – the form may be below the
 * fold of a long column. In the same click: typed at once, the first keys go to the field, and the iPhone opens its
 * keyboard. A field not there yet (another screen opening) – once it is. `testId` – that field's `data-testid`.
 */
export function revealField(testId: string): void {
  const show = () => {
    const el = document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)
    el?.scrollIntoView({ block: 'nearest' })
    el?.focus()
    return !!el
  }
  flushSync(() => undefined)
  if (!show()) setTimeout(show, 0)
}
