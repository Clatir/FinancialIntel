import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { addMonths, warsawNow } from '../../src/shared/calc/dates'
import { launch } from './app'
import { json, records } from './files'
import { openBulkMore, pickCategory, ROW_DATE } from './forms'
import { seedFolder, zl } from './seed'

// 1.29.0 (D167): Operacje – „Do uzupełnienia” with the categories in the row (W4), one operation deleted and changed at
// once with „Cofnij” (P5), „wcześniej” and „Pokaż tylko” (O4), „?” only at the unusual (P3), the bar of the ticked ones.
const MBANK = '01KDEFACC00000000000000001'
const GROCERIES = '01KDEFCAT00000000000000101'
const EATING = '01KDEFCAT00000000000000102'
const FUEL = '01KDEFCAT00000000000000301'

type Tx = Record<string, unknown>
const { date: today, month } = warsawNow()
const before = addMonths(month, -1)
const older = addMonths(month, -2)

function budget(transactions: Tx[], more: { balances?: Tx[] } = {}): string {
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-ops-complete-')), 'FinancialIntel')
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start: `${older}-01` } }),
    records: {
      balances: [{ date: `${older}-01`, accountId: MBANK, kind: 'opening', amount: zl(20000) }, ...(more.balances ?? [])],
      transactions: transactions.map((t) => ({ accountId: MBANK, ...t }))
    }
  })
  return dataDir
}
const spent = (counterparty: string, amount: number, over: Tx = {}): Tx => ({ date: today, amount: -zl(amount), counterparty, ...over })
/** The history the hints come from: Alfa – groceries, Beta – eating out, a petrol station. */
const history = (): Tx[] => [3, 4, 5].flatMap((d) => [spent('Stacja Eta', 100 + d, { date: `${before}-0${d}`, categoryId: FUEL }), spent('Sklep Alfa', 20 + d, { date: `${before}-0${d}`, categoryId: GROCERIES }), spent('Bar Beta', 30 + d, { date: `${before}-0${d}`, categoryId: EATING })])

const rows = (page: Page) => page.getByTestId('operation-row')
const row = (page: Page, name: string) => rows(page).filter({ hasText: name })
const box = async (l: Locator) => (await l.boundingBox())!
const categoryOf = async (dir: string, amount: number) => (await records(dir, 'transactions')).find((t) => t.amount === -zl(amount))?.categoryId ?? null
const countOf = async (dir: string) => (await records(dir, 'transactions')).length

async function openList(page: Page): Promise<void> {
  await expect(page.getByTestId('page-bridge')).toBeVisible()
  await page.keyboard.press('Control+2')
  await expect(page.getByTestId('page-operations')).toBeVisible()
}
const size = async (app: Awaited<ReturnType<typeof launch>>['app'], page: Page, w: number, h: number) => {
  await app.evaluate(({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0]!.setContentSize(s.w, s.h), { w, h })
  await expect.poll(() => page.evaluate<string>('`${window.innerWidth}x${window.innerHeight}`')).toBe(`${w}x${h}`)
}

test('„Do uzupełnienia”: kategoria jednym kliknięciem i klawiszami 1–3, załatwiona zostaje z „Cofnij”, dwuklik nie rusza następnej', async () => {
  const dataDir = budget([
    ...history(),
    spent('Sklep Alfa', 11),
    spent('Sklep Alfa', 12),
    spent('Bar Beta', 13),
    spent('Kiosk Gamma', 14),
    // A receipt with a part left without a category: opened, not guessed.
    spent('Paragon Delta', 15, {
      splits: [
        { id: '01KSEEDPART000000000000001', amount: -zl(10), categoryId: GROCERIES },
        { id: '01KSEEDPART000000000000002', amount: -zl(5), categoryId: null }
      ]
    }),
    { date: today, amount: zl(500), counterparty: 'Wpływ', kind: 'income' }
  ])
  const { app, page, dataDir: dir, errors } = await launch({ dataDir })
  try {
    await size(app, page, 1440, 900)
    await openList(page)
    const show = page.getByTestId('operations-show-complete')
    await expect(show).toHaveText('Do uzupełnienia (5)')
    await show.click()
    await expect(rows(page)).toHaveCount(5)
    // The view of W4: three likely categories and „Inna…” in each row, no editor, no empty „Widoki: brak”.
    const alfa = row(page, 'Sklep Alfa').filter({ hasText: '−11,00' })
    await expect(alfa.getByTestId('operation-row-hint').first()).toHaveText('zakupy spożywcze')
    await expect(alfa.getByTestId('operation-row-hint').first()).toHaveAttribute('title', /^Jedzenie · zakupy spożywcze/)
    await expect(alfa.getByTestId('operation-row-other')).toHaveText('Inna…')
    await expect(page.getByTestId('operations-views')).toHaveCount(0)
    expect(Math.round((await box(alfa)).height)).toBe(52)

    // One click writes it; a double click is one choice – the row stays where it was, with the category and „Cofnij”.
    const at = await box(alfa)
    await alfa.getByTestId('operation-row-hint').first().dblclick()
    await expect(alfa.getByTestId('operation-row-chosen')).toHaveText('Jedzenie · zakupy spożywcze')
    await expect.poll(() => categoryOf(dir, 11)).toBe(GROCERIES)
    await expect(page.getByTestId('operation-editor')).toHaveCount(0)
    expect(Math.round((await box(alfa)).y)).toBe(Math.round(at.y))
    await expect(page.getByTestId('operation-row-undo')).toHaveCount(1)
    await expect(rows(page)).toHaveCount(5)
    await expect(show).toHaveText('Do uzupełnienia (4)')
    await expect(page.getByTestId('operation-editor')).toHaveCount(0)
    await expect(page.getByTestId('toast')).toHaveCount(0)

    // „Ustaw też w 1 innej” in the settled row (no message): the shop's other operation; its „Cofnij” in its own row.
    await expect(alfa.getByTestId('operation-row-same-shop')).toContainText('Ustaw też w 1 inn')
    await alfa.getByTestId('operation-row-same-shop').click()
    await expect.poll(() => categoryOf(dir, 12)).toBe(GROCERIES)
    await expect(show).toHaveText('Do uzupełnienia (3)')

    // „Cofnij” in the row: without a category again, the same buttons.
    await alfa.getByTestId('operation-row-undo').click()
    await expect.poll(() => categoryOf(dir, 11)).toBeNull()
    await expect(alfa.getByTestId('operation-row-hint').first()).toHaveText(/zakupy spożywcze$/)

    // The keys: the arrows move the current row (no editor opens), 1 chooses its first category and goes on to the next one.
    await page.getByTestId('operations-sums').click()
    const current = page.locator('[data-testid="operation-row"][data-current="1"]')
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowUp')
    for (let i = 0; i < 5 && !(await current.innerText()).includes('Bar Beta'); i++) await page.keyboard.press('ArrowDown')
    await expect(current).toContainText('Bar Beta')
    // The keys' digits only on the row the keys work on.
    await expect(page.getByTestId('operation-row-key')).toHaveText(['1', '2', '3'])
    await expect(current.getByTestId('operation-row-key')).toHaveCount(3)
    await page.keyboard.press('1')
    await expect.poll(() => categoryOf(dir, 13)).toBe(EATING)
    await expect(current).not.toContainText('Bar Beta')
    await expect(page.getByTestId('operation-editor')).toHaveCount(0)
    // A digit typed in a field stays in the field.
    await page.getByTestId('operations-search').press('1')
    await expect(page.getByTestId('operations-search')).toHaveValue('1')
    await page.getByTestId('operations-search').fill('')

    // „Inna…”: the whole list in the row.
    const kiosk = row(page, 'Kiosk Gamma')
    await kiosk.getByTestId('operation-row-other').click()
    await page.getByTestId('operation-row-category-list').locator('[data-label="Auto · paliwo"]').first().click()
    await expect(kiosk.getByTestId('operation-row-chosen')).toHaveText('Auto · paliwo')
    // The receipt is opened: its part waits in the details.
    const receipt = row(page, 'Paragon Delta')
    await expect(receipt.getByTestId('operation-row-hint')).toHaveCount(0)
    await receipt.getByTestId('operation-row-open').click()
    await expect(page.getByTestId('operation-counterparty')).toHaveValue('Paragon Delta')

    // Another view: the settled ones are gone from it.
    await page.getByTestId('operations-show-all').click()
    await show.click()
    await expect(page.getByTestId('operation-row-undo')).toHaveCount(0)
    await expect(kiosk).toHaveCount(0)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('„Wszystkie”: przycisk „zakupy spożywcze?” z trzema kategoriami i „Cofnij”; „wcześniej”, „Pokaż tylko”; „?” tylko przy nietypowym', async () => {
  const dataDir = budget([
    ...history(),
    spent('Sklep Alfa', 11),
    spent('Bar Beta', 13, { date: `${before}-20` }),
    spent('Kiosk Gamma', 14, { date: `${older}-20` }),
    // From the threshold: usual at its shop – no „?”; unlike anything there – „?”.
    ...[1, 2, 3, 4, 5, 6].map((d) => spent('Rata Omega', 400, { date: `${before}-0${d}`, categoryId: GROCERIES })),
    spent('Rata Omega', 400, { categoryId: GROCERIES }),
    spent('Salon Sigma', 900, { categoryId: GROCERIES })
  ])
  const { app, page, dataDir: dir, errors } = await launch({ dataDir })
  try {
    await size(app, page, 1440, 900)
    await openList(page)
    await expect(row(page, 'Salon Sigma').getByTestId('operation-row-asks')).toHaveText('?')
    await expect(row(page, 'Rata Omega')).toHaveCount(1)
    await expect(row(page, 'Rata Omega').getByTestId('operation-row-asks')).toHaveCount(0)

    const guess = row(page, 'Sklep Alfa').getByTestId('operation-row-categorize')
    await expect(guess).toHaveText('zakupy spożywcze?')
    // A double click opens the choices – it neither writes nor closes them.
    await guess.dblclick()
    await expect(page.getByTestId('operation-row-choice-hint').first()).toHaveText('Jedzenie · zakupy spożywcze')
    await expect(page.getByTestId('operation-editor')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('operation-row-choices')).toHaveCount(0)
    expect(await categoryOf(dir, 11)).toBeNull()
    await guess.click()
    await page.keyboard.press('Enter')
    await expect.poll(() => categoryOf(dir, 11)).toBe(GROCERIES)
    await expect(guess).toHaveCount(0)
    await page.getByTestId('toast').filter({ hasText: 'Sklep Alfa: Jedzenie · zakupy spożywcze.' }).getByTestId('toast-action').click()
    await expect.poll(() => categoryOf(dir, 11)).toBeNull()

    // O4: the ones left from the months before, from the budget's start.
    await expect(page.getByTestId('operations-complete-switch')).toHaveText(/Do uzupełnienia \(1,\s*wcześniej 2\)$/)
    await page.getByTestId('operations-show-earlier').click()
    await expect(rows(page)).toHaveCount(2)
    await expect(row(page, 'Kiosk Gamma')).toHaveCount(1)
    await expect(row(page, 'Bar Beta')).toHaveCount(1)
    await expect(page.getByTestId('operations-show-complete')).toHaveText('Do uzupełnienia (2)')
    // It is a view, not the stored filter.
    await page.getByTestId('operations-stored-filter').click()
    await expect(row(page, 'Salon Sigma')).toHaveCount(1)

    // „Pokaż tylko: Rata Omega” from the menu; of several operations there is no such item.
    await row(page, 'Rata Omega').click({ button: 'right', position: ROW_DATE })
    await expect(page.getByTestId('operations-menu-show-category')).toHaveText('Pokaż tylko: Jedzenie')
    await page.getByTestId('operations-menu-show-shop').click()
    await expect(page.getByTestId('operations-menu')).toHaveCount(0)
    await expect(rows(page)).toHaveCount(1)
    await expect(row(page, 'Rata Omega')).toHaveCount(1)
    await page.getByTestId('operations-stored-filter').click()
    await expect(rows(page)).toHaveCount(3)
    await page.getByTestId('operations-tick-all').check()
    await row(page, 'Rata Omega').click({ button: 'right', position: ROW_DATE })
    await expect(page.getByTestId('operations-menu')).toBeVisible()
    await expect(page.getByTestId('operations-menu-show-shop')).toHaveCount(0)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('jedna operacja: kosz, Delete i menu usuwają od razu z „Cofnij”; potwierdzone saldo – pytanie jak przy zmianie kwoty', async () => {
  const day = `${before}-15`
  const dataDir = budget([spent('Sklep Jeden', 11, { categoryId: GROCERIES }), spent('Sklep Dwa', 12, { categoryId: GROCERIES }), spent('Sklep Trzy', 13, { categoryId: GROCERIES }), spent('Potwierdzony', 14, { date: day, categoryId: GROCERIES })], {
    balances: [{ date: `${before}-20`, accountId: MBANK, kind: 'confirmation', amount: zl(19986) }]
  })
  const { app, page, dataDir: dir, errors } = await launch({ dataDir })
  const undo = page.getByTestId('toast').getByRole('button', { name: 'Cofnij', exact: true })
  try {
    await size(app, page, 1440, 900)
    await openList(page)
    await expect(rows(page)).toHaveCount(3)
    // The bin of the details; a double click deletes this one only.
    await row(page, 'Sklep Jeden').click({ position: ROW_DATE })
    await page.getByTestId('operation-delete').dblclick()
    await expect(rows(page)).toHaveCount(2)
    await expect(page.getByTestId('operation-editor')).toHaveCount(0)
    await expect.poll(() => countOf(dir)).toBe(3)
    await undo.last().click()
    await expect(rows(page)).toHaveCount(3)
    await expect.poll(() => countOf(dir)).toBe(4)

    // The menu of one: „Usuń” – no preview.
    await row(page, 'Sklep Dwa').click({ button: 'right', position: ROW_DATE })
    await expect(page.getByTestId('operations-menu-delete')).toHaveText('Usuń')
    await page.getByTestId('operations-menu-delete').click()
    await expect(row(page, 'Sklep Dwa')).toHaveCount(0)
    await expect(page.getByTestId('operations-bulk-dialog')).toHaveCount(0)
    await undo.last().click()
    await expect(rows(page)).toHaveCount(3)

    // Two: the preview, as before.
    await row(page, 'Sklep Dwa').getByTestId('operation-tick').check()
    await row(page, 'Sklep Trzy').getByTestId('operation-tick').check()
    await row(page, 'Sklep Dwa').click({ button: 'right', position: ROW_DATE })
    await page.getByTestId('operations-menu-delete').click()
    await expect(page.getByTestId('operations-bulk-dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await page.getByTestId('operations-bulk-clear').click()

    // In a confirmed balance the bin asks first – the window of a changed amount.
    await page.getByTestId('header-month-prev').click()
    await expect(rows(page)).toHaveCount(1)
    await rows(page).first().click({ position: ROW_DATE })
    await expect(page.getByTestId('operation-confirmed')).toBeVisible()
    await page.getByTestId('operation-delete').click()
    const guard = page.getByTestId('operation-guard')
    await expect(guard).toContainText('Usunąć operację?')
    await expect(guard).toContainText('14,00')
    await page.keyboard.press('Escape')
    await expect(guard).toHaveCount(0)
    await expect(rows(page)).toHaveCount(1)
    expect(await countOf(dir)).toBe(4)
    await page.getByTestId('operation-delete').click()
    await page.getByTestId('operation-guard-confirm').click()
    await expect(rows(page)).toHaveCount(0)
    await undo.last().click()
    await expect(rows(page)).toHaveCount(1)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('pasek zaznaczonych: jeden rząd na dole listy, wiersze zostają na miejscu; „Godzina” i „Kontrahent” rozdzielone', async () => {
  const dataDir = budget(Array.from({ length: 30 }, (_, i) => spent(`Sklep ${String(i).padStart(2, '0')}`, 10 + i, { categoryId: GROCERIES, time: '12:30' })))
  const { app, page, dataDir: dir, errors } = await launch({ dataDir })
  try {
    for (const [w, h] of [
      [1024, 768],
      [1440, 900]
    ] as const) {
      await size(app, page, w, h)
      if (w === 1024) await openList(page)
      const list = page.getByTestId('operations-list')
      // The texts themselves, not their cells: „Godzina” ended where „Kontrahent” began.
      const gap = await page.getByTestId('operations-header').evaluate((head) => {
        const edge = (text: string, side: 'left' | 'right') => {
          const doc = head.ownerDocument
          const walk = doc.createTreeWalker(head, 4)
          for (let n = walk.nextNode(); n; n = walk.nextNode())
            if (n.textContent?.trim() === text) {
              const r = doc.createRange()
              r.selectNodeContents(n)
              return r.getBoundingClientRect()[side]
            }
          throw new Error(text)
        }
        return edge('Kontrahent', 'left') - edge('Godzina', 'right')
      })
      expect(gap).toBeGreaterThanOrEqual(8)
      const first = await box(rows(page).first())
      const top = await box(list)
      await rows(page).first().getByTestId('operation-tick').check()
      const bar = page.getByTestId('operations-bulk')
      await expect(bar).toBeVisible()
      // Nothing over the list moved, the bar is its foot – one row of controls.
      expect(Math.round((await box(rows(page).first())).y)).toBe(Math.round(first.y))
      expect(Math.round((await box(list)).y)).toBe(Math.round(top.y))
      const at = await box(bar)
      expect(at.y).toBeGreaterThanOrEqual((await box(list)).y + (await box(list)).height - 1)
      expect(at.height).toBeLessThanOrEqual(60)
      await page.getByTestId('operations-bulk-clear').click()
      await expect(bar).toHaveCount(0)
    }
    // The rest of the changes in the panel over the bar – with the same preview.
    await rows(page).first().getByTestId('operation-tick').check()
    await openBulkMore(page)
    const panel = await box(page.getByTestId('operations-bulk-panel'))
    expect(panel.y + panel.height).toBeLessThanOrEqual((await box(page.getByTestId('operations-bulk'))).y + 12)
    await page.getByTestId('operations-bulk-change').selectOption('delete')
    await page.getByTestId('operations-bulk-preview').click()
    await expect(page.getByTestId('operations-bulk-dialog')).toBeVisible()
    await expect(page.getByTestId('operations-bulk-panel')).toHaveCount(0)
    await page.keyboard.press('Escape')
    // The category in the line itself; „zapamiętaj” chosen in the panel is said by the button.
    await openBulkMore(page)
    await page.getByTestId('operations-bulk-remember').selectOption('brands')
    await expect(page.getByTestId('operations-bulk-apply')).toHaveText('Ustaw i zapamiętaj')
    await page.getByTestId('operations-bulk-remember').selectOption('none')
    await page.keyboard.press('Escape')
    await pickCategory(page, 'operations-bulk-category', EATING)
    await page.getByTestId('operations-bulk-apply').click()
    await expect.poll(async () => (await records(dir, 'transactions')).filter((t) => t.categoryId === EATING).length).toBe(1)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('„Do uzupełnienia”: kwoty ukryte Ctrl+$ zostają ukryte, wybór działa', async () => {
  const dataDir = budget([...history(), spent('Sklep Alfa', 11)])
  const { app, page, dataDir: dir, errors } = await launch({ dataDir })
  try {
    await openList(page)
    await page.keyboard.press('Control+Shift+Digit4')
    await page.getByTestId('operations-show-complete').click()
    await expect(page.getByTestId('operation-amount-cell')).toContainText('•••')
    await page.getByTestId('operation-row-hint').first().click()
    await expect.poll(() => categoryOf(dir, 11)).toBe(GROCERIES)
    await expect(page.getByTestId('operation-amount-cell')).toContainText('•••')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('dwuklik kategorii nie rozdaje jej innym operacjom sklepu ani nie zapamiętuje reguły – w wierszu i w szczegółach', async () => {
  const bank = { format: 'mbank', key: 'mbank:e2e00000000000c1:0', description: 'SKLEP ALFA', counterparty: 'SKLEP ALFA', operation: '', category: '', pending: false, importedAt: `${before}-20T09:00:00.000Z`, source: 'lista' }
  const dataDir = budget([...history(), spent('Sklep Alfa', 11), spent('Sklep Alfa', 12), spent('Sklep Alfa', 13, { bank })])
  const { app, page, dataDir: dir, errors } = await launch({ dataDir })
  const rules = async () => ((await json(join(dir, 'fi.json'))).settings.import.rules as unknown[]).length
  /** What stands at the point: the nearest element with a test id. */
  const under = (x: number, y: number) => page.evaluate<string>(`document.elementFromPoint(${x}, ${y})?.closest('[data-testid]')?.dataset.testid ?? ''`)
  try {
    await size(app, page, 1440, 900)
    await openList(page)
    const was = await rules()
    await page.getByTestId('operations-show-complete').click()
    const alfa = row(page, 'Sklep Alfa').filter({ hasText: '−11,00' })
    // Where „Ustaw też w 2 innych” comes once the row is settled – under one of its buttons.
    await alfa.getByTestId('operation-row-hint').first().click()
    const offer = await box(alfa.getByTestId('operation-row-same-shop'))
    await alfa.getByTestId('operation-row-undo').click()
    await expect(alfa.getByTestId('operation-row-hint')).toHaveCount(3)
    const y = offer.y + offer.height / 2
    let x = offer.x + 4
    while (x < offer.x + offer.width && (await under(x, y)) !== 'operation-row-hint') x += 6
    expect(await under(x, y)).toBe('operation-row-hint')
    await page.waitForTimeout(1000)
    await page.mouse.dblclick(x, y)
    await expect(alfa.getByTestId('operation-row-same-shop')).toContainText('Ustaw też w 2 innych')
    await page.waitForTimeout(500)
    expect(await categoryOf(dir, 11)).not.toBeNull()
    expect([await categoryOf(dir, 12), await categoryOf(dir, 13)]).toEqual([null, null])
    // A click of its own does it.
    await alfa.getByTestId('operation-row-undo').click()

    // The editor: the list of the categories lies over the actions under the field.
    await page.getByTestId('operations-show-all').click()
    await row(page, 'Sklep Alfa').filter({ hasText: '−13,00' }).click({ position: ROW_DATE })
    for (const id of ['operation-same-shop', 'operation-remember']) {
      await pickCategory(page, 'operation-category', FUEL)
      const at = await box(page.getByTestId(id))
      const [cx, cy] = [at.x + 20, at.y + at.height / 2]
      await pickCategory(page, 'operation-category', '')
      await page.waitForTimeout(1000)
      await page.getByTestId('operation-category').click()
      const list = page.getByTestId('operation-category-list')
      await expect(list).toBeVisible()
      await list.evaluate((el) => (el.scrollTop = 200))
      expect(await under(cx, cy)).toBe('operation-category-option')
      await page.mouse.dblclick(cx, cy)
      await expect(list).toHaveCount(0)
      await expect(page.getByTestId(id)).toBeVisible()
      await page.waitForTimeout(500)
      expect([await categoryOf(dir, 11), await categoryOf(dir, 12)], id).toEqual([null, null])
      expect(await rules(), id).toBe(was)
    }
    await page.waitForTimeout(1000)
    await page.getByTestId('operation-same-shop').click()
    await expect.poll(async () => [await categoryOf(dir, 11), await categoryOf(dir, 12)].filter(Boolean).length).toBe(2)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
