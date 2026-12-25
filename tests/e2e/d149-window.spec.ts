import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { addMonths, warsawNow } from '../../src/shared/calc/dates'
import { launch } from './app'
import { openBulkMore, pickCategory, ROW_DATE } from './forms'
import { seedFolder, zl } from './seed'

// D149 (from the machine acceptance): below 1200 px the editor of Operacje lies over the list (the amount never cut),
// the ticks in the accent, the age of the last backup seen of a folder of backups away, the hint about the Polish voice.

const MBANK = '01KDEFACC00000000000000001'
const FOOD = '01KDEFCAT00000000000000100'

function budget(): string {
  const { date: today, month } = warsawNow()
  const start = `${addMonths(month, -1)}-01`
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-d149-')), 'FinancialIntel')
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start } }),
    records: {
      balances: [{ date: start, accountId: MBANK, kind: 'opening', amount: zl(20000) }],
      transactions: [
        { date: today, accountId: MBANK, amount: -zl(12345.67), categoryId: FOOD, counterparty: 'WSPÓLNOTA MIESZKANIOWA PRZY ULICY DŁUGIEJ' },
        { date: today, accountId: MBANK, amount: -zl(12), categoryId: FOOD, counterparty: 'Mokka' }
      ]
    }
  })
  return dataDir
}

const box = async (l: Locator) => (await l.boundingBox())!

/** Every amount of the list whole: not cut by its cell, and inside the list's own width. */
async function amountsWhole(page: Page): Promise<void> {
  const list = await box(page.getByTestId('operations-list'))
  for (const cell of await page.getByTestId('operation-amount-cell').all()) {
    const b = await box(cell)
    expect(b.x + b.width).toBeLessThanOrEqual(list.x + list.width)
    expect(await cell.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
  }
}

test('okno 1024 px: edytor jako panel nad listą pełnej szerokości; od 1200 px obok listy', async () => {
  const { app, page, errors } = await launch({ dataDir: budget() })
  const size = async (width: number) => {
    await app.evaluate(({ BrowserWindow }, w) => BrowserWindow.getAllWindows()[0]!.setContentSize(w, 700), width)
    await expect.poll(() => page.evaluate<number>('window.innerWidth')).toBe(width)
  }
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await size(1024)
    await page.keyboard.press('Control+2')
    await expect(page.getByTestId('operation-row')).toHaveCount(2)
    const full = (await box(page.getByTestId('operations-list'))).width
    await page.getByTestId('operation-row').filter({ hasText: 'Mokka' }).click()
    const editor = page.getByTestId('operation-editor')
    await expect(editor).toBeVisible()
    // The list keeps the page's width (less the column's scrollbar, 8 px): the panel lies over its right part.
    expect((await box(page.getByTestId('operations-list'))).width).toBeGreaterThanOrEqual(full - 8)
    await amountsWhole(page)
    // Over the list's area only: its top and bottom, its right edge – the figures, the period, the filters and „Kolumny”
    // stay uncovered (a click reaches them: Playwright refuses a covered button).
    const area = await box(page.getByTestId('operations-area'))
    const panel = await box(page.getByTestId('operations-details'))
    expect(Math.round(panel.y)).toBe(Math.round(area.y))
    expect(Math.round(panel.y + panel.height)).toBe(Math.round(area.y + area.height))
    expect(Math.round(panel.x + panel.width)).toBe(Math.round(area.x + area.width))
    expect(panel.x).toBeGreaterThan(area.x)
    for (const id of ['operations-sums', 'operations-period-menu', 'operations-columns', 'toggle-details']) await page.getByTestId(id).click({ trial: true })
    // „×” and Esc close it; another row opens it again.
    await page.getByTestId('operation-close').click()
    await expect(editor).toHaveCount(0)
    await page.getByTestId('operation-row').filter({ hasText: 'Mokka' }).click()
    await expect(editor).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(editor).toHaveCount(0)

    // The ticks in the accent of 6a, not the system's blue.
    expect(await page.getByTestId('operations-tick-all').evaluate((el) => el.ownerDocument.defaultView!.getComputedStyle(el).accentColor)).toBe('rgb(31, 107, 74)')

    // A width of 1199 px (and, zoomed, anything under 1200) is still the panel over the list – no width without a layout.
    await size(1199)
    await expect(editor).toHaveCount(0)
    await page.getByTestId('operation-row').filter({ hasText: 'Mokka' }).click({ position: ROW_DATE })
    await expect(editor).toBeVisible()
    await expect(page.getByTestId('operation-close')).toBeVisible()
    // The list keeps the page's width (less the column's padding and scrollbar) – polled while the resized window settles.
    await expect.poll(async () => (await box(page.getByTestId('page-operations'))).width - (await box(page.getByTestId('operations-list'))).width).toBeLessThanOrEqual(74)
    const shown = await box(page.getByTestId('operations-list'))
    const at = await box(page.locator('[data-panel="operations:Szczegóły"]'))
    expect(at.x).toBeGreaterThan(shown.x)
    expect(at.x).toBeLessThan(shown.x + shown.width)
    expect(at.y).toBeGreaterThanOrEqual(shown.y - 40)
    await page.getByTestId('operation-close').click()

    // A short window (Windows CI: 1024 × 690) with the filters in rows and the bar of the ticked at the list's foot: the
    // editor keeps a height to work in, its top under the filters; the column scrolls further.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1024, 690))
    await expect.poll(() => page.evaluate<string>('`${window.innerWidth}x${window.innerHeight}`')).toBe('1024x690')
    const before = await box(page.getByTestId('operations-list'))
    await page.getByTestId('operation-tick').first().check()
    // The list keeps its place and rows to look at; the bar stands under it.
    const list = await box(page.getByTestId('operations-list'))
    expect(Math.round(list.y)).toBe(Math.round(before.y))
    expect(list.height).toBeGreaterThanOrEqual(90)
    expect((await box(page.getByTestId('operations-bulk'))).y).toBeGreaterThanOrEqual(list.y + list.height - 1)
    await page.getByTestId('operation-row').filter({ hasText: 'Mokka' }).click({ position: ROW_DATE })
    await expect(editor).toBeVisible()
    // Polled: after a resize the media queries' styles settle a frame later.
    await expect.poll(async () => (await box(page.getByTestId('operations-details'))).height).toBeGreaterThanOrEqual(440)
    const short = await box(page.getByTestId('operations-details'))
    expect(Math.round(short.y)).toBe(Math.round((await box(page.getByTestId('operations-area'))).y))
    for (const id of ['operations-sums', 'operations-period-menu', 'operations-columns']) await page.getByTestId(id).click({ trial: true })
    // The bar of the ticked and the foot stand under the editor, never covered by it.
    for (const id of ['operations-bulk-category', 'operations-bulk-more', 'operations-bulk-clear']) await page.getByTestId(id).click({ trial: true })
    const over = await box(page.getByTestId('operations-details'))
    expect((await box(page.getByTestId('operations-bulk'))).y).toBeGreaterThanOrEqual(over.y + over.height - 1)
    // „zapamiętaj” makes the bar's button longer and moves „Zmień inne…” – its open panel stays in the window.
    await pickCategory(page, 'operations-bulk-category', 'Osobiste · ubrania')
    await openBulkMore(page)
    await page.getByTestId('operations-bulk-remember').selectOption('brands')
    await expect.poll(async () => {
      const panel = await box(page.getByTestId('operations-bulk-panel'))
      return panel.x + panel.width
    }).toBeLessThanOrEqual(1024)
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('operations-bulk-panel')).toHaveCount(0)
    // Its lowest field is reached by scrolling.
    await page.getByTestId('operation-note').scrollIntoViewIfNeeded()
    await expect(page.getByTestId('operation-note')).toBeInViewport()
    await page.getByTestId('operation-close').click()
    await page.getByTestId('operation-tick').first().uncheck()

    await size(1280)
    await page.getByTestId('operation-row').filter({ hasText: 'Mokka' }).click()
    await expect(editor).toBeVisible()
    await expect(page.getByTestId('operation-close')).toBeHidden()
    const details = page.locator('[data-panel="operations:Szczegóły"]')
    // Polled: the resized window's layout settles a moment after its width.
    await expect.poll(async () => {
      const list = await box(page.getByTestId('operations-list'))
      return list.x + list.width - (await box(details)).x
    }).toBeLessThanOrEqual(0)
    const beside = await box(details)
    // Beside the whole page, as before: its full height and to its right edge.
    const view = await box(page.getByTestId('page-operations'))
    expect(Math.round(beside.y)).toBe(Math.round(view.y))
    expect(Math.round(beside.height)).toBe(Math.round(view.height))
    expect(Math.round(beside.x + beside.width)).toBe(Math.round(view.x + view.width))
    // Esc leaves the editor beside the list as it did.
    await page.keyboard.press('Escape')
    await expect(editor).toBeVisible()
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('kopie: folder niedostępny – wiek ostatniej znanej kopii zamiast „Brak kopii.”; wskazówka o polskim głosie', async () => {
  const dataDir = budget()
  const backups = join(dataDir, 'backups')
  // The folder of backups is a file now (a drive letter used by something else).
  rmSync(backups, { recursive: true, force: true })
  writeFileSync(backups, 'to nie folder')
  const userData = join(mkdtempSync(join(tmpdir(), 'fi-d149-user-')), 'userData')
  mkdirSync(userData, { recursive: true })
  writeFileSync(join(userData, 'config.json'), `${JSON.stringify({ lastBackups: [{ dir: backups, mtimeMs: Date.now() - 5 * 86_400_000 }] }, null, 2)}\n`)
  const { app, page, errors } = await launch({ dataDir, userData })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.keyboard.press('Control+,')
    await page.getByTestId('settings-tab-folder').click()
    await expect(page.getByTestId('backup-failure')).toContainText('Kopia dzienna nie powstała')
    await expect(page.getByTestId('backup-age')).toHaveText('Ostatnia kopia: 5 dni temu – sprawdź folder kopii albo zrób kopię teraz.')
    await expect(page.getByTestId('backup-age')).toHaveAttribute('data-stale', '1')
    await expect(page.getByText('Brak kopii.')).toHaveCount(0)

    await page.getByTestId('settings-tab-notify').click()
    const polish = await page.evaluate<boolean>("window.speechSynthesis.getVoices().some((v) => v.lang.toLowerCase().startsWith('pl'))")
    if (polish) await expect(page.getByTestId('sounds-polish-voice')).toHaveCount(0)
    else await expect(page.getByTestId('sounds-polish-voice')).toContainText('Czas i język → Mowa')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
