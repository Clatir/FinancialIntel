import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test } from '@playwright/test'
import { addDays, addMonths, warsawNow } from '../../src/shared/calc/dates'
import { launch } from './app'
import { records } from './files'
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

/** Every file under a folder, relative (the ICTTJ folder must stay as it was – nothing written there). */
const filesOf = (dir: string): string[] => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(dir.length)).sort()

// P3 (D146): the pair of nearly the amount before the start is not the payout's – „to nie ta para” on the list: the payout
// looks further (here: its window began before the start without the bank's history – it waits, Portfel XTB on the user's
// word), the operation stays in the opening balances; the payout's id on the operation, nothing in ICTTJ's folder.
test('Dostawa sprzed startu z parą „prawie tej kwoty” – „to nie ta para” i „Cofnij” (D146)', async () => {
  const { month } = warsawNow()
  const start = `${addMonths(month, -1)}-01`
  const before = addDays(start, -1)
  const tmp = mkdtempSync(join(tmpdir(), 'fi-dock-not-pair-'))
  const ictj = join(tmp, 'ICTJ')
  put(ictj, 'journal.json', { schemaVersion: 1, settings: {} })
  put(ictj, `payouts/${start.slice(0, 4)}/${start}_${W}.json`, {
    schemaVersion: 1,
    id: W,
    createdAt: `${start}T10:00:00.000Z`,
    updatedAt: `${start}T10:00:00.000Z`,
    kind: 'withdrawal',
    date: start,
    amount: 1188.12,
    pool: 'current',
    note: '',
    categoryId: null,
    goal: null
  })
  const ictjFiles = filesOf(ictj)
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
    const rest = panel.locator('[data-testid="docking-rest"][data-state="before-start"]')
    await expect(rest.getByTestId('docking-rest-near')).toHaveText('inna kwota')
    await rest.getByTestId('docking-rest-not-pair').click()
    // The payout is to split now (it waits for the bank or Portfel XTB); the operation – in the opening balances, no row.
    await expect(rest).toHaveCount(0)
    await expect(panel.locator('[data-testid="docking-row"]')).toHaveCount(1)
    const notPair = async () => ((await records(dataDir, 'transactions'))[0]?.notPairOf as string[] | undefined) ?? null
    await expect.poll(notPair).toEqual([W])

    await page.getByRole('status').filter({ hasText: 'To nie ta para' }).getByTestId('toast-action').click()
    await expect(panel.locator('[data-testid="docking-row"]')).toHaveCount(0)
    await expect(panel.getByText('Pominięte i sprzed startu (1)')).toBeVisible()
    await expect.poll(notPair).toBeNull()
    expect(filesOf(ictj)).toEqual(ictjFiles)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

// P3 (D146) – the same word in the docking window: a pair of nearly the amount to split is the user's to confirm or refuse.
test('Para „prawie tej kwoty” do podziału – „to nie ta para” w oknie podziału: wpis bez pary, operacja jako wpływ bez wpisu (D146)', async () => {
  const { month } = warsawNow()
  const start = `${addMonths(month, -1)}-01`
  const day = addDays(start, 5)
  const tmp = mkdtempSync(join(tmpdir(), 'fi-dock-not-pair-window-'))
  const ictj = join(tmp, 'ICTJ')
  put(ictj, 'journal.json', { schemaVersion: 1, settings: {} })
  put(ictj, `payouts/${day.slice(0, 4)}/${day}_${W}.json`, {
    schemaVersion: 1,
    id: W,
    createdAt: `${day}T10:00:00.000Z`,
    updatedAt: `${day}T10:00:00.000Z`,
    kind: 'withdrawal',
    date: day,
    amount: 1188.12,
    pool: 'current',
    note: '',
    categoryId: null,
    goal: null
  })
  const ictjFiles = filesOf(ictj)
  const dataDir = join(tmp, 'FinancialIntel')
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start } }),
    records: {
      balances: [{ date: start, accountId: MBANK, kind: 'opening', amount: zl(20000) }],
      transactions: [{ date: addDays(day, 1), accountId: MBANK, kind: 'trading', amount: zl(1200), counterparty: 'XTB S.A.' }]
    }
  })
  const { app, page, errors } = await launch({ dataDir, env: { FI_ICTJ_DIR: ictj, FI_ICTJ_LAUNCH: 'dry' } })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    const rows = page.getByTestId('bridge-docking').locator('[data-testid="docking-row"]')
    await expect(rows).toHaveCount(1)
    await rows.first().click()
    const dialog = page.getByTestId('docking-dialog')
    await dialog.getByTestId('docking-not-pair').click()
    // The window stays on the payout – now without its pair (Portfel XTB to confirm); the operation is a row of its own.
    await expect(dialog.getByTestId('docking-account')).toContainText('Portfel XTB – nowa operacja')
    await expect(dialog.getByTestId('docking-not-pair')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(rows).toHaveCount(2)
    await expect(rows.filter({ hasText: 'bez wpisu w ICTTJ' })).toHaveCount(1)

    await page.getByRole('status').filter({ hasText: 'To nie ta para' }).getByTestId('toast-action').click()
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText('inna kwota')
    expect(filesOf(ictj)).toEqual(ictjFiles)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

// N45 + B22 (the user's answer of 23.12.2026): „Pomiń wpis” on a pair of nearly the amount keeps the operation with the
// skipped payout – no inflow „bez wpisu w ICTTJ” with its reminder, as the button's hint says; nothing in ICTTJ's folder.
test('„Pomiń wpis” przy parze „prawie tej kwoty” – operacja zostaje przy pominiętym wpisie, bez „bez wpisu w ICTTJ”', async () => {
  const { month } = warsawNow()
  const start = `${addMonths(month, -1)}-01`
  const day = addDays(start, 5)
  const tmp = mkdtempSync(join(tmpdir(), 'fi-dock-skip-near-'))
  const ictj = join(tmp, 'ICTJ')
  put(ictj, 'journal.json', { schemaVersion: 1, settings: {} })
  put(ictj, `payouts/${day.slice(0, 4)}/${day}_${W}.json`, {
    schemaVersion: 1,
    id: W,
    createdAt: `${day}T10:00:00.000Z`,
    updatedAt: `${day}T10:00:00.000Z`,
    kind: 'withdrawal',
    date: day,
    amount: 1188.12,
    pool: 'current',
    note: '',
    categoryId: null,
    goal: null
  })
  const ictjFiles = filesOf(ictj)
  const dataDir = join(tmp, 'FinancialIntel')
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start } }),
    records: {
      balances: [{ date: start, accountId: MBANK, kind: 'opening', amount: zl(20000) }],
      transactions: [{ date: addDays(day, 1), accountId: MBANK, kind: 'trading', amount: zl(1200), counterparty: 'XTB S.A.' }]
    }
  })
  const { app, page, errors } = await launch({ dataDir, env: { FI_ICTJ_DIR: ictj, FI_ICTJ_LAUNCH: 'dry' } })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    const panel = page.getByTestId('bridge-docking')
    const rows = panel.locator('[data-testid="docking-row"]')
    await expect(rows).toHaveCount(1)
    await rows.first().click()
    const dialog = page.getByTestId('docking-dialog')
    await dialog.getByTestId('docking-skip').click()
    await expect(dialog).toHaveCount(0)
    // Nothing left to split: the operation is not an inflow „without an entry in ICTTJ” to add again.
    await expect(rows).toHaveCount(0)
    await expect(panel).not.toContainText('bez wpisu w ICTTJ')
    await panel.getByText(/Pominięte i sprzed startu/).click()
    const rest = panel.locator('[data-testid="docking-rest"][data-state="skipped"]')
    await expect(rest).toContainText('wpływ w banku')
    await expect(rest.getByTestId('docking-rest-near')).toContainText('inna kwota')
    expect(filesOf(ictj)).toEqual(ictjFiles)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
