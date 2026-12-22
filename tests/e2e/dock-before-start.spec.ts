import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test } from '@playwright/test'
import { addDays, addMonths, warsawNow } from '../../src/shared/calc/dates'
import { launch } from './app'
import { seedFolder, zl } from './seed'

const MBANK = '01KDEFACC00000000000000001'
const W = '01KPAYW3000000000000000001'

function put(root: string, rel: string, data: unknown): void {
  const file = join(root, rel)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`)
}

// W-H3 (T893): a payout of the budget's first day whose operation in mBank (1 200,00 zł) came the day before the start with
// nearly its amount (1 188,12 zł in ICTTJ – B22): before the start (B19 – in the opening balances), and the list says the
// amounts differ, as on a row to split.
test('Dostawa sprzed startu z parą „prawie tej kwoty” (B22, B19): na liście „inna kwota” z kwotą z banku', async () => {
  const { month } = warsawNow()
  const start = `${addMonths(month, -1)}-01`
  const before = addDays(start, -1)
  const tmp = mkdtempSync(join(tmpdir(), 'fi-dock-before-start-'))
  const ictj = join(tmp, 'ICTJ')
  put(ictj, 'journal.json', { schemaVersion: 1, settings: {} })
  put(ictj, `payouts/${start.slice(0, 4)}/${start}_${W}.json`, {
    schemaVersion: 1,
    id: W,
    createdAt: `${start}T10:00:00.000Z`,
    updatedAt: `${start}T10:00:00.000Z`,
    kind: 'withdrawal',
    date: start,
    // ICTTJ keeps złote (FI reads them × 100 – `shared/ictj.ts`).
    amount: 1188.12,
    pool: 'current',
    note: '',
    categoryId: null,
    goal: null
  })
  const dataDir = join(tmp, 'FinancialIntel')
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start } }),
    records: {
      balances: [{ date: start, accountId: MBANK, kind: 'opening', amount: zl(20000) }],
      transactions: [{ date: before, accountId: MBANK, kind: 'trading', amount: zl(1200), counterparty: 'XTB S.A.' }]
    }
  })
  const { app, page, errors } = await launch({ dataDir, env: { FI_ICTJ_DIR: ictj, FI_ICTJ_LAUNCH: 'dry' } })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    const panel = page.getByTestId('bridge-docking')
    await panel.getByText('Pominięte i sprzed startu (1)').click()
    const row = panel.locator('[data-testid="docking-rest"][data-state="before-start"]')
    await expect(row).toHaveCount(1)
    const near = row.getByTestId('docking-rest-near')
    await expect(near).toHaveText('inna kwota')
    await expect(near).toHaveAttribute('title', /1\s200,00 zł/)
    // Nothing to split: the money is in the opening balances.
    await expect(panel.locator('[data-testid="docking-row"]')).toHaveCount(0)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
