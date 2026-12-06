// G6-2 (review 1.24.0, R2-4 – T707): the computer's window and the phone's shell draw every global part outside the screen's
// boundary inside its own `WindowBoundary` with its guard (`windowGuards.ts`; the boundary itself – `g6-2-window-boundary-store.test.ts`).
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('R2-4: granice błędów globalnych okien (T707)', () => {
  it('komputer i telefon rysują każde globalne okno w granicy błędów ze swoim zamknięciem', () => {
    const app = readFileSync(resolve(__dirname, '../../src/renderer/app/App.tsx'), 'utf8')
    const shell = readFileSync(resolve(__dirname, '../../src/mobile/app/Shell.tsx'), 'utf8')
    const inside = (source: string, guardKey: string, element: string) =>
      new RegExp(String.raw`<WindowBoundary \{\.\.\.WINDOW_GUARDS\.${guardKey}\}[^>]*>\s*<${element}\b`).test(source)
    const computer: Array<[string, string]> = [
      ['pageBar', 'PageBar'],
      ['banners', 'Banners'],
      ['palette', 'CommandPalette'],
      ['docking', 'DockingDialog'],
      ['celebration', 'GameCelebrations'],
      ['freeze', 'FreezeQuestion'],
      ['tray', 'TrayStatus'],
      ['detached', 'BridgeDetachHost'],
      ['shortcuts', 'ShortcutsHelp'],
      ['remote', 'RemoteChangesDialog'],
      ['guard', 'GuardDialog'],
      ['toasts', 'Toasts']
    ]
    for (const [key, element] of computer) expect(inside(app, key, element), `${element} w App.tsx`).toBe(true)
    for (const [key, element] of [['remote', 'RemoteChangesDialog'], ['guard', 'GuardDialog'], ['docking', 'DockingDialog'], ['toasts', 'Toasts']] as const) {
      expect(inside(shell, key, element), `${element} w Shell.tsx`).toBe(true)
    }
  })

  it('R3 G6: porzucone pytanie „Zmienić operację?” wraca przy zmianie ekranu (nowe pytania nie czekają niewidoczne)', () => {
    const app = readFileSync(resolve(__dirname, '../../src/renderer/app/App.tsx'), 'utf8')
    const shell = readFileSync(resolve(__dirname, '../../src/mobile/app/Shell.tsx'), 'utf8')
    expect(app).toMatch(/WINDOW_GUARDS\.guard\} resetKey=\{route\.page\}/)
    expect(shell).toMatch(/WINDOW_GUARDS\.guard\} resetKey=\{tab\}/)
    const boundary = readFileSync(resolve(__dirname, '../../src/renderer/app/WindowBoundary.tsx'), 'utf8')
    expect(boundary).toMatch(/untilScreen \? 'zmiany ekranu'/)
    expect(boundary).toMatch(/windowGiveUpText\(this\.props, error, this\.props\.resetKey !== undefined\)/)
  })
})
