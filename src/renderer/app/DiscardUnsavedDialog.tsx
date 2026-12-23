// adapted from ICTTJ src/renderer/app/DiscardUnsavedDialog.tsx @ 29f53ae
import { Modal } from '../components/Modal'
import { answerDiscard, discardText, useDiscardAsk } from '../store/discardAsk'

/** Asked by `switchFolder` when the open folder is gone for good and its changes cannot be written (D148). */
export function DiscardUnsavedDialog() {
  const count = useDiscardAsk((s) => s.count)
  if (count == null) return null
  return (
    <Modal
      title="Niezapisane zmiany"
      width={480}
      onClose={() => answerDiscard(false)}
      testId="discard-dialog"
      footer={
        <>
          <button type="button" className="btn" onClick={() => answerDiscard(false)} data-testid="discard-cancel">
            Anuluj
          </button>
          <button type="button" className="btn btn-accent" onClick={() => answerDiscard(true)} data-testid="discard-confirm">
            Otwórz mimo to
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-1.5 text-[13px]">
        <p className="text-fg-strong" data-testid="discard-text">
          {discardText(count)}
        </p>
        <p className="text-muted">„Anuluj” zostawia zmiany w pamięci aplikacji – zapiszą się same, gdy folder wróci.</p>
      </div>
    </Modal>
  )
}
