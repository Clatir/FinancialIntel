// adapted from ICTTJ src/renderer/components/ui.tsx @ 84a8339
import { Children, forwardRef, useContext, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { parseNumberInput } from '../lib/format'
import { toast } from '../store/ui'
import { CompactContext } from './compact'

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

export { Panel, usePanelFill, DetachedContext, CompactContext } from './Panel'

export function Field({
  label,
  children,
  hint,
  className,
  labelWidth = 104,
  wrapLabel = false
}: {
  label: ReactNode
  children: ReactNode
  hint?: ReactNode
  className?: string
  /** Width of the label column in px. */
  labelWidth?: number
  /** A long label wraps (top-aligned) instead of being cut with "…". */
  wrapLabel?: boolean
}) {
  // The phone: the label over its control, whole (no label column to cut it).
  if (useContext(CompactContext))
    return (
      <div className={cx('flex min-w-0 flex-col gap-1', className)}>
        <span className="text-[12px] leading-snug text-muted">{label}</span>
        <div className="min-w-0">{children}</div>
        {hint && <div className="text-[11.5px] leading-snug text-muted">{hint}</div>}
      </div>
    )
  return (
    <div className={cx('grid items-center gap-x-2 gap-y-0.5', className)} data-field-row="" style={{ gridTemplateColumns: `${labelWidth}px minmax(0,1fr)` }}>
      <span className={cx('text-[11.5px] text-muted', wrapLabel ? 'self-start pt-1 leading-snug break-words' : 'truncate')}>{label}</span>
      <div className="min-w-0">{children}</div>
      {hint && <div className="col-start-2 text-[11px] text-muted">{hint}</div>}
    </div>
  )
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>
}

interface NumberFieldProps {
  value: number | null
  onChange: (v: number | null) => void
  decimals?: number
  /** ArrowUp/ArrowDown step (Shift = x10). */
  step?: number
  placeholder?: string
  className?: string
  readOnly?: boolean
  id?: string
  autoFocus?: boolean
  /** A parsed number this returns false for is refused like unparsable text (error border, state unchanged). */
  isValid?: (v: number | null) => boolean
  /** Show negatives with U+2212 (typing accepts both minus signs anyway). */
  typographicMinus?: boolean
  /**
   * Save only when leaving the field or on Enter: an intermediate value ("8" on the way to "80") is
   * never saved; a refused one goes back to the saved value and `onReject` says why.
   */
  commitOnBlur?: boolean
  onReject?: (v: number | null) => void
  /** The accepted numbers, for the message of a refused one (AP-15): „Dozwolone: od 1 do 24 – zostaje poprzednia.” */
  range?: readonly [number, number]
  /**
   * The value typed and not saved yet (`commitOnBlur` – a preview of what it would do, AP-17): the number the field
   * would take, null for one it would refuse – and null once the field is left.
   */
  onDraft?: (v: number | null) => void
  'aria-label'?: string
  'data-testid'?: string
}

/** Why a number was refused and what stays (AP-15): nothing a field gives back is left unsaid. */
export function refusal(parsed: number | null | undefined, decimals: number | undefined, range?: readonly [number, number]): string {
  if (parsed === undefined) return 'To nie jest liczba – zostaje poprzednia.'
  if (parsed === null) return 'Pole nie może być puste – zostaje poprzednia.'
  if (decimals === 0 && !Number.isInteger(parsed)) return 'Tu tylko liczby całkowite – zostaje poprzednia.'
  return range ? `Dozwolone: od ${range[0]} do ${range[1]} – zostaje poprzednia.` : 'Wartość spoza dozwolonego zakresu – zostaje poprzednia.'
}

/** Places of a step like 0.25 or 0.01 (at most 10). */
const stepPlaces = (step: number) => Math.min(10, (String(step).split('.')[1] ?? '').length)

export const NumberField = forwardRef<HTMLInputElement, NumberFieldProps>(function NumberField(
  { value, onChange, decimals, step, placeholder, className, readOnly, id, autoFocus, isValid, typographicMinus, commitOnBlur, onReject, range, onDraft, ...aria },
  ref
) {
  const [draft, setDraft] = useState<string | null>(null)
  // Escape: the blur it causes runs with this render's draft – it must not save it. The value the field had when it got
  // the focus: a field saving at every valid key goes back to it.
  const cancelled = useRef(false)
  const atFocus = useRef<number | null>(null)
  // The typed text already handled by Enter: a blur before the next render (Ctrl+Enter, the quick entry) says nothing twice.
  const handled = useRef(false)
  // A decimal comma, as the app writes numbers everywhere (AP-23): „1,0”, never „1.0” (the field reads both).
  const formatted = value == null ? '' : (decimals != null ? value.toFixed(decimals) : String(value)).replace('.', ',')
  const shown = draft ?? (typographicMinus ? formatted.replace('-', '\u2212') : formatted)
  // A field of whole numbers (decimals 0 – B26) never takes a fraction: 2,5 raty would save as a schedule losing a part.
  const fits = (v: number | null) => v == null || decimals !== 0 || Number.isInteger(v)
  const accepts = (t: string) => {
    const parsed = parseNumberInput(t)
    return parsed !== undefined && fits(parsed) && (!isValid || isValid(parsed))
  }
  const invalid = draft != null && !accepts(draft)
  // What leaving the field does with a typed text – on blur and on Enter alike (AP-15: a refused one is never dropped
  // without a word). adapted from ICTTJ src/renderer/components/ui.tsx @ 6ea6b36
  const leave = () => {
    if (draft == null || readOnly || cancelled.current || handled.current) return
    handled.current = true
    const parsed = parseNumberInput(draft)
    if (parsed !== undefined && fits(parsed) && (!isValid || isValid(parsed))) {
      if (commitOnBlur && parsed !== value) onChange(parsed)
    } else if (onReject) onReject(parsed ?? null)
    else toast(refusal(parsed, decimals, range), 'error', 6000)
  }
  return (
    <input
      ref={ref}
      id={id}
      autoFocus={autoFocus}
      data-field={decimals === 0 ? 'whole' : 'number'}
      className={cx('input num text-right', className)}
      inputMode="decimal"
      spellCheck={false}
      value={shown}
      placeholder={placeholder}
      readOnly={readOnly}
      aria-invalid={invalid}
      aria-label={aria['aria-label']}
      data-testid={aria['data-testid']}
      onFocus={(e) => {
        atFocus.current = value
        e.currentTarget.select()
      }}
      onChange={(e) => {
        const t = e.currentTarget.value
        handled.current = false
        setDraft(t)
        const parsed = parseNumberInput(t)
        const ok = parsed !== undefined && fits(parsed) && (!isValid || isValid(parsed))
        if (commitOnBlur) return onDraft?.(ok ? (parsed ?? null) : null)
        if (ok) onChange(parsed ?? null)
      }}
      onBlur={() => {
        leave()
        cancelled.current = false
        setDraft(null)
        onDraft?.(null)
      }}
      onKeyDown={(e) => {
        // Esc takes the typing back (AP-15, AF-38): nothing is saved, a field saving at every key returns to what it had.
        if (e.key === 'Escape' && draft != null && !readOnly) {
          e.stopPropagation()
          cancelled.current = true
          if (!commitOnBlur && atFocus.current !== value) onChange(atFocus.current)
          setDraft(null)
          onDraft?.(null)
          e.currentTarget.blur()
          return
        }
        if (readOnly || !step || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) {
          if (e.key === 'Enter') {
            if (commitOnBlur) e.currentTarget.blur()
            else {
              leave()
              setDraft(null)
            }
          }
          return
        }
        e.preventDefault()
        const delta = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)
        const raw = (value ?? 0) + delta
        // Clean numbers after repeated steps (0.1 + 0.2). Never fewer places than the step has: a value shown as
        // "0.1" stepped by 0.01 must become 0.11, not round back to 0.1.
        const next = decimals != null ? Number(raw.toFixed(Math.max(decimals, stepPlaces(step)))) : Number(raw.toFixed(10))
        if (isValid && !isValid(next)) return
        onChange(next)
        setDraft(null)
      }}
    />
  )
})

/**
 * A text kept as a draft while typed (`commit` – a record's field, W2): applied on leaving the field or Enter (Ctrl+Enter
 * in a text area), Esc throws it away – a record is not saved, nor everything counted again, at every key. The text
 * changed meanwhile under the draft (another computer): the typed one wins and says so – the other version is in the
 * record's history (main keeps another computer's version whenever it is overwritten).
 */
function useTextDraft(value: string, onChange: (v: string) => void, commit: boolean | undefined, multiline: boolean) {
  return useTextDraftState(value, onChange, commit, multiline).props
}

/** The props of a text input kept by `useTextDraftState` (`onBlur` / `onKeyDown` only with `commit`). */
export interface TextDraftProps {
  value: string
  onChange: (e: { currentTarget: { value: string } }) => void
  onBlur?: () => void
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => void
}

/**
 * `useTextDraft` with the way to throw the draft away at once (`discard`): a field that takes its value another way (a
 * suggestion picked) must not apply the typed text on leaving – `CounterpartyField`.
 */
export function useTextDraftState(
  value: string,
  onChange: (v: string) => void,
  commit: boolean | undefined,
  multiline: boolean
): { props: TextDraftProps; discard: () => void } {
  const [draft, setDraft] = useState<{ text: string; base: string } | null>(null)
  // Escape: the blur it causes runs with this render's draft – it must not apply it.
  const cancelled = useRef(false)
  if (!commit) return { props: { value, onChange: (e) => onChange(e.currentTarget.value) }, discard: () => undefined }
  return {
    discard: () => setDraft(null),
    props: {
      value: draft?.text ?? value,
      onChange: (e) => {
        const text = e.currentTarget.value
        setDraft((d) => ({ text, base: d?.base ?? value }))
      },
      onBlur: () => {
        if (draft && !cancelled.current && draft.text !== value) {
          onChange(draft.text)
          if (value !== draft.base) toast('Ten tekst zmienił się w międzyczasie na innym komputerze – zapisano Twoją wersję, tamta jest w historii wpisu.', 'info', 8000)
        }
        cancelled.current = false
        setDraft(null)
      },
      onKeyDown: (e) => {
        if (e.key === 'Enter' && (!multiline || e.ctrlKey)) e.currentTarget.blur()
        if (e.key === 'Escape' && draft != null) {
          e.stopPropagation()
          cancelled.current = true
          setDraft(null)
          e.currentTarget.blur()
        }
      }
    }
  }
}

/**
 * The counter of a field with a length limit (AP-15): shown from 80 % of it, and at the limit it says that the rest is cut –
 * a longer text pasted is never shortened without a word.
 */
export function LimitHint({ length, max }: { length: number; max: number }) {
  if (length < Math.ceil(max * 0.8)) return null
  const full = length >= max
  return (
    <span className={cx('num block text-right text-[12px]', full ? 'text-warn' : 'text-dim')} role="status" data-testid="limit-hint" data-full={full}>
      {full ? `Limit ${max} znaków – dalszy tekst jest obcinany` : `${length} / ${max}`}
    </span>
  )
}

export function TextField({
  value,
  onChange,
  placeholder,
  className,
  mono,
  commit,
  ...rest
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  className?: string
  mono?: boolean
  /** Applied on leaving the field (a record's field – W2). */
  commit?: boolean
  maxLength?: number
  'aria-label'?: string
  'data-testid'?: string
}) {
  const text = useTextDraft(value, onChange, commit, false)
  return (
    <>
      <input className={cx('input', mono && 'num', className)} placeholder={placeholder} spellCheck={false} {...text} {...rest} />
      {rest.maxLength != null && <LimitHint length={text.value.length} max={rest.maxLength} />}
    </>
  )
}

export function TextArea({
  value,
  onChange,
  placeholder,
  rows = 3,
  className,
  commit,
  ...rest
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  rows?: number
  className?: string
  /** Applied on leaving the field or Ctrl+Enter (a record's field – W2). */
  commit?: boolean
  /** The record's limit (B74): a longer text pasted is cut – never a record that cannot be written. */
  maxLength?: number
  'aria-label'?: string
  'data-testid'?: string
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const text = useTextDraft(value, onChange, commit, true)
  // Grow with content up to a limit; manual resize still possible.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(260, Math.max(el.scrollHeight + 2, rows * 18 + 12))}px`
  }, [text.value, rows])
  return (
    <>
      <textarea ref={ref} className={cx('input', className)} rows={rows} placeholder={placeholder} spellCheck lang="pl" {...text} {...rest} />
      {rest.maxLength != null && <LimitHint length={text.value.length} max={rest.maxLength} />}
    </>
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
  size = 'md',
  ...rest
}: {
  value: T | null
  options: Array<{ value: T; label: ReactNode; title?: string; className?: string; disabled?: boolean }>
  onChange: (v: T) => void
  className?: string
  size?: 'sm' | 'md'
  'aria-label'?: string
  'data-testid'?: string
}) {
  const isFull = className?.includes('w-full')
  return (
    <div
      role="radiogroup"
      aria-label={rest['aria-label']}
      data-testid={rest['data-testid']}
      className={cx('overflow-hidden rounded-lg border border-line-strong', isFull ? 'flex w-full' : 'inline-flex', className)}
    >
      {options.map((o, i) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.title}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={cx(
              'px-2.5 transition-colors duration-150 flex items-center justify-center text-center',
              isFull && 'flex-1',
              size === 'sm' ? 'min-h-[24px] py-1 text-[12px] leading-tight' : 'min-h-[30px] py-1 text-[13px] leading-tight',
              i > 0 && 'border-l border-line-strong',
              active
                ? (o.className ?? 'bg-accent-soft text-accent')
                : o.disabled
                  ? 'cursor-not-allowed text-dim'
                  : 'text-muted hover:bg-hover hover:text-fg-strong'
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function Chips({
  items,
  selected,
  onToggle,
  empty
}: {
  items: Array<{ id: string; name: string }>
  selected: string[]
  onToggle: (id: string) => void
  empty?: ReactNode
}) {
  if (items.length === 0) return <span className="text-[11.5px] text-dim">{empty ?? 'Brak pozycji w słowniku'}</span>
  return (
    <div className="flex flex-wrap gap-1">
      {items.map((it) => (
        <button key={it.id} type="button" className="chip" aria-pressed={selected.includes(it.id)} onClick={() => onToggle(it.id)}>
          {it.name}
        </button>
      ))}
    </div>
  )
}

/**
 * A short mark. It never breaks a line (T905): too little room cuts it sideways with „…”, the whole text in its hint.
 * `wrap` – a badge that is a sentence to be read whole, broken onto more lines instead.
 */
export function Badge({ children, tone = 'default', title, wrap, ...rest }: { children: ReactNode; tone?: 'default' | 'accent' | 'up' | 'down' | 'warn'; title?: string; wrap?: boolean; 'data-testid'?: string }) {
  const tones = {
    default: 'border-line-strong text-muted',
    accent: 'border-accent/50 text-accent',
    up: 'border-up/40 text-up',
    down: 'border-down/40 text-down',
    warn: 'border-warn/50 text-warn'
  }
  // The whole text of a mark made of words and figures – its hint when it is cut.
  const parts = Children.toArray(children)
  const text = parts.every((c) => typeof c === 'string' || typeof c === 'number') ? parts.join('') : undefined
  return (
    <span
      title={title ?? (wrap ? undefined : text)}
      data-testid={rest['data-testid']}
      className={cx('inline-flex min-w-0 max-w-full items-center rounded-md border px-1.5 text-[12px]', wrap ? 'min-h-[20px]' : 'h-[20px] whitespace-nowrap', tones[tone])}
    >
      {wrap ? children : <span className="min-w-0 truncate">{children}</span>}
    </span>
  )
}

/** A long list shown a page at a time (W17, W25): „pokaż kolejne” while some are left. */
export function ShowMore({ shown, total, page, onMore, testId }: { shown: number; total: number; page: number; onMore: () => void; testId: string }) {
  if (shown >= total) return null
  return (
    <button type="button" className="self-start text-[11px] text-accent hover:underline" onClick={onMore} data-testid={testId}>
      pokaż kolejne ({Math.min(page, total - shown)} z {total - shown})
    </button>
  )
}

export function Stat({ label, value, className, valueClassName }: { label: ReactNode; value: ReactNode; className?: string; valueClassName?: string }) {
  return (
    <div className={cx('flex min-w-0 flex-col gap-0.5', className)}>
      <span className="label truncate text-[13px]">{label}</span>
      <span className={cx('num text-[16px] font-semibold text-fg-strong', valueClassName)}>{value}</span>
    </div>
  )
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled,
  ...rest
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: ReactNode
  disabled?: boolean
  'data-testid'?: string
}) {
  return (
    <label className={cx('inline-flex cursor-default items-center gap-2', disabled && 'opacity-40')} data-testid={rest['data-testid']}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative h-[16px] w-[28px] border transition-colors duration-150',
          checked ? 'border-accent bg-accent-soft' : 'border-line-strong bg-bg'
        )}
      >
        <span
          className={cx(
            'absolute top-[2px] h-[10px] w-[10px] transition-all duration-150',
            checked ? 'left-[14px] bg-accent' : 'left-[2px] bg-muted'
          )}
        />
      </button>
      <span>{label}</span>
    </label>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="flex h-full items-center justify-center p-6 text-center text-muted">{children}</div>
}

/**
 * Three-letter currency code. Edited as a draft and applied on blur/Enter: applying every keystroke
 * would reject the intermediate one- and two-letter states and snap the field back.
 */
export function CurrencyInput({
  value,
  onChange,
  className,
  allowEmpty,
  placeholder,
  ...rest
}: {
  value: string
  onChange: (v: string) => void
  className?: string
  /** An emptied field applies '' (e.g. "account currency"). */
  allowEmpty?: boolean
  placeholder?: string
  'aria-label'?: string
  'data-testid'?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const valid = (t: string) => /^[A-Z]{3}$/.test(t) || (!!allowEmpty && t === '')
  return (
    <input
      className={cx('input num', className)}
      value={draft ?? value}
      placeholder={placeholder}
      spellCheck={false}
      aria-label={rest['aria-label']}
      data-testid={rest['data-testid']}
      aria-invalid={draft != null && !valid(draft)}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setDraft(e.currentTarget.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3))}
      onBlur={() => {
        if (draft != null && valid(draft) && draft !== value) onChange(draft)
        setDraft(null)
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  )
}

/**
 * A name edited as a draft and applied on blur/Enter: it can be cleared and retyped, an empty name keeps
 * the old one and `validate` can refuse a name (e.g. a duplicate) with a message.
 */
export const NameInput = forwardRef<
  HTMLInputElement,
  {
    value: string
    onChange: (v: string) => void
    validate?: (v: string) => string | null
    /** Shown when the field is left empty (the old name stays); without it an empty name is ignored silently. */
    emptyMessage?: string
    className?: string
    maxLength?: number
    placeholder?: string
    'aria-label'?: string
    'data-testid'?: string
  }
>(function NameInput({ value, onChange, validate, emptyMessage, className, maxLength, placeholder, ...rest }, ref) {
  const [draft, setDraft] = useState<string | null>(null)
  // Escape: the blur it causes runs with this render's draft – it must not apply it (B24).
  const cancelled = useRef(false)
  const apply = () => {
    const next = draft?.trim()
    setDraft(null)
    if (cancelled.current) {
      cancelled.current = false
      return
    }
    if (draft != null && !next && emptyMessage) return toast(emptyMessage, 'error')
    if (!next || next === value) return
    const problem = validate?.(next) ?? null
    if (problem) return toast(problem, 'error')
    onChange(next)
  }
  return (
    <>
      <input
        ref={ref}
        className={cx('input', className)}
        value={draft ?? value}
        spellCheck={false}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-label={rest['aria-label']}
        data-testid={rest['data-testid']}
        onChange={(e) => setDraft(e.currentTarget.value)}
        onBlur={apply}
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
      {maxLength != null && <LimitHint length={(draft ?? value).length} max={maxLength} />}
    </>
  )
})

/** One cell of a result grid (label, value, optional caption); borders fit a two-column grid by default. */
export function Cell({
  label,
  value,
  sub,
  testId,
  className,
  valueClassName
}: {
  label: ReactNode
  value: ReactNode
  sub?: ReactNode
  testId?: string
  className?: string
  valueClassName?: string
}) {
  return (
    <div
      className={cx(
        'flex min-w-0 flex-col gap-0.5 px-2 py-1.5',
        className ?? 'border-r border-b border-line [&:nth-child(2n)]:border-r-0 [&:nth-last-child(-n+2)]:border-b-0'
      )}
    >
      <span className="label truncate">{label}</span>
      <span className={cx('num text-[13px] text-fg-strong', valueClassName)} data-testid={testId}>
        {value}
      </span>
      {sub != null && sub !== false && <span className="text-[11px] text-muted">{sub}</span>}
    </div>
  )
}
