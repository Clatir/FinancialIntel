import { clickTickRow, tickRow, useOperationsUi } from './state'

/** The box of a row (D76): ticked for the bar's changes; Shift / Ctrl on it do what they do on the row (D105). */
export function RowTick({ id, draft = false, getOrder }: { id: string; draft?: boolean; getOrder: () => readonly string[] }) {
  const ticked = useOperationsUi((s) => !!s.ticked[id])
  return (
    <input
      type="checkbox"
      checked={ticked}
      disabled={draft}
      tabIndex={-1}
      onClick={(e) => {
        e.stopPropagation()
        // Shift / Ctrl on the box: exactly what it does on the row – a range from the anchor, one row toggled (D105).
        // The box is controlled by `ticked`: the browser's own toggle is put back to it, `onChange` leaves these clicks alone.
        if (e.shiftKey || e.ctrlKey || e.metaKey) clickTickRow(getOrder(), id, { shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey })
      }}
      onChange={(e) => {
        const mods = e.nativeEvent as MouseEvent
        if (mods.shiftKey || mods.ctrlKey || mods.metaKey) return
        tickRow(id, e.currentTarget.checked)
      }}
      aria-label="Zaznacz operację"
      data-testid="operation-tick"
    />
  )
}
