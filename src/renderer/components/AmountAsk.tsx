import { useContext, useEffect, useRef } from 'react'
import { useOneClick } from '../lib/oneClick'
import { commitActiveField } from '../store/ui'
import { AmountField } from './fields'
import { CompactContext, cx } from './ui'

/** The buttons come back this long after the field was left empty: a row moving under the click that took the focus would lose it. */
const LEAVE_MS = 250

/**
 * One amount typed in place of a row's buttons („Inna kwota” – a balance compared with the bank, a debt given back by hand):
 * Enter or the button submits it, Esc – or leaving it empty – brings the buttons back. Typed and not submitted, it stays
 * (`value` – the caller's draft).
 */
export function AmountAsk({
  value,
  onChange,
  onTyping,
  onSubmit,
  onBack,
  submit,
  enter,
  beside = false,
  title,
  label,
  placeholder,
  allowNegative,
  autoFocus,
  disabled,
  group,
  testId
}: {
  value: number | null
  onChange: (grosze: number | null) => void
  /** Something is typed – before the field applies it (`onChange` – once it is left). */
  onTyping?: () => void
  /** False – nothing written (refused, a question asked): the next click is not a second one. */
  onSubmit: (grosze: number) => boolean
  /** Esc (`byKey`) or left empty; none – the field is all there is. */
  onBack?: (byKey: boolean) => void
  /** The button's words and, on a computer, what Enter does – under the button at the right edge, or `beside` it. */
  submit: string
  enter: string
  beside?: boolean
  title?: string
  /** The field's name for a screen reader. */
  label: string
  placeholder: string
  allowNegative?: boolean
  autoFocus?: boolean
  disabled?: boolean
  /** The list's guard of clicks (`useOneClick`). */
  group: string
  /** `<testId>-amount`, `<testId>-confirm`. */
  testId: string
}) {
  const compact = useContext(CompactContext)
  const once = useOneClick(group)
  const box = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  // The amount as the field applied it last: read right after it is left, before the next render.
  const amount = useRef(value)
  amount.current = value
  // Left with a text it could not read: the field said so and shows the amount before – never submitted in its place.
  const unreadable = useRef(false)
  const escaped = useRef(false)
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(leaving.current), [])
  const send = () => {
    // A tap on the phone leaves the field in focus.
    commitActiveField()
    if (unreadable.current || amount.current == null) {
      field.current?.focus()
      return false
    }
    return onSubmit(amount.current)
  }
  return (
    <div
      ref={box}
      className={cx('flex min-w-0', beside && !compact ? 'items-center gap-2' : 'flex-col items-end gap-1')}
      onKeyDownCapture={(e) => {
        if (e.key === 'Escape') escaped.current = e.target === field.current
      }}
      onKeyDown={(e) => {
        // The field has applied its text by now (`AmountField` – Enter leaves it).
        if (e.key === 'Enter' && e.target === field.current && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
          e.preventDefault()
          once({ detail: 0 }, send)
        }
        // On the button – in the field Esc is the field's own.
        if (e.key === 'Escape' && onBack) {
          e.stopPropagation()
          onBack(true)
        }
      }}
      onInput={onTyping}
      onFocus={(e) => {
        if (e.target === field.current) unreadable.current = false
      }}
      onBlur={(e) => {
        const el = field.current
        if (!el || e.target !== el) return
        unreadable.current = el.getAttribute('aria-invalid') === 'true'
        if (escaped.current) {
          escaped.current = false
          onBack?.(true)
          return
        }
        // Still the active element: the window lost the focus (a look at the bank's page) – the field waits.
        if (!onBack || document.activeElement === el) return
        clearTimeout(leaving.current)
        leaving.current = setTimeout(() => {
          if (amount.current == null && !unreadable.current && !box.current?.contains(document.activeElement)) onBack(false)
        }, LEAVE_MS)
      }}
    >
      <div className={cx('flex items-center gap-2', compact ? 'w-full' : 'flex-wrap justify-end')}>
        {/* „zł” in the field, past its digits (`pr-7`). */}
        <span className={cx("relative after:pointer-events-none after:absolute after:inset-y-0 after:right-2.5 after:flex after:items-center after:text-[13px] after:text-muted after:content-['zł']", compact ? 'min-w-0 flex-1' : 'w-[132px]')}>
          <AmountField
            ref={field}
            className="w-full pr-7"
            value={value}
            onChange={(v) => {
              amount.current = v
              onChange(v)
            }}
            allowNegative={allowNegative}
            allowEmpty
            placeholder={placeholder}
            autoFocus={autoFocus}
            disabled={disabled}
            aria-label={label}
            data-testid={`${testId}-amount`}
          />
        </span>
        <button type="button" className="btn shrink-0 border-accent font-semibold text-accent" disabled={disabled} title={title} onClick={(e) => once(e, send)} data-testid={`${testId}-confirm`}>
          {submit}
        </button>
      </div>
      {!compact && <span className="whitespace-nowrap text-[12px] text-muted">{enter}</span>}
    </div>
  )
}
