import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Review R1 of G4 (1.24.4) on the import's screen: the question „Plik wygląda na już zaimportowany” follows the plan's
// content, not its object (5 – it went at every re-plan); a disabled „Importuj mimo to” and „Odczytaj historię jeszcze
// raz” say why beside them (7, AP-15: a disabled button says why) – as the import's other buttons.
const page = readFileSync(new URL('../../src/renderer/features/import/ImportPage.tsx', import.meta.url), 'utf8')

/** The source of a component of the page: from its `function` to the next top-level one. */
function component(name: string): string {
  const start = page.indexOf(`\nfunction ${name}(`)
  expect(start, name).toBeGreaterThan(0)
  const end = page.slice(start + 1).search(/\n(export )?function /)
  return end < 0 ? page.slice(start) : page.slice(start, start + 1 + end)
}

describe('przegląd R1 5: okno „Plik wygląda na już zaimportowany” po treści planu', () => {
  it('porównanie przez reimportAskFits (planSignature), nigdy obiektu planu', () => {
    const dialog = component('ReimportDialog')
    expect(dialog).toMatch(/reimportAskFits\(ask, plan\)/)
    expect(dialog).not.toMatch(/ask\.plan\s*!==\s*plan/)
  })
})

describe('przegląd R1 7: wyłączone przyciski importu mówią, dlaczego', () => {
  it('„Importuj mimo to”: trwa import albo folder zablokowany – powód obok przycisku', () => {
    const dialog = component('ReimportDialog')
    expect(dialog).toMatch(/useLockedReason\(\)/)
    expect(dialog).toMatch(/busy \? IMPORT_BUSY : locked/)
    expect(dialog).toMatch(/data-testid="import-reimport-why"/)
    expect(dialog).toMatch(/disabled=\{!!why\}/)
  })

  it('„Odczytaj historię jeszcze raz”: trwa import – powód obok przycisku', () => {
    const unread = component('DeletedUnread')
    expect(unread).toMatch(/data-testid="import-deleted-retry-why"/)
    expect(unread).toMatch(/IMPORT_BUSY/)
  })
})
