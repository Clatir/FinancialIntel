/**
 * The parts of the screen fixes of 21.12.2026 (`dryf-screens-fixes.test.ts`) that only the sources show here: the side
 * menu is not exported and the „Układ” panel is drawn only when open (its geometry: tests/e2e/layout-menu.spec.ts).
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const source = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')

describe('źródła ekranów', () => {
  it('licznik przy „Synchronizacja” w menu bocznym liczy to samo co baner', () => {
    expect(source('src/renderer/app/App.tsx')).toContain('s.conflicts.length + fileErrorCount(s.problems)')
  })

  it('menu „Układ” przewija się w oknie zamiast wychodzić pod jego krawędź', () => {
    expect(source('src/renderer/features/layout/LayoutMenu.tsx')).toMatch(/className="[^"]*max-h-\[calc\(100vh-\d+px\)\][^"]*overflow-y-auto" data-testid="layout-menu-body"/)
  })
})
