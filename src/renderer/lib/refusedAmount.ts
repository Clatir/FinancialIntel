import { useMemo, type FocusEvent, type KeyboardEvent } from 'react'

const isAmount = (el: EventTarget): el is HTMLInputElement => el instanceof HTMLInputElement && el.dataset.field === 'amount'

/**
 * For a form of several `AmountField`s with its own button: the field left with a text it could not read shows the amount
 * before again, so the button would save that one unseen. `on` – for the element around the fields; `refused` – the field
 * left so last and not entered again since (null – none): the button gives it the focus instead of saving.
 */
export function useRefusedAmount() {
  return useMemo(() => {
    let left: HTMLInputElement | null = null
    let escaped = false
    return {
      on: {
        // Esc leaves the field too – with the amount before, asked for.
        onKeyDownCapture: (e: KeyboardEvent) => {
          escaped = e.key === 'Escape'
        },
        onFocus: (e: FocusEvent) => {
          if (e.target === left) left = null
        },
        onBlurCapture: (e: FocusEvent) => {
          if (isAmount(e.target) && !escaped && e.target.getAttribute('aria-invalid') === 'true') left = e.target
          escaped = false
        }
      },
      refused: () => (left?.isConnected ? left : null)
    }
  }, [])
}
