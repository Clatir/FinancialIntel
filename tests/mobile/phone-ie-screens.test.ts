// The phone's command screens (iE): the budget's start is the computer's (IP21) and the phone says so; the phone's
// Ustawienia hold the budget's own tabs only (no folder, backups, ICTTJ, import rules, tray, updates).
import * as React from 'react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import { SETTINGS_TABS } from '../../src/renderer/features/settings/settingsNav'

// The renderer reads `window.fi` when its modules load (the phone provides it): an empty one is enough to render a note.
let screens: typeof import('../../src/mobile/app/PhoneScreens')
beforeAll(async () => {
  // The tsx files of the app use the automatic JSX runtime; Vitest's own transform wants `React` in scope.
  ;(globalThis as { React?: unknown }).React = React
  ;(globalThis as { window?: unknown }).window = { fi: {} }
  screens = await import('../../src/mobile/app/PhoneScreens')
})

describe('phone: start of the budget and Ustawienia', () => {
  it('the wizard route says the start is on a computer and offers the way back', () => {
    const html = renderToStaticMarkup(createElement(screens.PhoneStartNote))
    expect(html).toContain('Start budżetu jest na komputerze')
    expect(html).toContain('data-testid="phone-start-back"')
    expect(html).not.toMatch(/dochodzi w kolejnych wersjach/)
  })

  it('Ustawienia on the phone: the budget tabs only', () => {
    expect(screens.PHONE_SETTINGS_TABS.map((t) => t.id)).toEqual(['general', 'accounts', 'categories', 'layers', 'household'])
    // Everything else is a computer's: the folder and the backups, ICTTJ, the import's rules, the tray, the updates.
    const left = SETTINGS_TABS.map((t) => t.id).filter((id) => !screens.PHONE_SETTINGS_TABS.some((t) => t.id === id))
    expect(left.sort()).toEqual(['folder', 'ictj', 'import', 'notify', 'system', 'updates', 'view'])
  })
})
