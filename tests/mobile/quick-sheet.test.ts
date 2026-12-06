// U-1 (review of 1.24.0, T620): the quick entry's keys and toasts are its own only while it is in sight – the phone's
// sheet open, or a computer's window (no sheet). The keys themselves: `tests/e2e-mobile/phone-quick-keys.spec.ts`.
import { describe, expect, it } from 'vitest'
import { QUICK_SHEET, quickHidden } from '../../src/renderer/features/quick/sheet'

/** A document with the phone's sheet (its `data-open`), or none – a computer's quick window. */
const doc = (sheet: { open: boolean } | null): Pick<Document, 'querySelector'> => ({
  querySelector: ((selector: string) => {
    expect(selector).toBe(QUICK_SHEET)
    return sheet && ({ hasAttribute: (name: string) => name === 'data-open' && sheet.open } as unknown as Element)
  }) as Document['querySelector']
})

describe('quickHidden (U-1)', () => {
  it('the phone, the sheet closed with „×” (its draft kept): hidden – its Enter, Esc and Alt+P / Alt+I are the screens\'', () => {
    expect(quickHidden(doc({ open: false }))).toBe(true)
  })

  it('the phone, the sheet open: its own keys', () => {
    expect(quickHidden(doc({ open: true }))).toBe(false)
  })

  it('a computer: no sheet – the quick entry is a window of its own, always its keys', () => {
    expect(quickHidden(doc(null))).toBe(false)
  })

  it('the selector is the sheet of the phone\'s shell', () => {
    expect(QUICK_SHEET).toBe('[data-testid="phone-quick-sheet"]')
  })
})
