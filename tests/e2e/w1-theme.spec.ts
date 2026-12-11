// W1 of the look 6a (1.25.0, D114, T742–T743): the mode chosen in Ustawienia → Wygląd i prywatność („Systemowy / Jasny /
// Ciemny”) – `data-theme` on the page at once, the colours of the tokens, config.json of this computer, the windows' mode
// (`nativeTheme.themeSource`) and ground; kept after a reload and a new start, the first frame already in it.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { THEME_TOKENS } from '../../src/shared/theme'
import { launch } from './app'

/** The window's side (evaluated in the page – the tests are typed without the DOM). */
type Win = {
  document: { documentElement: { dataset: Record<string, string | undefined> }; body: unknown }
  getComputedStyle(e: unknown): { backgroundColor: string; color: string }
}

const themeOf = (page: Page) => page.evaluate(() => (globalThis as unknown as Win).document.documentElement.dataset.theme ?? null)
const groundOf = (page: Page) => page.evaluate(() => (globalThis as unknown as Win).getComputedStyle((globalThis as unknown as Win).document.body).backgroundColor)
const prefsOf = async (userData: string) => JSON.parse(await readFile(join(userData, 'config.json'), 'utf8')).prefs ?? {}
const nativeOf = (app: ElectronApplication) =>
  app.evaluate(({ nativeTheme, BrowserWindow }) => ({ source: nativeTheme.themeSource, dark: nativeTheme.shouldUseDarkColors, grounds: BrowserWindow.getAllWindows().map((w) => w.getBackgroundColor().toUpperCase()) }))

/** `#RRGGBB` as the computed style says it. */
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`

/** This computer's config.json before the start (its preferences). */
function machine(prefs: Record<string, unknown>): string {
  const userData = join(mkdtempSync(join(tmpdir(), 'fi-theme-user-')), 'userData')
  mkdirSync(userData, { recursive: true })
  writeFileSync(join(userData, 'config.json'), `${JSON.stringify({ prefs }, null, 2)}\n`)
  return userData
}

test('tryb jasny i ciemny (D114): wybór w Ustawieniach zmienia okno od razu, zostaje po przeładowaniu; „Systemowy” według systemu', async () => {
  const { app, page, userData, errors } = await launch()
  try {
    // Playwright emulates „light” for the page by default: off – the page's system mode is the window's (`nativeTheme`).
    await page.emulateMedia({ colorScheme: null })
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    // The default: „Systemowy” – the system's mode.
    const start = await nativeOf(app)
    expect(start.source).toBe('system')
    await expect.poll(() => themeOf(page)).toBe(start.dark ? 'dark' : 'light')

    await page.keyboard.press('Control+,')
    await page.getByTestId('settings-tab-view').click()
    const choice = page.getByTestId('settings-theme')
    await expect(choice.getByRole('radio', { name: 'Systemowy' })).toHaveAttribute('aria-checked', 'true')

    await choice.getByRole('radio', { name: 'Ciemny' }).click()
    await expect.poll(() => themeOf(page)).toBe('dark')
    await expect.poll(() => groundOf(page)).toBe(rgb(THEME_TOKENS.dark.bg))
    await expect.poll(async () => (await prefsOf(userData)).theme).toBe('dark')
    await expect.poll(() => nativeOf(app)).toMatchObject({ source: 'dark', dark: true })
    expect((await nativeOf(app)).grounds).toContain(THEME_TOKENS.dark.bg.toUpperCase())

    // A reload: the same mode – the preferences come from config.json, the window's mode before them is the chosen one.
    await page.reload()
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await expect.poll(() => themeOf(page)).toBe('dark')
    await page.keyboard.press('Control+,')
    await page.getByTestId('settings-tab-view').click()
    await expect(page.getByTestId('settings-theme').getByRole('radio', { name: 'Ciemny' })).toHaveAttribute('aria-checked', 'true')

    await page.getByTestId('settings-theme').getByRole('radio', { name: 'Jasny' }).click()
    await expect.poll(() => themeOf(page)).toBe('light')
    await expect.poll(() => groundOf(page)).toBe(rgb(THEME_TOKENS.light.bg))
    await expect.poll(async () => (await prefsOf(userData)).theme).toBe('light')
    await expect.poll(() => nativeOf(app)).toMatchObject({ source: 'light', dark: false })

    // Back to the system's: whatever it is here.
    await page.getByTestId('settings-theme').getByRole('radio', { name: 'Systemowy' }).click()
    await expect.poll(async () => (await prefsOf(userData)).theme).toBe('system')
    const system = await nativeOf(app)
    expect(system.source).toBe('system')
    await expect.poll(() => themeOf(page)).toBe(system.dark ? 'dark' : 'light')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('tryb z config.json przy starcie (D114): okno od pierwszej klatki w wybranym trybie – tło okna, atrybut, szybki wpis', async () => {
  const { app, page, errors } = await launch({ userData: machine({ theme: 'dark' }) })
  try {
    // The window's ground was the dark one when it was made (its colour before the page paints).
    expect((await nativeOf(app)).grounds[0]).toBe(THEME_TOKENS.dark.bg.toUpperCase())
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    expect(await themeOf(page)).toBe('dark')
    expect(await groundOf(page)).toBe(rgb(THEME_TOKENS.dark.bg))
    // The page's „system” mode is the chosen one (themeSource set before the window): `installLook` before the
    // preferences come – the first frame – resolves „Systemowy” to it already. (Without Playwright's emulated „light”.)
    await page.emulateMedia({ colorScheme: null })
    expect(await page.evaluate(() => (globalThis as unknown as { matchMedia(q: string): { matches: boolean } }).matchMedia('(prefers-color-scheme: dark)').matches)).toBe(true)
    // The quick entry in the same mode, its ground the panel's.
    await page.evaluate(() => (globalThis as unknown as { fi: { quickOpen(): Promise<void> } }).fi.quickOpen())
    await expect.poll(() => app.windows().some((w) => w.url().includes('quick=1'))).toBe(true)
    const quick = app.windows().find((w) => w.url().includes('quick=1'))!
    await expect.poll(() => themeOf(quick)).toBe('dark')
    expect((await nativeOf(app)).grounds).toContain(THEME_TOKENS.dark.panel.toUpperCase())
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
