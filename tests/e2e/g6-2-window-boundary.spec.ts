import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test } from '@playwright/test'
import { addMonths, warsawNow } from '../../src/shared/calc/dates'
import { launch } from './app'
import { records } from './files'
import { seedFolder, zl } from './seed'

// G6-2 (review 1.24.0, R2-4 – T707): an ICTTJ payout without a pair in the bank whose note is longer than an operation's
// (5000 characters) – its operation of Portfel XTB does not pass the schema while the docking window draws. Before, the whole
// window went blank (React unmounted the root); now the docking window closes with a toast and the rest of the app works.

const MBANK = '01KDEFACC00000000000000001'
const W = '01KPAYG6200000000000000001'

function put(root: string, rel: string, data: unknown): void {
  const file = join(root, rel)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`)
}

test('Okno dokowania z błędem widoku (notatka ICTTJ ponad 5000 znaków) zamyka się z komunikatem – okno aplikacji działa dalej', async () => {
  const { date: today, month } = warsawNow()
  const start = `${addMonths(month, -1)}-01`
  const tmp = mkdtempSync(join(tmpdir(), 'fi-g62-window-'))
  const ictj = join(tmp, 'ICTJ')
  put(ictj, 'journal.json', { schemaVersion: 1, settings: {} })
  put(ictj, `payouts/${today.slice(0, 4)}/${today}_${W}.json`, {
    schemaVersion: 1,
    id: W,
    createdAt: '2026-10-01T10:00:00.000Z',
    updatedAt: '2026-10-01T10:00:00.000Z',
    kind: 'withdrawal',
    date: today,
    amount: 1500,
    pool: 'current',
    note: 'x'.repeat(5001),
    categoryId: null,
    goal: null
  })
  const dataDir = join(tmp, 'FinancialIntel')
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start } }),
    records: { balances: [{ date: start, accountId: MBANK, kind: 'opening', amount: zl(20000) }] }
  })
  const { app, page, dataDir: dir } = await launch({ dataDir, env: { FI_ICTJ_DIR: ictj, FI_ICTJ_LAUNCH: 'dry' } })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    const row = page.getByTestId('docking-row').filter({ hasText: 'Wypłata' })
    await expect(row).toHaveCount(1)
    const said = page.getByTestId('toast').filter({ hasText: 'Okno podziału wpływu zamknięte po błędzie widoku' })
    await row.click()
    await expect(said).toContainText('Okno podziału wpływu zamknięte po błędzie widoku (note: wartość za duża). Dane na dysku nie zostały naruszone.')
    await expect(page.getByTestId('docking-dialog')).toHaveCount(0)
    // The rest of the window goes on: the bridge is there and another screen opens.
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await expect(row).toHaveCount(1)
    await page.keyboard.press('Control+2')
    await expect(page.getByTestId('page-operations')).toBeVisible()
    // Opened again later: closed and said again – never a blank window.
    await page.keyboard.press('Control+1')
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await said.click()
    await expect(said).toHaveCount(0)
    await row.click()
    await expect(said).toHaveCount(1)
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    expect(await records(dir, 'dockings')).toEqual([])
  } finally {
    await app.close()
  }
})
