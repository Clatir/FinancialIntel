// TEL-4 (T904): on the phone a field's font is 16 px (`phone.css`) – no field may cut its value. Two looks at the fields on
// the screen: the value each one has, and the longest usual value of its kind (`data-field`, set by the field components).
import type { Page } from '@playwright/test'
import { expect } from './page-errors'

/** The longest usual value of each kind of field. */
const SAMPLES: Record<string, string> = { amount: '12 345,67', date: '22.12.2026', month: 'październik 2026', time: '23:59', number: '100,00', whole: '120' }

/** The text fields on the screen (visible, with a value or a kind of their own) whose value is wider than the field. */
export async function cutFields(page: Page): Promise<string[]> {
  return page.evaluate((samples) => {
    const out: string[] = []
    for (const el of document.querySelectorAll<HTMLInputElement>('input')) {
      if (['checkbox', 'radio', 'range', 'file', 'hidden', 'time', 'date'].includes(el.type)) continue
      if (!el.getClientRects().length) continue
      const name = el.getAttribute('data-testid') ?? el.getAttribute('aria-label') ?? el.placeholder
      const check = (kind: string) => {
        if (el.scrollWidth > el.clientWidth + 1) out.push(`${name} (${kind} „${el.value}” ${el.scrollWidth}>${el.clientWidth})`)
      }
      if (el.value) check('wartość')
      // A field wider than its grid track spills under the next column (split lines): no sibling may cover it. A field in a
      // box of its own (`data-field-box` – „reszta” stands in the room its padding leaves) is one with the box.
      const box = el.getBoundingClientRect()
      const cell = el.closest('[data-field-box]') ?? el
      for (const sib of cell.parentElement?.children ?? []) {
        if (sib === cell || !sib.getClientRects().length) continue
        const r = sib.getBoundingClientRect()
        const across = Math.min(box.right, r.right) - Math.max(box.left, r.left)
        const down = Math.min(box.bottom, r.bottom) - Math.max(box.top, r.top)
        if (across > 1 && down > 1) out.push(`${name} (zachodzi na sąsiada o ${Math.round(across)} px)`)
      }
      const sample = samples[el.dataset.field ?? '']
      if (!sample) continue
      const own = el.value
      el.value = sample
      check('wzór')
      el.value = own
    }
    return out
  }, SAMPLES)
}

/** Every field on the screen shows its value whole, and the page does not scroll sideways for it. */
export async function expectFieldsWhole(page: Page, where: string): Promise<void> {
  expect(await cutFields(page), `ucięte pola: ${where}`).toEqual([])
  const over = await page.evaluate(() => {
    const main = document.querySelector<HTMLElement>('[data-testid="phone-shell"] > main')
    return document.documentElement.scrollWidth > window.innerWidth + 1 || (!!main && main.scrollWidth > main.clientWidth + 1)
  })
  expect(over, `strona przewija się w bok: ${where}`).toBe(false)
}
