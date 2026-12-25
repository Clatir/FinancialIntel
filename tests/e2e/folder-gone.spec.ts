// AP-1 (1.15.5, grupa N1): the data folder gone while the app runs (renamed from outside – DA.40, DA.41).
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { warsawNow } from '../../src/shared/calc/dates'
import { launch, withMainLog } from './app'
import { records } from './files'
import { ROW_DATE } from './forms'
import { seedFolder, writeRecords, zl } from './seed'
import type { Settings } from '../../src/shared/schema/settings'

const MBANK = '01KDEFACC00000000000000001'

/**
 * Operacje by Ctrl+2 – once the budget is on screen: the shortcuts wait for the folder's data (`phase` 'ready'), so one
 * pressed while it still opens (a slow start under load) is lost and the test stays on Mostek. Pressed again until there.
 */
async function toOperations(page: Page): Promise<void> {
  await expect(page.getByTestId('page-bridge')).toBeVisible({ timeout: 30_000 })
  await expect(async () => {
    await page.keyboard.press('Control+2')
    await expect(page.getByTestId('page-operations')).toBeVisible({ timeout: 2_000 })
  }).toPass({ timeout: 20_000 })
}

/** A folder renamed from outside; Windows may hold it a moment (an antivirus, the indexer). */
async function renameRetrying(from: string, to: string): Promise<void> {
  for (let i = 0; ; i++) {
    try {
      renameSync(from, to)
      return
    } catch (e) {
      if (i >= 20) throw e
      await new Promise((r) => setTimeout(r, 250))
    }
  }
}

/** The questions of the main process (`dialog.showMessageBoxSync`) taken down and answered „Anuluj”. */
const catchQuestions = (app: ElectronApplication) =>
  app.evaluate(({ dialog }) => {
    const g = globalThis as { __questions?: Array<{ title?: string; message?: string; detail?: string }> }
    g.__questions = []
    dialog.showMessageBoxSync = ((...args: unknown[]) => {
      const o = (args.length > 1 ? args[1] : args[0]) as { title?: string; message?: string; detail?: string }
      g.__questions!.push({ title: o.title, message: o.message, detail: o.detail })
      return 0
    }) as typeof dialog.showMessageBoxSync
  })
const questions = (app: ElectronApplication) => app.evaluate(() => (globalThis as { __questions?: Array<{ title?: string; message?: string }> }).__questions ?? [])

test('folder danych znika w trakcie pracy: baner „niedostępny”, nic nie powstaje w starym miejscu, zmiana czeka i zapisuje się sama po powrocie (AP-1)', async () => {
  const { date: today } = warsawNow()
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-gone-')), 'FinancialIntel')
  seedFolder(dataDir, { records: { transactions: [{ date: today, accountId: MBANK, amount: -zl(28.6), counterparty: 'Lody Grycan' }] } })
  const away = `${dataDir}-odlaczony`
  const { app, page, userData } = await launch({ dataDir, env: { FI_FOLDER_CHECK_MS: '400' } })
  try {
    await toOperations(page)
    await page.getByTestId('operation-row').filter({ hasText: 'Lody Grycan' }).click({ position: ROW_DATE })
    // The change typed just before the folder goes: its write comes after it (the autosave held back a moment).
    await page.evaluate(() => ((globalThis as { __FI_SAVE_DELAY__?: number }).__FI_SAVE_DELAY__ = 2500))
    const amount = page.getByTestId('operation-amount')
    await amount.click()
    await amount.fill('33,33')
    await amount.press('Tab')
    await renameRetrying(dataDir, away)

    // Seen within seconds, without any action: the banner, the folder read-only.
    await expect(page.getByTestId('banner-ro')).toContainText('Folder danych jest niedostępny', { timeout: 10_000 })
    // The write tried meanwhile waits – nothing made in the old place (no `.presence`, no record, no backup).
    await page.waitForTimeout(3500)
    expect(existsSync(dataDir)).toBe(false)
    // Ctrl+S: never „Zapisano.” – the change waits for the folder.
    await page.keyboard.press('Control+s')
    await expect(page.getByRole('status').filter({ hasText: 'Folder danych jest niedostępny' }).first()).toBeVisible()
    await expect(page.getByRole('status').filter({ hasText: 'Zapisano.' })).toHaveCount(0)

    // The close asked now: the real reason – the folder, never „Zmiany z drugiego komputera” (AF-42); „Anuluj” stays.
    await catchQuestions(app)
    await app.evaluate(({ app: a }) => a.quit())
    await expect.poll(async () => (await questions(app)).length).toBe(1)
    const [asked] = await questions(app)
    expect(asked!.message).toMatch(/Folder danych jest niedostępny/)
    expect(asked!.title).not.toMatch(/drugiego komputera/)
    expect(existsSync(dataDir)).toBe(false)

    // The folder back: the change is written by itself, the banner goes.
    await renameRetrying(away, dataDir)
    await expect(page.getByTestId('banner-ro')).toHaveCount(0, { timeout: 10_000 })
    await expect.poll(async () => (await records(dataDir, 'transactions')).map((t) => t.amount), { timeout: 10_000 }).toEqual([-3333])
  } finally {
    await app.close()
  }
  // Nothing left unsaved at the close.
  await withMainLog(userData, async () => {
    const log = readFileSync(join(userData, 'logs', 'main.log'), 'utf8')
    expect(log).toContain('folder danych niedostępny')
    expect(log).toContain('folder danych znów dostępny')
    expect(log.split(/\r?\n/).filter((l) => l.includes('zamykanie: niezapisane zmiany'))).toHaveLength(1)
  })
})

test('folder z powrotem zauważony przez inne odświeżenie niż sprawdzanie w spoczynku: obserwowany od nowa – zmiany z drugiego komputera od razu (AP-1, przegląd)', async () => {
  const { date: today } = warsawNow()
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-gone-')), 'FinancialIntel')
  seedFolder(dataDir, { records: { transactions: [{ date: today, accountId: MBANK, amount: -zl(28.6), counterparty: 'Lody Grycan' }] } })
  const away = `${dataDir}-odlaczony`
  // The idle check never comes in this test: the folder's going and return seen by other refreshes (Synchronizacja).
  const { app, page } = await launch({ dataDir, env: { FI_FOLDER_CHECK_MS: '600000' } })
  try {
    await toOperations(page)
    await expect(page.getByTestId('operation-row').filter({ hasText: 'Lody Grycan' })).toBeVisible()
    await renameRetrying(dataDir, away)
    await page.evaluate('window.fi.rescan()')
    await expect(page.getByTestId('banner-ro')).toContainText('Folder danych jest niedostępny', { timeout: 10_000 })
    // A copy put in its old place (the folder renamed away stays there – a watcher may still follow it).
    cpSync(away, dataDir, { recursive: true })
    await page.evaluate('window.fi.rescan()')
    await expect(page.getByTestId('banner-ro')).toHaveCount(0, { timeout: 10_000 })
    // Another computer's operation: seen by the watcher of the folder there now, not at the next poll in minutes.
    writeRecords(dataDir, 'transactions', [{ date: today, accountId: MBANK, amount: -zl(12), counterparty: 'Z drugiego komputera' }])
    await expect(page.getByTestId('operation-row').filter({ hasText: 'Z drugiego komputera' })).toBeVisible({ timeout: 8_000 })
  } finally {
    await app.close()
  }
})

test('„Otwórz inny folder…”, gdy folder zniknął z niezapisaną zmianą (D148): pytanie z liczbą zmian; „Anuluj” zostaje, „Otwórz mimo to” otwiera drugi – zmiana nie trafia nigdzie', async () => {
  const { date: today } = warsawNow()
  const base = mkdtempSync(join(tmpdir(), 'fi-gone-switch-'))
  const dataDir = join(base, 'FinancialIntel')
  const other = join(base, 'Drugi')
  // The settlements' start already set: no background fill of fi.json joins the one change typed (its count is exact).
  const settled = (s: Settings): Settings => ({ ...s, household: { ...s.household, since: today, openingIds: [], assignFrom: today } })
  seedFolder(dataDir, { settings: settled, records: { transactions: [{ date: today, accountId: MBANK, amount: -zl(28.6), counterparty: 'Lody Grycan' }] } })
  seedFolder(other, { settings: (s) => ({ ...settled(s), shipName: 'Drugi' }), records: { transactions: [{ date: today, accountId: MBANK, amount: -zl(5), counterparty: 'Kiosk' }] } })
  // This computer used both folders: the other one in „Ostatnio używane foldery” (no system picker in a test).
  const userData = join(base, 'userData')
  mkdirSync(userData, { recursive: true })
  writeFileSync(join(userData, 'config.json'), `${JSON.stringify({ dataDir, recentDirs: [dataDir, other] }, null, 2)}\n`)
  const away = `${dataDir}-odlaczony`
  const { app, page, errors } = await launch({ userData, usePreset: false, env: { FI_FOLDER_CHECK_MS: '400' } })
  try {
    await toOperations(page)
    await page.getByTestId('operation-row').filter({ hasText: 'Lody Grycan' }).click({ position: ROW_DATE })
    // The change typed just before the folder goes for good: its write comes after it.
    await page.evaluate(() => ((globalThis as { __FI_SAVE_DELAY__?: number }).__FI_SAVE_DELAY__ = 2500))
    const amount = page.getByTestId('operation-amount')
    await amount.click()
    await amount.fill('33,33')
    await amount.press('Tab')
    await renameRetrying(dataDir, away)
    await expect(page.getByTestId('banner-ro')).toContainText('Folder danych jest niedostępny', { timeout: 10_000 })

    await page.keyboard.press('Control+,')
    await page.getByTestId('settings-tab-folder').click()
    // The switch writes first (the change's write still held back or retried) – it fails: the folder is gone.
    await page.getByTestId('recent-folder-open').click()
    const dialog = page.getByTestId('discard-dialog')
    await expect(dialog.getByTestId('discard-text')).toHaveText('1 niezapisana zmiana przepadnie – folder danych jest niedostępny.')
    // „Anuluj”: nothing changes, nothing said.
    await dialog.getByTestId('discard-cancel').click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByTestId('settings-data-dir')).toHaveText(dataDir)
    await expect(page.getByRole('status').filter({ hasText: 'Folder nie został zmieniony' })).toHaveCount(0)

    // „Otwórz mimo to”: the other folder opens; the change given up is written neither there nor in the old place.
    await page.getByTestId('recent-folder-open').click()
    await page.getByTestId('discard-dialog').getByTestId('discard-confirm').click()
    await expect(page.getByTestId('settings-data-dir')).toHaveText(other)
    await expect(page.getByTestId('banner-ro')).toHaveCount(0)
    await page.waitForTimeout(3000)
    expect(existsSync(dataDir)).toBe(false)
    expect((await records(other, 'transactions')).map((t) => t.amount)).toEqual([-zl(5)])
    renameSync(away, dataDir)
    expect((await records(dataDir, 'transactions')).map((t) => t.amount)).toEqual([-zl(28.6)])
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
