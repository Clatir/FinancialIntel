// adapted from ICTTJ src/renderer/components/Toasts.tsx @ 84a8339
import { closeToast, pauseToast, resumeToast, useUi, type Toast } from '../store/ui'
import { useOneClick } from '../lib/oneClick'
import { cx } from './ui'

/** A click in the toast's text closes it (UX-10) – not when the text is being selected to copy it. */
function closeUnlessSelecting(id: number): void {
  if (window.getSelection()?.toString()) return
  closeToast(id)
}

export function Toasts() {
  const toasts = useUi((s) => s.toasts)
  const once = useOneClick(TOAST_CLICKS)
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-[60] flex flex-col items-end gap-2" data-toasts="">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          // The mouse over a toast stops its time (UX-10): a long message can be read to the end.
          onMouseEnter={() => pauseToast(t.id)}
          onMouseLeave={() => resumeToast(t.id)}
          onClick={(e) => once(e, () => closeUnlessSelecting(t.id))}
          data-testid="toast"
          data-kind={t.kind}
          className={cx(
            'pointer-events-auto max-w-[460px] animate-slide-up cursor-pointer rounded-lg border bg-raised px-3.5 py-2 text-[13px] [overflow-wrap:anywhere]',
            t.kind === 'error' ? 'border-down text-fg-strong' : t.kind === 'success' ? 'border-accent text-fg-strong' : 'border-line-strong text-fg'
          )}
        >
          {t.kind === 'error' && <span className="mr-2 font-semibold text-down">Błąd</span>}
          {t.text}
          {t.action && (
            <span className="inline-block whitespace-nowrap">
              {t.also && <ToastButton id={t.id} action={t.also} testId="toast-also" />}
              <ToastButton id={t.id} action={t.action} testId="toast-action" />
            </span>
          )}
        </div>
      ))}
    </div>
  )
}

/** A toast answered goes and the next one takes its place (after „Cofnij” of a new entry – „Usunięto: …” with its own „Cofnij”). */
const TOAST_CLICKS = 'toasts'

function ToastButton({ id, action, testId }: { id: number; action: NonNullable<Toast['action']>; testId: string }) {
  const once = useOneClick(TOAST_CLICKS)
  return (
    <button
      className="ml-3 font-semibold text-accent hover:underline"
      onClick={(e) => {
        e.stopPropagation()
        once(e, () => {
          closeToast(id)
          action.run()
        })
      }}
      data-testid={testId}
    >
      {action.label}
    </button>
  )
}
