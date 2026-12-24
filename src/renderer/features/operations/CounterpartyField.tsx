import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { AnchoredList } from '../../components/AnchoredList'
import { cx, LimitHint, useTextDraftState } from '../../components/ui'
import { suggestCounterparties } from './pick'

/** A counterparty of the history with what picking it may bring along (`categoryId`: the category last used with it). */
export interface CounterpartySuggestion {
  name: string
  categoryId?: string | null
}

/**
 * The counterparty field with suggestions from the history (Z7, UX-72): the most used names holding the fragment typed
 * (at most 8) – a typo does not make a new „brand”. Arrow down / up highlight, Enter takes the highlighted one; with none
 * highlighted Enter is the field's own (the window saves as it does for any text field). Esc closes the list, a second Esc
 * is the field's own.
 *
 * `commit` – a record's field: the typing is a draft applied on leaving (as `TextField`). `onPick` takes the chosen
 * suggestion (the name and what comes with it); without it the name goes through `onChange`.
 *
 * `complete` (the quick entry of a computer, W2) – the whole name a few letters typed begin: it is the value at once, its
 * rest marked – typing on replaces it, Backspace takes it off, leaving the field or Enter keeps it. Only behind a letter
 * just typed at the end; the list waits for an arrow then.
 */
export function CounterpartyField({
  value,
  onChange,
  onPick,
  history,
  commit,
  className,
  placeholder,
  maxLength,
  complete,
  ...rest
}: {
  value: string
  onChange: (v: string) => void
  onPick?: (s: CounterpartySuggestion) => void
  history: readonly CounterpartySuggestion[]
  commit?: boolean
  className?: string
  placeholder?: string
  maxLength?: number
  complete?: (typed: string) => { name: string; from: number } | null
  'aria-label'?: string
  'data-testid'?: string
}) {
  const testId = rest['data-testid']
  const listId = useId()
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  // -1: nothing highlighted – Enter is not the list's.
  const [active, setActive] = useState(-1)
  // The draft of a record's field is the text field's own (`useTextDraft`): applied on leaving, Esc throws it away, the
  // text changed meanwhile on another computer says so.
  const { props: draft, discard } = useTextDraftState(value, onChange, commit, false)
  const text = draft.value
  // The name completed behind the letters `typed`: marked from `from` on. Gone with anything else done in the field.
  const [completed, setCompleted] = useState<{ name: string; from: number; typed: string } | null>(null)
  const marked = completed && completed.name === text ? completed : null
  useLayoutEffect(() => {
    if (completed && input.current?.value === completed.name) input.current.setSelectionRange(completed.from, completed.name.length)
  }, [completed])
  const found = open ? suggestCounterparties(history, marked?.typed ?? text) : []
  const at = (i: number) => `${listId}-${i}`

  useEffect(() => {
    if (open && active >= 0) document.getElementById(at(active))?.scrollIntoView({ block: 'nearest' })
  })

  const pick = (s: CounterpartySuggestion) => {
    discard()
    setCompleted(null)
    setOpen(false)
    setActive(-1)
    if (onPick) onPick(s)
    else onChange(s.name)
  }

  return (
    <>
      <input
        ref={input}
        className={cx('input', marked && 'selection:bg-tint selection:text-muted', className)}
        role="combobox"
        aria-expanded={open && found.length > 0}
        aria-controls={open && found.length > 0 ? listId : undefined}
        aria-activedescendant={open && active >= 0 && found[active] ? at(active) : undefined}
        aria-autocomplete="list"
        aria-label={rest['aria-label']}
        autoComplete="off"
        spellCheck={false}
        maxLength={maxLength}
        placeholder={placeholder}
        value={text}
        data-testid={testId}
        data-completed={marked ? '1' : undefined}
        onChange={(e) => {
          const at = e.currentTarget
          // Behind a completed name: the letters as they were typed, not as the name has them.
          const kept = marked && at.value.startsWith(marked.name.slice(0, marked.from)) ? marked : null
          const typed = kept ? kept.typed + at.value.slice(kept.from) : at.value
          const key = e.nativeEvent as InputEvent
          const next = key.inputType === 'insertText' && key.data?.length === 1 && !key.isComposing && at.selectionEnd === at.value.length ? (complete?.(typed) ?? null) : null
          setCompleted(next && { ...next, typed })
          draft.onChange({ currentTarget: { value: next?.name ?? typed } })
          setOpen(!next)
          setActive(-1)
        }}
        onSelect={() => {
          // The mark moved (an arrow, a click): the name stays as any text.
          const el = input.current
          if (marked && el && (el.selectionStart !== marked.from || el.selectionEnd !== el.value.length)) setCompleted(null)
        }}
        onBlur={() => {
          setOpen(false)
          setActive(-1)
          setCompleted(null)
          draft.onBlur?.()
        }}
        onKeyDown={(e) => {
          if (e.ctrlKey || e.metaKey || e.altKey) return
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            const list = open ? found : suggestCounterparties(history, marked?.typed ?? text)
            if (!list.length) return
            e.preventDefault()
            if (!open) {
              setOpen(true)
              setActive(e.key === 'ArrowDown' ? 0 : list.length - 1)
            } else setActive((i) => (e.key === 'ArrowDown' ? Math.min(list.length - 1, i + 1) : Math.max(0, i - 1)))
          } else if (e.key === 'Enter') {
            const s = open && active >= 0 ? found[active] : undefined
            if (s) {
              e.preventDefault()
              e.stopPropagation()
              pick(s)
            } else draft.onKeyDown?.(e)
          } else if (e.key === 'Escape') {
            if (open && found.length > 0) {
              // Only the list closes; the next Esc is the field's own.
              e.preventDefault()
              e.stopPropagation()
              setOpen(false)
              setActive(-1)
            } else draft.onKeyDown?.(e)
          }
        }}
      />
      {maxLength != null && <LimitHint length={text.length} max={maxLength} />}
      {open && found.length > 0 && (
        <AnchoredList anchor={input} id={listId} minWidth={200} testId={testId ? `${testId}-list` : undefined} label="Kontrahenci z historii">
          {found.map((s, i) => (
            <div
              key={s.name}
              id={at(i)}
              role="option"
              aria-selected={i === active}
              data-name={s.name}
              data-active={i === active ? '1' : undefined}
              data-testid={testId ? `${testId}-option` : undefined}
              className={cx('flex h-8 cursor-pointer items-center truncate px-2', i === active && 'bg-hover')}
              onMouseMove={() => i !== active && setActive(i)}
              onClick={() => pick(s)}
            >
              {s.name}
            </div>
          ))}
        </AnchoredList>
      )}
    </>
  )
}
