/**
 * D167: a conflict copy with its original's content goes by itself, a real difference is decided on the banner with „Cofnij”
 * (O2, T1030–T1031); the version installed at the start with Windows is said when the window is first opened (O1, T1028).
 */
import { promises as fs, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test } from '@playwright/test'
import { addDays, warsawNow } from '../../src/shared/calc/dates'
import { recordRelPath } from '../../src/shared/paths'
import { defaultCategoryId, MBANK_ACCOUNT_ID } from '../../src/shared/schema'
import { launch } from './app'
import { json, records } from './files'
import { seedFolder, zl } from './seed'

const rescan = () => (globalThis as unknown as { fi: { rescan(): Promise<void> } }).fi.rescan()
const today = warsawNow().date
const SHOP = '01KSEEDCNF000000000000000A'
const SHOP2 = '01KSEEDCNF000000000000000B'
const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString()

/** A running budget with two operations of Biedronka, written an hour ago on this computer. */
function budget(): string {
  const dir = join(mkdtempSync(join(tmpdir(), 'fi-e2e-cnf-')), 'FinancialIntel')
  const op = { date: today, accountId: MBANK_ACCOUNT_ID, categoryId: defaultCategoryId(1), updatedAt: at(60), updatedBy: 'E2E-PC' }
  seedFolder(dir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start: addDays(today, -30) } }),
    records: {
      transactions: [
        { ...op, id: SHOP, counterparty: 'Biedronka', amount: zl(-148.3), note: 'zakupy' },
        { ...op, id: SHOP2, counterparty: 'Apteka', amount: zl(-20) }
      ]
    }
  })
  return dir
}
const pathOf = (dir: string, id: string) => join(dir, ...recordRelPath('transactions', { id, date: today }).split('/'))
/** OneDrive's copy of an operation: the laptop's version of it. */
async function copyOf(dir: string, id: string, patch: Record<string, unknown>): Promise<string> {
  const file = pathOf(dir, id)
  const copy = file.replace('.json', '-LAPTOP.json')
  await fs.writeFile(copy, `${JSON.stringify({ ...(await json(file)), updatedAt: at(5), updatedBy: 'LAPTOP', ...patch }, null, 2)}\n`)
  return copy
}
const there = (file: string) => fs.access(file).then(() => true, () => false)

test('identyczna kopia znika sama i zostawia wiersz w Dzienniku zmian; różna – pasek mówi, czym się różni, „Zaakceptuj nowszą” i „Cofnij”', async () => {
  const dir = budget()
  const { page, app, errors } = await launch({ dataDir: dir })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    // A move in the window: the computer is in use (D86).
    await page.mouse.move(400, 300)
    const before = await fs.readFile(pathOf(dir, SHOP2), 'utf8')
    const same = await copyOf(dir, SHOP2, {})
    await page.evaluate(rescan)
    await expect.poll(() => there(same)).toBe(false)
    await expect(page.getByTestId('banner-sync')).toHaveCount(0)
    expect(await fs.readFile(pathOf(dir, SHOP2), 'utf8')).toBe(before)
    await page.getByTestId('nav-sync').click()
    const row = page.getByTestId('sync-changelog').getByTestId('changelog-row').filter({ hasText: 'druga kopia o tej samej treści' })
    await expect(row).toContainText('Apteka')
    await expect(row).toContainText('E2E-PC')
    await expect(row.getByTestId('changelog-changes')).toHaveCount(0)

    // A real difference: said on the banner, with the newer note.
    await page.keyboard.press('Control+1')
    const copy = await copyOf(dir, SHOP, { note: 'na święta dla babci' })
    await page.evaluate(rescan)
    const banner = page.getByTestId('banner-sync')
    await expect(banner).toContainText('Biedronka 148,30 zł: dwie wersje, inna notatka: „na święta dla babci”')
    // Hidden amounts: no number on it.
    await page.keyboard.press('Control+Shift+Digit4')
    await expect(banner).not.toContainText('148')
    await expect(banner).toContainText('Biedronka')
    await page.keyboard.press('Control+Shift+Digit4')
    // „Porównaj” – its card.
    await banner.getByTestId('banner-sync-compare').click()
    await expect(page.getByTestId('newer-copy')).toBeVisible()
    await page.keyboard.press('Control+1')

    await banner.getByTestId('banner-sync-accept-newer').click()
    const toast = page.getByTestId('toast').filter({ hasText: 'Zaakceptowano nowszą wersję, starsza jest w historii.' })
    await expect(toast).toBeVisible()
    await expect(banner).toHaveCount(0)
    expect(await there(copy)).toBe(false)
    expect((await json(pathOf(dir, SHOP))).note).toBe('na święta dla babci')
    await toast.getByTestId('toast-action').click()
    await expect.poll(async () => (await json(pathOf(dir, SHOP))).note).toBe('zakupy')
    // Nothing doubled, no conflict back; both versions in the record's history.
    expect(await records(dir, 'transactions')).toHaveLength(2)
    await expect(banner).toHaveCount(0)
    const history = await fs.readdir(join(dir, '.history', 'transactions', SHOP))
    const notes = await Promise.all(history.map(async (n) => (await json(join(dir, '.history', 'transactions', SHOP, n))).record.note))
    expect(notes.sort()).toEqual(['na święta dla babci', 'zakupy'])
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('start z Windows po aktualizacji: okno schowane, „Zaktualizowano do wersji…” dopiero po jego otwarciu i samo znika', async () => {
  const userData = join(mkdtempSync(join(tmpdir(), 'fi-e2e-upd-')), 'userData')
  // The version before ran here; the installer's start of the new one after an install at the start with Windows.
  mkdirSync(dirname(join(userData, 'config.json')), { recursive: true })
  writeFileSync(join(userData, 'config.json'), JSON.stringify({ updates: { lastRunVersion: '0.0.1', quietTried: '9.9.9', quietReturn: true } }))
  const { page, app, errors } = await launch({ dataDir: budget(), userData, args: ['--updated'], hidden: true })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await expect.poll(async () => (await json(join(userData, 'config.json'))).updates).toMatchObject({ quietReturn: false, quietTried: '9.9.9' })
    const visible = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.isVisible()))
    await expect.poll(() => fs.readFile(join(userData, 'logs', 'main.log'), 'utf8')).toContain('start w zasobniku')
    expect(await visible()).toBe(false)
    await expect(page.getByTestId('toast')).toHaveCount(0)
    // The app started by hand (a second start): its window, and now the word of the update.
    await app.evaluate(({ app: a }) => a.emit('second-instance', {}, ['Financial Intel']))
    await expect.poll(visible).toBe(true)
    const toast = page.getByTestId('toast').filter({ hasText: 'Zaktualizowano do wersji' })
    await expect(toast).toContainText('Co nowego')
    await expect(page.getByTestId('banner-updated')).toHaveCount(0)
    await expect(toast).toHaveCount(0, { timeout: 20_000 })
    // Said once: the window loaded anew says nothing.
    await page.reload()
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.waitForTimeout(500)
    await expect(page.getByTestId('toast')).toHaveCount(0)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
