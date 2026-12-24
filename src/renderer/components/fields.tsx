/**
 * Fields of the budget's forms: an amount in złoty (stored in grosze), a date and a wall time. Each is edited as a
 * draft and applied on leaving the field or Enter – an intermediate value is never saved; a value that cannot be read
 * goes back to the saved one with a message.
 */
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { formatPln } from '@shared/format'
import { monthLabel, parseAmountInput, parseClockInput, parseDateInput, parseMonthInput, plDate } from '../lib/format'
import { toast } from '../store/ui'
import { cx } from './ui'

/** What a hidden amount shows (Ctrl+$, D30). */
export const AMOUNT_MASK = '•••'
let hiddenAmounts = false

/** The hiding of amounts of this computer: every `plnText` masks them (the app's tree renders again on a change). */
export function setAmountsHidden(on: boolean): void {
  hiddenAmounts = on
}

export const amountsHidden = (): boolean => hiddenAmounts

export { formatPln }

/** An amount as the screens show it: the number, or the mask while the amounts are hidden. */
export function plnText(grosze: number, group = true): string {
  return hiddenAmounts ? AMOUNT_MASK : formatPln(grosze, group)
}

/** A signed amount as the lists show it: „+” for money in, „−” for money out (D68). */
export function signedPln(grosze: number): string {
  if (hiddenAmounts) return AMOUNT_MASK
  return grosze > 0 ? `+${plnText(grosze)}` : plnText(grosze)
}

/** Why a typed amount was refused (AP-15): said at the field, with what stays – never a silent return to the old value. */
export function amountRefusal(text: string): string {
  const v = parseAmountInput(text)
  if (v === undefined) return 'Nieprawidłowa kwota – zostaje poprzednia (wpisz np. 1200, 1 200 albo 12,50; najwyżej 2 miejsca po przecinku).'
  if (v === null) return 'Kwota nie może być pusta – zostaje poprzednia.'
  return 'Kwota nie może być ujemna – zostaje poprzednia.'
}

/**
 * An amount in złoty: grosze in and out (decision T3); `null` = empty. Entered whole selected – the first click in it too,
 * the second one sets the cursor (a click in a selected amount put the new digits beside the old ones: 480 → 4 800).
 */
export const AmountField = forwardRef<
  HTMLInputElement,
  {
    value: number | null
    onChange: (grosze: number | null) => void
    /** The amount being typed, as far as it can be read (nothing is saved by it); undefined – the field was left. */
    onDraft?: (grosze: number | null | undefined) => void
    allowNegative?: boolean
    allowEmpty?: boolean
    placeholder?: string
    className?: string
    autoFocus?: boolean
    disabled?: boolean
    'aria-label'?: string
    'data-testid'?: string
  }
>(function AmountField({ value, onChange, onDraft, allowNegative, allowEmpty, placeholder, className, autoFocus, disabled, ...rest }, ref) {
  const [draft, setDraft] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  useImperativeHandle(ref, () => input.current!, [])
  // Since the focus came: the clicks in the field, whether anything was typed.
  const clicks = useRef(0)
  const typed = useRef(false)
  // Selected as soon as the draft is in – a digit typed at once replaces the amount.
  const [entered, setEntered] = useState(0)
  useLayoutEffect(() => {
    if (entered) selectWhole()
  }, [entered])
  /** Only while the field has the focus (`select()` would pull it, and the next field's typing, back) and nothing is typed yet. */
  const selectWhole = () => {
    const el = input.current
    if (el && document.activeElement === el && !typed.current) el.select()
  }
  // Escape: the blur it causes runs with this render's draft – it must not save it.
  const cancelled = useRef(false)
  const parse = (t: string): number | null | undefined => {
    const v = parseAmountInput(t)
    if (v === undefined) return undefined
    if (v === null) return allowEmpty ? null : undefined
    if (v < 0 && !allowNegative) return undefined
    return Math.round(v * 100)
  }
  const invalid = draft != null && parse(draft) === undefined
  return (
    <input
      data-field="amount"
      ref={input}
      className={cx('input num text-right', className)}
      inputMode="decimal"
      spellCheck={false}
      autoFocus={autoFocus}
      disabled={disabled}
      placeholder={placeholder ?? '0,00'}
      value={draft ?? (value == null ? '' : plnText(value))}
      aria-invalid={invalid}
      aria-label={rest['aria-label']}
      data-testid={rest['data-testid']}
      onFocus={() => {
        setDraft(value == null ? '' : formatPln(value, false))
        clicks.current = 0
        typed.current = false
        setEntered((n) => n + 1)
        // Again after the press that entered it: the browser sets the cursor under it.
        requestAnimationFrame(selectWhole)
      }}
      onMouseDown={(e) => {
        // The first press in the selected amount leaves it selected – the browser would set the cursor when it is released.
        if (document.activeElement === e.currentTarget && !clicks.current && !typed.current && e.button === 0) e.preventDefault()
      }}
      onClick={(e) => {
        if (++clicks.current > 1 || typed.current) return
        // A part marked by dragging stays; the phone sets its cursor after the click, hence the next frame.
        if (e.currentTarget.selectionStart !== e.currentTarget.selectionEnd) return
        selectWhole()
        requestAnimationFrame(selectWhole)
      }}
      onChange={(e) => {
        typed.current = true
        setDraft(e.currentTarget.value)
        const v = parse(e.currentTarget.value)
        if (v !== undefined) onDraft?.(v)
      }}
      onBlur={() => {
        if (draft != null && !cancelled.current) {
          const v = parse(draft)
          if (v === undefined) toast(amountRefusal(draft), 'error')
          // `value` may already be the amount as typed (`onDraft`): what was typed is always taken then.
          else if (v !== value || (onDraft && typed.current)) onChange(v)
        }
        cancelled.current = false
        setDraft(null)
        onDraft?.(undefined)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape' && draft != null) {
          e.stopPropagation()
          cancelled.current = true
          setDraft(null)
          e.currentTarget.blur()
        }
      }}
    />
  )
})


/**
 * What a typed date means: the day, `null` for an empty text when the field may be empty (`allowEmpty` – an open end of
 * a period), `undefined` when it cannot be read (the field goes back to the saved value with a message).
 */
export function readDateDraft(text: string, o: { year: number; notAfter?: string; near: string | null; allowEmpty?: boolean }): string | null | undefined {
  if (!text.trim()) return o.allowEmpty ? null : undefined
  return parseDateInput(text, o.year, o.notAfter, o.near ?? undefined) ?? undefined
}

type DateFieldProps = {
  className?: string
  notAfter?: string
  placeholder?: string
  'aria-label'?: string
  'data-testid'?: string
} & ({ allowEmpty?: false; value: string; onChange: (date: string) => void } | { allowEmpty: true; value: string | null; onChange: (date: string | null) => void })

/**
 * A date shown as 16.10.2026; typed as 16.10, 16.10.2026 or 2026-10-16. `notAfter` (an operation's date – B12): typed
 * without a year, the day nearest to the field's date, never more than a week after `notAfter` – 28.12 typed on
 * 3 January is the December gone by, 02.01 typed on an operation of 30.12 the January after. `allowEmpty`: the value may
 * be `null` (an open end of a period) and an emptied field saves it.
 */
export function DateField(props: DateFieldProps) {
  const { value, className, notAfter, placeholder, allowEmpty, ...rest } = props
  const [draft, setDraft] = useState<string | null>(null)
  // Escape: the blur it causes runs with this render's draft – it must not save it.
  const cancelled = useRef(false)
  const year = Number(value?.slice(0, 4)) || new Date().getFullYear()
  const parse = (text: string) => readDateDraft(text, { year, notAfter, near: value, allowEmpty })
  const invalid = draft != null && parse(draft) === undefined
  return (
    <input
      data-field="date"
      className={cx('input num', className)}
      spellCheck={false}
      placeholder={placeholder}
      value={draft ?? (value ? plDate(value) : '')}
      aria-invalid={invalid}
      aria-label={rest['aria-label']}
      data-testid={rest['data-testid']}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setDraft(e.currentTarget.value)}
      onBlur={() => {
        if (draft != null && !cancelled.current) {
          const d = parse(draft)
          if (d === undefined) toast('Nieprawidłowa data – zostaje poprzednia.', 'error')
          else if (d !== value) (props.onChange as (date: string | null) => void)(d)
        }
        cancelled.current = false
        setDraft(null)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape' && draft != null) {
          e.stopPropagation()
          cancelled.current = true
          setDraft(null)
          e.currentTarget.blur()
        }
      }}
    />
  )
}

/** A month as the field shows it at rest: „listopad 2026”; none – empty. */
export const monthFieldText = (value: string | null): string => (value ? monthLabel(value) : '')

/**
 * What the month field's draft means. `start` is the plain text the focus put in (the value of that moment): a draft equal
 * to it is no edit – nothing is saved, Esc is not the field's, and a value changed under the field in the meantime
 * („Cofnij”, a reload) stays what the field shows. An edit: the month (`null` – emptied) or `invalid` when it cannot be read.
 */
export function readMonthDraft(draft: string | null, start: string, allowEmpty?: boolean): { edited: false } | { edited: true; month: string | null; invalid: boolean } {
  if (draft == null || draft === start) return { edited: false }
  const month = parseMonthInput(draft)
  return { edited: true, month: month ?? null, invalid: month === undefined || (month === null && !allowEmpty) }
}

/**
 * The value changed under a focused field: the start of the draft is the new value at once (what is typed afterwards, the
 * old value included, is an edit); the draft itself follows only while nothing was typed (`reset`). `null` – no focus.
 */
export function monthFollow(draft: string | null, start: string, value: string | null): { start: string; draft: string; reset: boolean } | null {
  if (draft == null) return null
  const now = value ?? ''
  const reset = draft === start
  return { start: now, draft: reset ? now : draft, reset }
}

/**
 * A month shown in words („listopad 2026”); typed as RRRR-MM, 03.2027 or 3/2027 – the focus brings the plain RRRR-MM to
 * edit. Empty = none when `allowEmpty`. Saved on leaving the field or Enter (B1): a month half typed never saves, one that
 * cannot be read goes back to the saved one with a message.
 */
export function MonthField({
  value,
  onChange,
  allowEmpty,
  className,
  placeholder = 'RRRR-MM',
  ...rest
}: {
  value: string | null
  onChange: (month: string | null) => void
  allowEmpty?: boolean
  className?: string
  placeholder?: string
  'aria-label'?: string
  'data-testid'?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  // The plain text of the value when the focus came – what an untouched draft equals.
  const start = useRef('')
  // Escape: the blur it causes runs with this render's draft – it must not save it.
  const cancelled = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  const read = readMonthDraft(draft, start.current, allowEmpty)
  const invalid = read.edited && read.invalid
  // Whether the whole text was selected (the focus selects it): then a value changed under the field is selected anew.
  const whole = useRef(false)
  // The value changed under the field (a „Cofnij”, a reload): the start follows it always, the draft and the selection
  // only while nothing was typed.
  useEffect(() => {
    const follow = monthFollow(draft, start.current, value)
    if (!follow) return
    start.current = follow.start
    if (!follow.reset) return
    setDraft(follow.draft)
    const el = input.current
    if (!whole.current) return
    requestAnimationFrame(() => {
      if (el && document.activeElement === el) el.select()
    })
    // `draft` is read as of this render: only a change of the value matters here.
  }, [value])
  return (
    <input
      data-field="month"
      ref={input}
      className={cx('input num', className)}
      spellCheck={false}
      // Focused and untouched: the plain value as it is now (it may have changed under the field).
      value={read.edited ? draft! : draft != null ? (value ?? '') : monthFieldText(value)}
      placeholder={placeholder}
      aria-invalid={invalid}
      aria-label={rest['aria-label']}
      data-testid={rest['data-testid']}
      onFocus={(e) => {
        // The plain month to edit (typing replaces it – it is selected, as AmountField does it); only while the field
        // still has the focus, `select()` would pull it back otherwise.
        start.current = value ?? ''
        setDraft(start.current)
        whole.current = true
        const el = e.currentTarget
        requestAnimationFrame(() => {
          if (document.activeElement === el) el.select()
        })
      }}
      onSelect={(e) => {
        const el = e.currentTarget
        whole.current = el.selectionStart === 0 && el.selectionEnd === el.value.length
      }}
      onChange={(e) => setDraft(e.currentTarget.value)}
      onBlur={() => {
        if (read.edited && !cancelled.current) {
          if (read.invalid) toast(`Nieprawidłowy miesiąc – zostaje ${value ? 'poprzedni' : 'pusty'} (wpisz RRRR-MM${allowEmpty ? ' albo zostaw puste' : ''}).`, 'error')
          else if (read.month !== value) onChange(read.month)
        }
        cancelled.current = false
        setDraft(null)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        // Only a real edit is taken back by Esc; otherwise it is not the field's (the window, a dialog hears it).
        if (e.key === 'Escape' && read.edited) {
          e.stopPropagation()
          cancelled.current = true
          setDraft(null)
          e.currentTarget.blur()
        }
      }}
    />
  )
}

/** A wall time HH:MM (typed 1430, 14.30, 14); empty = unknown when `allowEmpty`. */
export function TimeField({
  value,
  onChange,
  allowEmpty,
  className,
  ...rest
}: {
  value: string | null
  onChange: (time: string | null) => void
  allowEmpty?: boolean
  className?: string
  'aria-label'?: string
  'data-testid'?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  // Escape: the blur it causes runs with this render's draft – it must not save it.
  const cancelled = useRef(false)
  const read = (t: string) => (t.trim() === '' ? (allowEmpty ? null : undefined) : (parseClockInput(t) ?? undefined))
  const invalid = draft != null && read(draft) === undefined
  return (
    <input
      data-field="time"
      className={cx('input num', className)}
      spellCheck={false}
      placeholder={allowEmpty ? '—:—' : 'GG:MM'}
      value={draft ?? value ?? ''}
      aria-invalid={invalid}
      aria-label={rest['aria-label']}
      data-testid={rest['data-testid']}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setDraft(e.currentTarget.value)}
      onBlur={() => {
        if (draft != null && !cancelled.current) {
          const v = read(draft)
          if (v === undefined) toast('Nieprawidłowa godzina – zostaje poprzednia.', 'error')
          else if (v !== value) onChange(v)
        }
        cancelled.current = false
        setDraft(null)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape' && draft != null) {
          e.stopPropagation()
          cancelled.current = true
          setDraft(null)
          e.currentTarget.blur()
        }
      }}
    />
  )
}
