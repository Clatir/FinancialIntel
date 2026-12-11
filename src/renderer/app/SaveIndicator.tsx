// adapted from ICTTJ src/renderer/app/SaveIndicator.tsx @ 84a8339
import { useData, flushSaves } from '../store/data'
import { cx } from '../components/ui'

/** The save state at the foot of the side menu (6a: „Zapisano 09:41”). */
export function SaveIndicator() {
  const save = useData((s) => s.save)
  const status = useData((s) => s.status)
  if (status?.readOnly) return <span className="text-[12px] text-warn">tylko odczyt</span>
  if (save.error)
    return (
      <button className="btn h-[24px] border-down/60 px-2 text-[12px] text-down" title={save.error} onClick={() => void flushSaves()} data-testid="save-error">
        błąd zapisu – ponów
      </button>
    )
  const time = save.lastSavedAt ? new Date(save.lastSavedAt).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }) : null
  return (
    <span className={cx('num text-[12px] whitespace-nowrap', save.pending ? 'text-fg' : 'text-muted')} data-testid="save-state">
      {save.pending ? 'Zapisywanie…' : time ? `Zapisano ${time}` : 'Zapis automatyczny'}
    </span>
  )
}
