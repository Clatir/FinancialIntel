/**
 * The quick window's new data of the same opening keeps its day (D142, review R2 of w3 – `keptDay`): the answer to
 * „Zapisz i następny” and the folder's change – both places, never the bare data (its fresh drafts would be of today, at
 * the night's hour). The window's handlers are not run in node: their sources are read.
 */
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

it('odpowiedź na „Zapisz i następny” i zmiana folderu – dane przez `keptDay` (dzień otwarcia zostaje)', () => {
  const src = readFileSync('src/renderer/features/quick/QuickApp.tsx', 'utf8')
  expect(src).toContain('if (r.data) setData((x) => keptDay(x, r.data!))')
  expect(src).toContain('setData((x) => keptDay(x, fresh))')
  expect(src).not.toMatch(/setData\(r\.data\)/)
})
