import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { addDays, warsawNow } from '../../src/shared/calc/dates'
import { launch } from './app'
import { openForm } from './forms'
import { records } from './files'
import { seedFolder, zl } from './seed'

const MBANK = '01KDEFACC00000000000000001'
const GROCERIES = '01KDEFCAT00000000000000101'
const FOOD = '01KDEFCAT00000000000000100'
const FUEL = '01KDEFCAT00000000000000301'
const MEDS = '01KDEFCAT00000000000000501'

/**
 * The box of `item` once it stands still – the same in two frames in a row (the menu placed after its first render, the list
 * scrolled to it): the pointer is moved there once, as a hand would, never again until the item answers (T852).
 */
async function settledBox(page: Page, item: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  let box: { x: number; y: number; width: number; height: number } | null = null
  await expect
    .poll(async () => {
      const before = await item.boundingBox()
      await page.evaluate('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))')
      box = await item.boundingBox()
      return !!before && !!box && before.x === box.x && before.y === box.y && before.width === box.width && before.height === box.height
    })
    .toBe(true)
  return box!
}

// U5: the category search in the right-click menu of Operacje, the same tree and wording as the editor's field.
test('menu pod prawym przyciskiem: szukanie kategorii – pole na górze, filtr, Enter bierze pierwszą', async () => {
  const { date: today, month } = warsawNow()
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-u5-menu-')), 'FinancialIntel')
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start: `${month}-01` } }),
    records: {
      balances: [{ date: `${month}-01`, accountId: MBANK, kind: 'opening', amount: zl(20000) }],
      transactions: [{ date: addDays(today, -1), accountId: MBANK, amount: -zl(10), categoryId: GROCERIES, counterparty: 'Sklep Alfa' }]
    }
  })
  const { app, page, dataDir: dir, errors } = await launch({ dataDir })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.keyboard.press('Control+2')
    await expect(page.getByTestId('page-operations')).toBeVisible()
    await page.getByTestId('operations-period-menu').click()
    await page.getByTestId('operations-period-all').click()
    await page.getByTestId('operation-row').filter({ hasText: 'Sklep Alfa' }).click({ button: 'right' })
    await page.getByTestId('operations-menu-category').click()
    // The list opens on its search field; the whole tree is there until something is typed.
    const search = page.getByTestId('operations-menu-category-search')
    await expect(search).toBeFocused()
    await expect(page.getByTestId(`operations-menu-category-${GROCERIES}`)).toBeVisible()
    await search.fill('PALIW')
    await expect(page.getByTestId(`operations-menu-category-${FUEL}`)).toHaveText('Auto · paliwo')
    await expect(page.getByTestId(`operations-menu-category-${GROCERIES}`)).toHaveCount(0)
    // The mouse moved onto the first item and resting there while the list changes under it: the item that comes under
    // the pointer does not take the focus from the field – typing goes on.
    await search.fill('')
    const first = await page.getByTestId(`operations-menu-category-${FOOD}`).boundingBox()
    await page.mouse.move(first!.x + 20, first!.y + first!.height / 2)
    await search.focus()
    await search.fill('PALIW')
    await expect(page.getByTestId(`operations-menu-category-${FUEL}`)).toBeVisible()
    await page.waitForTimeout(250)
    await expect(search).toBeFocused()
    await page.keyboard.type('o')
    await expect(search).toHaveValue('PALIWo')
    await search.fill('zzz')
    await expect(page.getByTestId('operations-menu-category-none')).toBeVisible()
    await expect(page.getByTestId(`operations-menu-category-${FUEL}`)).toHaveCount(0)
    await search.fill('paliw')
    await search.press('Enter')
    await expect(page.getByTestId('operations-menu')).toHaveCount(0)
    await expect.poll(async () => (await records(dir, 'transactions'))[0]?.categoryId).toBe(FUEL)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

// U5: Esc in a month field the focus only came to is not the field's – the window hears it; a real edit is taken back by it.
test('pole miesiąca: Esc bez wpisu idzie dalej, Esc po wpisie cofa wpis', async () => {
  const { month } = warsawNow()
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-u5-month-')), 'FinancialIntel')
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start: `${month}-01` } }),
    records: { balances: [{ date: `${month}-01`, accountId: MBANK, kind: 'opening', amount: zl(20000) }] }
  })
  const { app, page, errors } = await launch({ dataDir })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.keyboard.press('Control+6')
    await openForm(page, 'goal')
    const field = page.getByTestId('starmap-new-deadline')
    await page.evaluate("window.__escapes = 0; window.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.__escapes++ })")
    await field.click()
    await expect(field).toBeFocused()
    await field.press('Escape')
    await expect.poll(() => page.evaluate('window.__escapes')).toBe(1)
    // A typed month taken back: the field's own Esc, the window does not hear it.
    await field.click()
    await field.fill('2027-06')
    await field.press('Escape')
    await expect(field).toHaveValue('')
    expect(await page.evaluate('window.__escapes')).toBe(1)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

// U5: the mouse moved over a category while the search field has the focus – Enter applies the one pointed at, not the first.
test('menu pod prawym przyciskiem: najechana kategoria + Enter zapisuje najechaną, nie pierwszą z listy', async () => {
  const { date: today, month } = warsawNow()
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-u5-hover-')), 'FinancialIntel')
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start: `${month}-01` } }),
    records: {
      balances: [{ date: `${month}-01`, accountId: MBANK, kind: 'opening', amount: zl(20000) }],
      transactions: [{ date: addDays(today, -1), accountId: MBANK, amount: -zl(10), categoryId: GROCERIES, counterparty: 'Sklep Alfa' }]
    }
  })
  const { app, page, dataDir: dir, errors } = await launch({ dataDir })
  try {
    // The window of the Windows CI (1024 × 768 screen less the taskbar): the list of categories scrolls in the menu.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(1024, 660))
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.keyboard.press('Control+2')
    await expect(page.getByTestId('page-operations')).toBeVisible()
    await page.getByTestId('operations-period-menu').click()
    await page.getByTestId('operations-period-all').click()
    await page.getByTestId('operation-row').filter({ hasText: 'Sklep Alfa' }).click({ button: 'right' })
    await page.getByTestId('operations-menu-category').click()
    await expect(page.getByTestId('operations-menu-category-search')).toBeFocused()
    const meds = page.getByTestId(`operations-menu-category-${MEDS}`)
    // In a short window (Windows CI: 1024 × ~690) the list of categories scrolls inside the menu: the item is brought
    // into its view first, as a hand would scroll to it (6a's 32 px rows, T776).
    await meds.scrollIntoViewIfNeeded()
    // One move onto the item where it stands still – its place read only once the menu has settled (a place read while it still
    // moved – CI under load, PR #86 and #87 – put the pointer beside the item). Never moved again until the focus comes: a hover
    // lost on the first move fails the test (T852). The hover moves the focus to the item (a render later): Enter only then.
    const leaf = await settledBox(page, meds)
    await page.mouse.move(leaf.x + 20, leaf.y + leaf.height / 2)
    await expect(meds).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('operations-menu')).toHaveCount(0)
    await expect.poll(async () => (await records(dir, 'transactions'))[0]?.categoryId).toBe(MEDS)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

// U5 / T570: on Linux (Xvfb, a loaded machine) the `mousemove` of a jump to another item can reach the item the mouse has just
// left, before the `mouseover` of the new one. The hover must not depend on that order: it follows the pointer's position.
test('menu pod prawym przyciskiem: najechanie działa, gdy mousemove trafia w poprzednią pozycję przed mouseover nowej', async () => {
  const { date: today, month } = warsawNow()
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-u5-order-')), 'FinancialIntel')
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start: `${month}-01` } }),
    records: {
      balances: [{ date: `${month}-01`, accountId: MBANK, kind: 'opening', amount: zl(20000) }],
      transactions: [{ date: addDays(today, -1), accountId: MBANK, amount: -zl(10), categoryId: GROCERIES, counterparty: 'Sklep Alfa' }]
    }
  })
  const { app, page, dataDir: dir, errors } = await launch({ dataDir })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.keyboard.press('Control+2')
    await expect(page.getByTestId('page-operations')).toBeVisible()
    await page.getByTestId('operations-period-menu').click()
    await page.getByTestId('operations-period-all').click()
    await page.getByTestId('operation-row').filter({ hasText: 'Sklep Alfa' }).click({ button: 'right' })
    await page.getByTestId('operations-menu-category').click()
    await expect(page.getByTestId('operations-menu-category-search')).toBeFocused()
    await page.getByTestId(`operations-menu-category-${MEDS}`).scrollIntoViewIfNeeded()
    const leaf = await page.getByTestId(`operations-menu-category-${MEDS}`).boundingBox()
    const x = leaf!.x + 20
    const y = leaf!.y + leaf!.height / 2
    // The order seen on the CI: `mousemove` (still aimed at "Kategoria") first, then the enter of the item under the pointer.
    await page.evaluate(`(() => {
      const from = document.querySelector('[data-testid="operations-menu-category"]')
      const to = document.querySelector('[data-testid="operations-menu-category-${MEDS}"]')
      const init = { bubbles: true, cancelable: true, clientX: ${x}, clientY: ${y}, view: window }
      from.dispatchEvent(new MouseEvent('mousemove', init))
      from.dispatchEvent(new MouseEvent('mouseout', { ...init, relatedTarget: to }))
      to.dispatchEvent(new MouseEvent('mouseover', { ...init, relatedTarget: from }))
      to.dispatchEvent(new MouseEvent('mousemove', init))
    })()`)
    await expect(page.getByTestId(`operations-menu-category-${MEDS}`)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('operations-menu')).toHaveCount(0)
    await expect.poll(async () => (await records(dir, 'transactions'))[0]?.categoryId).toBe(MEDS)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
