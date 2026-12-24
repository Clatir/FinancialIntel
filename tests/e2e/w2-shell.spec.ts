// W2 of the look 6a (1.25.0, D116): the window's shell – the side menu (224 px, groups, no subtitles, the save state and the
// foot menu at the bottom) and the head of every screen (title, date, month switcher, search, „Nowa operacja”).
import { expect, test } from '@playwright/test'
import { addMonths, warsawNow } from '../../src/shared/calc/dates'
import { launch } from './app'

test('menu boczne 6a: 224 px, Import pod kreską, bez podtytułów, stan zapisu i menu folderu na dole', async () => {
  const { app, page, errors } = await launch()
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    const menu = page.getByTestId('side-menu')
    expect((await menu.boundingBox())!.width).toBe(224)
    await expect(menu).toContainText('Financial Intel')
    await expect(page.getByTestId('menu-ship-name')).toHaveText('Mój budżet')
    // A row is 32 px; the subtitle and the shortcut are in the tooltip, not in the row.
    const ops = page.getByTestId('nav-operations')
    expect((await ops.boundingBox())!.height).toBe(32)
    await expect(ops).toHaveText('Operacje')
    await expect(ops).toHaveAttribute('title', 'Operacje – wydatki i wpływy (Ctrl+2)')
    // Import: under the line with the side trips, not among the screens.
    const y = async (id: string) => (await page.getByTestId(id).boundingBox())!.y
    expect(await y('nav-import')).toBeGreaterThan(await y('nav-reports'))
    expect(await y('nav-import')).toBeLessThan(await y('nav-inbox'))
    expect(await y('nav-inbox')).toBeLessThan(await y('nav-sync'))
    expect(await y('nav-sync')).toBeLessThan(await y('nav-settings'))
    expect(await y('nav-settings')).toBeLessThan(await y('nav-open-ictj'))
    await expect(page.getByTestId('nav-bridge')).toHaveAttribute('aria-current', 'page')
    // Ctrl+3 is still Import – the order of the keys did not move with the row.
    await page.keyboard.press('Control+3')
    await expect(page.getByTestId('page-import')).toBeVisible()
    await expect(page.getByTestId('nav-import')).toHaveAttribute('aria-current', 'page')

    // The save state and the foot menu (the data folder, the quick entry, the help).
    await expect(page.getByTestId('save-state')).toHaveText(/^(Zapis automatyczny|Zapisano \d\d:\d\d)$/)
    await expect(page.getByTestId('data-dir')).toHaveCount(0)
    await page.getByTestId('account-menu').click()
    await expect(page.getByTestId('data-dir')).toBeVisible()
    await expect(page.getByTestId('menu-quick')).toBeVisible()
    await page.getByTestId('nav-help').click()
    await expect(page.getByTestId('shortcuts')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('shortcuts')).toHaveCount(0)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('pasek ekranu 6a: tytuł z datą, szukaj otwiera paletę, „Nowa operacja”, przełącznik miesiąca na Operacjach', async () => {
  const { app, page, errors } = await launch()
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await expect(page.getByTestId('page-title')).toHaveText('Pulpit')
    await expect(page.getByTestId('page-subtitle')).toHaveText(/^[a-zśńłąęóżźć]+, \d{1,2} [a-ząęłńóśźż]+ \d{4} · dzień \d{1,2} z \d{2}$/)
    // Pulpit has no month of its own: no switcher.
    await expect(page.getByTestId('header-month')).toHaveCount(0)

    // The search is the command palette (the same as Ctrl+K).
    await page.getByTestId('open-palette').click()
    await expect(page.getByTestId('palette')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('palette')).toHaveCount(0)

    // „Nowa operacja” of Operacje: the editor of a new one (over the other screens – the quick entry, `quick-entry.spec.ts`).
    await page.keyboard.press('Control+2')
    await page.getByTestId('header-new-operation').click()
    await expect(page.getByTestId('operation-editor-title')).toHaveText('Nowa operacja')

    // Operacje: the month of the list's period is the switcher's.
    await page.keyboard.press('Control+2')
    await expect(page.getByTestId('page-operations')).toBeVisible()
    await expect(page.getByTestId('page-title')).toHaveText('Operacje')
    const month = warsawNow().month
    const word = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleString('pl-PL', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    await expect(page.getByTestId('header-month-label')).toHaveText(new RegExp(`^${word(month).replace(/^./, (c) => c.toUpperCase())}$`, 'i'))
    await page.getByTestId('header-month-prev').click()
    await expect(page.getByTestId('header-month-label')).toHaveText(new RegExp(word(addMonths(month, -1)), 'i'))
    await expect(page.getByTestId('operations-period')).toHaveText(new RegExp(word(addMonths(month, -1)), 'i'))
    await page.getByTestId('header-month-next').click()
    await expect(page.getByTestId('operations-period')).toHaveText(new RegExp(word(month), 'i'))
    // The whole history is no month: no switcher.
    await page.getByTestId('operations-period-menu').click()
    await page.getByTestId('operations-period-all').click()
    await expect(page.getByTestId('header-month')).toHaveCount(0)

    // The side trips have their titles too, without the date.
    await page.getByTestId('nav-settings').click()
    await expect(page.getByTestId('page-title')).toHaveText('Ustawienia')
    await expect(page.getByTestId('page-subtitle')).toHaveCount(0)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
