// adapted from ICTTJ src/renderer/components/Modal.tsx @ 84a8339
import { useContext, useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { IconClose } from './icons'
import { ownsEscape } from './AnchoredList'
import { useFocusTrap } from './trap'
import { CompactContext } from './compact'
import { commitActiveField } from '../store/ui'

/** The dialogs open now, the last on top: Esc closes only that one (a history opened from a dialog – N18). */
const open: object[] = []

/**
 * Centered dialog over a dimmed page; Esc and a click outside close it (unless `onClose` is omitted). Rendered at the
 * page's end: a dialog opened from another one covers the whole window, not only the first one's box.
 */
export function Modal({
  title,
  children,
  onClose,
  width = 760,
  footer,
  testId
}: {
  title: ReactNode
  children: ReactNode
  onClose?: () => void
  width?: number
  footer?: ReactNode
  testId?: string
}) {
  // The latest onClose, while the dialog keeps its place on the stack through re-renders.
  const close = useRef(onClose)
  close.current = onClose
  // The phone (iD): the dialog is a sheet from the bottom, the whole width, „×” at 44 pt; a tap beside it does not close it
  // (a finger near the edge would drop what was being typed); the field being typed in saves before it closes.
  const compact = useContext(CompactContext)
  // The focus inside while it is open, back on the opener after (AP-34, IN.28).
  const box = useRef<HTMLDivElement>(null)
  useFocusTrap(box)
  useEffect(() => {
    const me = {}
    open.push(me)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || open[open.length - 1] !== me || !close.current) return
      // An open list of a field in the dialog (a combobox, a menu) takes this Esc: it closes the list, not the dialog.
      if (ownsEscape(e.target)) return
      e.preventDefault()
      e.stopPropagation()
      close.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      open.splice(open.indexOf(me), 1)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [])
  if (compact)
    return createPortal(
      <div className="phone-sheet fixed inset-0 z-50 flex animate-fade-in items-end justify-center scrim" data-testid={testId}>
        <div ref={box} tabIndex={-1} className="flex max-h-[92%] w-full flex-col border-t border-line-strong bg-panel outline-none" role="dialog" aria-modal>
          <div className="flex min-h-[44px] shrink-0 items-center border-b border-line pl-3">
            <span className="min-w-0 flex-1 break-words py-1 text-[16px] font-semibold text-fg-strong">{title}</span>
            {onClose && (
              <button
                className="flex h-[44px] w-[52px] shrink-0 items-center justify-center text-[22px] leading-none text-muted"
                onClick={() => {
                  commitActiveField()
                  onClose()
                }}
                aria-label="Zamknij"
                data-testid={testId ? `${testId}-close` : 'modal-close'}
              >
                ×
              </button>
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">{children}</div>
          {footer && <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-line px-3 py-2">{footer}</div>}
        </div>
      </div>,
      document.body
    )
  return createPortal(
    <div className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center scrim" onMouseDown={() => onClose?.()} data-testid={testId}>
      <div
        ref={box}
        tabIndex={-1}
        className="flex max-h-[88vh] animate-pop-in flex-col rounded-lg border border-line bg-panel outline-none"
        style={{ width: `min(${width}px, 94vw)` }}
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal
      >
        <div className="flex h-[48px] shrink-0 items-center border-b border-line pr-2 pl-4">
          <span className="flex-1 truncate text-[16px] font-semibold text-fg-strong">{title}</span>
          {onClose && (
            <button className="btn btn-ghost h-[28px] px-1.5 text-muted" onClick={onClose} aria-label="Zamknij">
              <IconClose />
            </button>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex shrink-0 items-center gap-2 border-t border-line px-4 py-3">{footer}</div>}
      </div>
    </div>,
    document.body
  )
}
