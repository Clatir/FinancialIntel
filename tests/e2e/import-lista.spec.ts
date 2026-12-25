import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { addDays, warsawNow } from '../../src/shared/calc/dates'
import { defaultCategoryId, MBANK_ACCOUNT_ID } from '../../src/shared/schema'
import { importDone, launch, MASS } from './app'
import { json, records } from './files'
import { listaCsv } from './mbank-csv'
import { seedFolder, seedId, zl } from './seed'

const EATING = defaultCategoryId(1, 2)
const SPORT = defaultCategoryId(6, 3)
const FUN = defaultCategoryId(6, 1)
const LEKI = defaultCategoryId(5, 1)

test('krótka lista importu (W3, A4 – D167): sklepy, możliwy duplikat i pytanie o stałą opłatę; nic nie zapisuje się przed „Importuj”; „Cofnij import” oddaje wszystko', async () => {
  test.setTimeout(120_000)
  const { date: today } = warsawNow()
  const day = (back: number) => addDays(today, -back)
  const at = `${day(60)}T09:00:00.000Z`
  const dir = mkdtempSync(join(tmpdir(), 'fi-lista-'))
  const dataDir = join(dir, 'FinancialIntel')
  const pay = (date: string, amount: number, counterparty: string, categoryId: string | null, over: Record<string, unknown> = {}) => ({ id: seedId(), date, accountId: MBANK_ACCOUNT_ID, amount: zl(-amount), counterparty, categoryId, createdAt: at, ...over })
  const gym = seedId()
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start: day(60) } }),
    records: {
      containers: [{ id: gym, name: 'Siłownia', amount: zl(139), dueMonth: day(4).slice(0, 7), dueDay: Number(day(4).slice(8)), categoryId: SPORT, counterparty: '', createdAt: at }],
      transactions: [
        // Imported before: this file is no first one.
        pay(day(30), 40, 'PIZZERIA ROMA', EATING, { bank: { format: 'mbank', key: 'mbank:stary', description: 'PIZZERIA ROMA', counterparty: 'PIZZERIA ROMA', operation: '', category: '', pending: false, importedAt: at, source: 'lista' } }),
        pay(day(9), 48, 'KINO', FUN),
        pay(day(2), 18.5, 'APTEKA DOZ', LEKI)
      ]
    }
  })
  const file = join(dir, 'lista_operacji.csv')
  writeFileSync(
    file,
    listaCsv(
      [
        { date: day(4), amount: 139, name: 'CALYPSO' },
        { date: day(6), amount: 58, name: 'WERANDA GORNA' },
        { date: day(3), amount: 23, name: 'WERANDA GORNA' },
        { date: day(5), amount: 99, name: 'KRYSZTAL 7 WARSZAWA' },
        { date: day(6), amount: 48, name: 'ZZ SALA TESTOWA' },
        { date: day(2), amount: 18.5, name: 'APTEKA DOZ' },
        { date: day(1), amount: 12, name: 'MARVIPOL PARK' }
      ],
      { from: day(10), to: today }
    )
  )
  const { app, page, userData, errors } = await launch({ dataDir })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.keyboard.press('Control+3')
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [path] })) as typeof dialog.showOpenDialog
    }, file)
    await page.getByTestId('import-pick').click()

    // The list alone, the preview closed: one row per shop, whatever the number of its operations.
    const card = page.getByTestId('import-todo')
    await expect(card).toHaveAttribute('data-open', '5', MASS)
    await expect(page.getByTestId('import-sentence')).toHaveText('7 operacji w pliku: 7 do zapisania')
    await expect(page.getByTestId('import-details')).toHaveCount(0)
    await expect(page.getByTestId('import-recognized-toggle')).toHaveText('Rozpoznane (1)')
    const item = (text: string) => page.getByTestId('import-todo-item').filter({ hasText: text })
    await expect(item('WERANDA GORNA')).toHaveCount(1)
    await expect(item('WERANDA GORNA')).toContainText('2 operacje')
    await expect(item('WERANDA GORNA').getByTestId('import-todo-category')).toHaveCount(3)

    // The fee's payee; its amount hides with Ctrl+$ though the rows are memoized.
    const fee = item('to stała opłata')
    await expect(fee.getByTestId('import-todo-name')).toHaveText('139,00 zł · CALYPSO: to stała opłata „Siłownia”?')
    await page.keyboard.press('Control+Shift+Digit4')
    await expect(fee.getByTestId('import-todo-name')).toHaveText('••• zł · CALYPSO: to stała opłata „Siłownia”?')
    await page.keyboard.press('Control+Shift+Digit4')
    await fee.getByTestId('import-todo-fee-yes').click()
    await expect(fee).toContainText('zapamiętam odbiorcę')

    // The possible duplicate: two operations, the bank's one described in the same row.
    const same = item('możliwy duplikat')
    await expect(same.getByTestId('import-todo-same')).toBeVisible()
    await same.getByTestId('import-todo-both').click()
    await expect(same).toContainText('zostaną obie operacje')
    await expect(same).toContainText('ZZ SALA TESTOWA:')
    await same.locator(`[data-testid="import-todo-category"]`).first().click()
    await expect(same).toHaveAttribute('data-settled', 'true')

    // One click on a category; „Cofnij” in the row; then „Inna…”: a few letters and Enter, the next shop under the keyboard.
    const weranda = item('WERANDA GORNA')
    await weranda.getByTestId('import-todo-category').first().click()
    await expect(weranda).toHaveAttribute('data-settled', 'true')
    await weranda.getByTestId('import-todo-undo').click()
    await expect(weranda.getByTestId('import-todo-category')).toHaveCount(3)
    await weranda.getByTestId('import-todo-other').click()
    await page.keyboard.type('fryz')
    await page.keyboard.press('Enter')
    await expect(weranda).toContainText('Osobiste · fryzjer')
    await expect(card).toHaveAttribute('data-open', '2')
    await expect.poll(() => page.evaluate(`document.activeElement?.closest('[data-testid="import-todo-item"]')?.textContent ?? ''`)).toMatch(/KRYSZTAL|MARVIPOL/)

    // Nothing written yet: neither the operations nor the fee's payee nor a rule.
    expect(await records(dataDir, 'transactions')).toHaveLength(3)
    expect((await records(dataDir, 'containers'))[0]!.counterparty).toBe('')
    const learned = async () => ((await json(join(dataDir, 'fi.json'))).settings.import.rules as Array<{ match: string }>).map((r) => r.match)
    expect(await learned()).not.toContain('werandagorna')

    // „Importuj”: the shops without a decision come in without a category, the choices are remembered.
    await expect(page.getByTestId('import-run')).toHaveText('Importuj (7)')
    await expect(page.getByTestId('import-bar-undecided')).toHaveText('Sklepy bez decyzji wejdą bez kategorii (2 operacje)')
    await page.getByTestId('import-run').click()
    await importDone(page, userData)
    const ops = await records(dataDir, 'transactions')
    const of = (name: string) => ops.filter((t) => t.counterparty === name).map((t) => t.categoryId)
    expect(ops).toHaveLength(9)
    expect(ops.filter((t) => t.containerId === gym).map((t) => [t.counterparty, t.categoryId])).toEqual([['CALYPSO', SPORT]])
    expect([of('KRYSZTAL 7 WARSZAWA'), of('MARVIPOL PARK'), of('KINO').length, of('ZZ SALA TESTOWA').length]).toEqual([[null], [null], 1, 1])
    expect(new Set(of('WERANDA GORNA')).size).toBe(1)
    await expect.poll(async () => (await records(dataDir, 'containers'))[0]!.counterparty).toBe('CALYPSO')
    await expect.poll(learned).toContain('werandagorna')

    // After it: the balance to confirm and the way to the operations left without a category.
    await expect(page.locator('[data-testid="balance-row"][data-name="mBank"]')).toBeVisible()
    await expect(page.getByTestId('import-categorize-rest')).toHaveText('Skategoryzuj pozostałe (2)')

    // „Cofnij import” takes back the operations, the payee and the rules together.
    await page.getByTestId('import-undo').click()
    await page.getByTestId('import-undo-confirm').click()
    await expect.poll(async () => (await records(dataDir, 'transactions')).length, MASS).toBe(3)
    await expect.poll(async () => (await records(dataDir, 'containers'))[0]!.counterparty).toBe('')
    await expect.poll(learned).not.toContain('werandagorna')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

/** A file open in „Import” over a history of one shop (Pizzeria Roma – eating out, imported before). */
async function openedFile(rows: Array<{ date: string; amount: number; name: string }>) {
  const { date: today } = warsawNow()
  const day = (back: number) => addDays(today, -back)
  const at = `${day(60)}T09:00:00.000Z`
  const dir = mkdtempSync(join(tmpdir(), 'fi-lista-'))
  const dataDir = join(dir, 'FinancialIntel')
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start: day(60) } }),
    records: {
      transactions: [
        { id: seedId(), date: day(30), accountId: MBANK_ACCOUNT_ID, amount: zl(-40), counterparty: 'PIZZERIA ROMA', categoryId: EATING, createdAt: at, bank: { format: 'mbank', key: 'mbank:stary', description: 'PIZZERIA ROMA', counterparty: 'PIZZERIA ROMA', operation: '', category: '', pending: false, importedAt: at, source: 'lista' } }
      ]
    }
  })
  const file = join(dir, 'lista_operacji.csv')
  writeFileSync(file, listaCsv(rows, { from: day(10), to: today }))
  const l = await launch({ dataDir })
  await expect(l.page.getByTestId('page-bridge')).toBeVisible()
  await l.page.keyboard.press('Control+3')
  await l.app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [path] })) as typeof dialog.showOpenDialog
  }, file)
  await l.page.getByTestId('import-pick').click()
  return l
}

test('przytrzymany Enter decyduje o jednym sklepie i nie uruchamia „Importuj”', async () => {
  const { date: today } = warsawNow()
  const { app, page, dataDir, errors } = await openedFile([
    { date: addDays(today, -4), amount: 58, name: 'WERANDA GORNA' },
    { date: addDays(today, -3), amount: 99, name: 'KRYSZTAL 7 WARSZAWA' },
    { date: addDays(today, -1), amount: 12, name: 'MARVIPOL PARK' }
  ])
  try {
    const card = page.getByTestId('import-todo')
    await expect(card).toHaveAttribute('data-open', '3', MASS)
    const hold = async () => {
      for (let i = 0; i < 12; i++) {
        await page.keyboard.down('Enter')
        await page.waitForTimeout(40)
      }
      await page.keyboard.up('Enter')
    }
    const focused = () => page.evaluate<string>(`document.activeElement?.closest('[data-testid="import-todo-item"]')?.dataset.id ?? document.activeElement?.dataset.testid ?? ''`)
    await page.locator('[data-testid="import-todo-item"][data-settled="false"]').first().getByTestId('import-todo-category').first().focus()
    // A decision for each press; the held key only moves the focus on to the next shop.
    for (const left of ['2', '1', '0']) {
      const was = await focused()
      await hold()
      await expect(card).toHaveAttribute('data-open', left)
      await expect.poll(focused).not.toBe(was)
    }
    // The last one decided: „Importuj” has the focus – run by a press of its own alone.
    await expect(page.getByTestId('import-run')).toBeFocused()
    await expect(page.getByTestId('import-run')).toHaveText('Importuj (3)')
    await page.waitForTimeout(500)
    expect(await records(dataDir, 'transactions')).toHaveLength(1)
    await page.keyboard.press('Enter')
    await expect.poll(async () => (await records(dataDir, 'transactions')).length).toBe(4)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('„Rozpoznane”: po zmianie kategorii i po Esc fokus zostaje przy „Zmień” tego sklepu', async () => {
  const { date: today } = warsawNow()
  const { app, page, errors } = await openedFile([
    { date: addDays(today, -4), amount: 58, name: 'WERANDA GORNA' },
    { date: addDays(today, -2), amount: 43, name: 'PIZZERIA ROMA' }
  ])
  try {
    await expect(page.getByTestId('import-todo')).toHaveAttribute('data-open', '1', MASS)
    await page.getByTestId('import-recognized-toggle').click()
    const roma = page.getByTestId('import-recognized-row').filter({ hasText: 'PIZZERIA ROMA' })
    const change = roma.getByTestId('import-recognized-change')
    await change.focus()
    await page.keyboard.press('Enter')
    await expect(roma.getByTestId('import-todo-other-field')).toBeFocused()
    await page.keyboard.type('fryz')
    await page.keyboard.press('Enter')
    await expect(roma.getByTestId('import-recognized-what')).toContainText('Osobiste · fryzjer · Twoja decyzja')
    await expect(change).toBeFocused()
    // Closed without a choice (the first Esc closes its list): the same place.
    await page.keyboard.press('Enter')
    await expect(roma.getByTestId('import-todo-other-field')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(change).toBeFocused()
    await expect(page.getByTestId('import-todo')).toHaveAttribute('data-open', '1')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
