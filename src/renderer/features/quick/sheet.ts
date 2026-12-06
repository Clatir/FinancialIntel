/**
 * The quick entry on the phone is a sheet over the screens, mounted all the time (`src/mobile/app/Shell.tsx`, `QuickSheet`),
 * with `data-open` while shown. Closed, its draft stays for the next opening (T582) – yet its keys (Enter saves, Esc
 * closes, Alt+P / Alt+I) and the toasts are the screens' then (U-1, T593, T620): an Enter in another screen's field never
 * saves the hidden draft. A computer has no sheet: its quick entry is a window of its own, whose keys are always its own.
 */
export const QUICK_SHEET = '[data-testid="phone-quick-sheet"]'

/** The quick entry out of sight: the phone's sheet closed (never on a computer – no sheet there). */
export function quickHidden(doc: Pick<Document, 'querySelector'>): boolean {
  const sheet = doc.querySelector(QUICK_SHEET)
  return sheet != null && !sheet.hasAttribute('data-open')
}
