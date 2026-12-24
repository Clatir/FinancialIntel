import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { AnchoredList } from './AnchoredList'

export interface MenuItem {
  label: string
  /** The tooltip: what it does beyond its name. */
  hint?: string
  testId: string
  disabled?: boolean
  run: (e: MouseEvent) => void
}

/** The items the arrows go through. */
const ITEMS = '[role="menuitem"]:not(:disabled)'

/**
 * A button with a small menu under it: the first item has the focus once it is open; arrows move, Esc closes and gives
 * the focus back to the button, a click away closes. The button's looks and words are the caller's (`children`).
 */
export function MenuButton({
  items,
  testId,
  label,
  name,
  title,
  minWidth = 190,
  className,
  children
}: {
  items: readonly MenuItem[]
  /** The button's; the list's is `<testId>-list`. */
  testId: string
  /** The list's name for a screen reader. */
  label: string
  /** The button's name, when its face is a sign only. */
  name?: string
  title?: string
  minWidth?: number
  className: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const listId = useId()
  const close = (back: boolean) => {
    setOpen(false)
    if (back) button.current?.focus()
  }
  useEffect(() => {
    if (!open) return
    const list = document.getElementById(listId)
    list?.querySelector<HTMLElement>(ITEMS)?.focus()
    const away = (e: globalThis.MouseEvent) => {
      if (e.target instanceof Node && (list?.contains(e.target) || button.current?.contains(e.target))) return
      setOpen(false)
    }
    window.addEventListener('mousedown', away)
    return () => window.removeEventListener('mousedown', away)
  }, [open, listId])
  return (
    <>
      <button
        ref={button}
        type="button"
        className={className}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={name}
        title={title}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault()
            setOpen(true)
          } else if (e.key === 'Escape' && open) {
            e.preventDefault()
            e.stopPropagation()
            close(true)
          }
        }}
        data-testid={testId}
      >
        {children}
      </button>
      {open && (
        <AnchoredList anchor={button} id={listId} role="menu" minWidth={minWidth} label={label} testId={`${testId}-list`}>
          <div
            onKeyDown={(e) => {
              const row = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(ITEMS))
              const i = row.indexOf(document.activeElement as HTMLElement)
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                // The list of operations behind keeps its arrows for itself.
                e.preventDefault()
                e.stopPropagation()
                row[(i + (e.key === 'ArrowDown' ? 1 : -1) + row.length) % row.length]?.focus()
              } else if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                close(true)
              } else if (e.key === 'Tab') {
                // Tab leaves the menu like any other: it closes, the focus is back on the button (not lost with the
                // unmounted item) and the browser goes on from there – to the next field, or the previous with Shift.
                close(true)
              }
            }}
          >
            {items.map((it) => (
              <button
                key={it.testId}
                type="button"
                role="menuitem"
                title={it.hint}
                disabled={it.disabled}
                className="flex min-h-8 w-full items-center px-2 text-left text-fg outline-none hover:bg-hover focus:bg-hover disabled:text-dim"
                onClick={(e) => {
                  close(false)
                  it.run(e)
                }}
                data-testid={it.testId}
              >
                {it.label}
              </button>
            ))}
          </div>
        </AnchoredList>
      )}
    </>
  )
}
