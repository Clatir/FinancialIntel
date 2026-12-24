import { useEffect, useId, useRef, useState } from 'react'
import { AnchoredList } from '../../components/AnchoredList'
import { cx } from '../../components/ui'
import type { QuickDraft } from '../../store/quickHost'

type Kind = QuickDraft['kind']
/** More members than this: one „Za: …” with a list – each name needs its room. */
const NAMED = 3

/**
 * What the entry is (W2): „Wydatek”, „Wpływ”, and a purchase financed by a member – „Za: Ola”, „Za: Tata” – chosen at once
 * with whom. A radio group of equal parts across the form; „Za: …” of a bigger household opens the list of its members.
 */
export function KindSwitch({ kind, memberId, members, onChange }: { kind: Kind; memberId: string | null; members: ReadonlyArray<{ id: string; name: string }>; onChange: (kind: Kind, memberId: string | null) => void }) {
  const [open, setOpen] = useState(false)
  const more = useRef<HTMLButtonElement>(null)
  const listId = useId()
  const listed = members.length > NAMED
  const chosen = kind === 'refundable' ? members.find((m) => m.id === memberId) : undefined
  const close = (back: boolean) => {
    setOpen(false)
    if (back) more.current?.focus()
  }
  useEffect(() => {
    if (!open) return
    const list = document.getElementById(listId)
    ;(list?.querySelector<HTMLElement>('[aria-checked="true"]') ?? list?.querySelector<HTMLElement>('[role="menuitemradio"]'))?.focus()
    const away = (e: MouseEvent) => {
      if (e.target instanceof Node && (list?.contains(e.target) || more.current?.contains(e.target))) return
      setOpen(false)
    }
    window.addEventListener('mousedown', away)
    return () => window.removeEventListener('mousedown', away)
  }, [open, listId])
  const part = (active: boolean) =>
    cx(
      'flex min-h-[30px] min-w-0 flex-1 items-center justify-center px-1 text-[13px] transition-colors duration-150 not-first:border-l not-first:border-line-strong focus-visible:-outline-offset-2',
      active ? 'bg-accent-soft font-semibold text-accent' : 'text-muted hover:bg-hover hover:text-fg-strong'
    )
  const radio = (key: string, label: string, active: boolean, choose: () => void) => (
    <button key={key} type="button" role="radio" aria-checked={active} title={label.length > 12 ? label : undefined} className={part(active)} onClick={choose} data-testid={`quick-kind-${key}`}>
      <span className="truncate">{label}</span>
    </button>
  )
  return (
    <div role="radiogroup" aria-label="Rodzaj" className="flex w-full shrink-0 overflow-hidden rounded-lg border border-line-strong" data-testid="quick-kind">
      {radio('expense', 'Wydatek', kind === 'expense', () => onChange('expense', null))}
      {radio('income', 'Wpływ', kind === 'income', () => onChange('income', null))}
      {!listed && members.map((m) => radio(`for-${m.id}`, `Za: ${m.name}`, chosen?.id === m.id, () => onChange('refundable', m.id)))}
      {listed && (
        <button
          ref={more}
          type="button"
          role="radio"
          aria-checked={kind === 'refundable'}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          className={part(kind === 'refundable')}
          onClick={() => setOpen((o) => !o)}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowDown' || open) return
            e.preventDefault()
            setOpen(true)
          }}
          data-testid="quick-kind-for"
        >
          <span className="truncate">Za: {chosen?.name ?? '…'}</span>
        </button>
      )}
      {open && (
        <AnchoredList anchor={more} id={listId} role="menu" minWidth={150} label="Za kogo" testId="quick-kind-list">
          <div
            onKeyDown={(e) => {
              const row = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitemradio"]'))
              const i = row.indexOf(document.activeElement as HTMLElement)
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                row[(i + (e.key === 'ArrowDown' ? 1 : -1) + row.length) % row.length]?.focus()
              } else if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                close(true)
              } else if (e.key === 'Tab') close(true)
            }}
          >
            {members.map((m) => (
              <button
                key={m.id}
                type="button"
                role="menuitemradio"
                aria-checked={chosen?.id === m.id}
                className={cx('flex h-8 w-full items-center px-2 text-left outline-none hover:bg-hover focus:bg-hover', chosen?.id === m.id ? 'font-semibold text-accent' : 'text-fg')}
                onClick={() => {
                  close(false)
                  onChange('refundable', m.id)
                }}
                data-testid={`quick-kind-for-${m.id}`}
              >
                {m.name}
              </button>
            ))}
          </div>
        </AnchoredList>
      )}
    </div>
  )
}
