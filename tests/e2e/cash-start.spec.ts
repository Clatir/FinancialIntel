import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { addDays } from '../../src/shared/calc/dates'
import { launch } from './app'
import { json, records } from './files'
import { seedFolder, zl } from './seed'

const MBANK = '01KDEFACC00000000000000001'
const CASH = '01KDEFACC00000000000000003'

// D143 (WAR-2 in a budget started before 1.27.1): the cash left empty in the wizard got no opening then, so the engine
// counts its whole history before the start (ATM withdrawals imported as transfers to „Gotówka”) in the start's money. The
// Pulpit proposes „Saldo Gotówki na start: 0 zł” once – the preview of what it changes, „Ustaw 0 zł” with „Cofnij”, „×”
// refuses it for good (fi.json – every computer and the phone).
test('Saldo Gotówki na start (WAR-2 w działającym budżecie): propozycja na Pulpicie – podgląd, „Ustaw 0 zł”, „Cofnij”, „×”', async () => {
  // A budget started before 1.27.1 came out (`CASH_WIZARD_SINCE`): a fixed day – one counted from today would pass it.
  const start = '2026-12-01'
  const atm = (date: string, amount: number) => ({ date, accountId: MBANK, amount: -amount, kind: 'transfer', categoryId: null, counterAccountId: CASH, bothSides: true, counterparty: 'WYPŁATA W BANKOMACIE' })
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-cash-start-')), 'FinancialIntel')
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, budget: { ...s.budget, start, initial: { shields: 0, hull: 0, goals: {} } } }),
    records: {
      balances: [{ date: start, accountId: MBANK, kind: 'opening', amount: zl(10000) }],
      transactions: [atm(addDays(start, -40), zl(500)), atm(addDays(start, -10), zl(400))]
    }
  })
  const { app, page, errors } = await launch({ dataDir })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    const offer = page.getByTestId('bridge-cash-start')
    await expect(offer).toContainText('Gotówka nie ma salda na start')
    await expect(offer).toContainText(/\+900,00\szł/)

    // The preview first: what the opening of 0 zł changes – nothing written by it.
    await offer.getByTestId('bridge-cash-start-show').click()
    const dialog = page.getByTestId('cash-start-dialog')
    const line = (label: string) => dialog.locator(`[data-testid="cash-start-line"][data-label="${label}"]`)
    await expect(line('Pieniądze startu')).toContainText(/10\s900,00\szł.*10\s000,00\szł/)
    await expect(line('Gotówka – saldo teraz')).toContainText(/900,00\szł.*0,00\szł/)
    await expect(line('Bufor płynności')).toBeVisible()
    await dialog.getByTestId('cash-start-set').click()
    await expect(dialog).toHaveCount(0)
    await expect(offer).toHaveCount(0)
    const opening = async () => (await records(dataDir, 'balances')).find((b) => b.accountId === CASH && b.kind === 'opening') ?? null
    const answer = async () => ((await json(join(dataDir, 'fi.json'))) as { settings: { budget: { cashStart?: string } } }).settings.budget.cashStart ?? null
    await expect.poll(async () => (await opening())?.amount ?? null).toBe(0)
    expect((await opening())!.date).toBe(start)
    await expect.poll(answer).toBe('set')

    // „Cofnij”: the opening goes, the proposal is back.
    await page.getByRole('status').filter({ hasText: 'Saldo Gotówki na start: 0 zł – ustawione' }).getByTestId('toast-action').click()
    await expect(offer).toBeVisible()
    await expect.poll(opening).toBeNull()
    await expect.poll(answer).toBeNull()

    // „×” refuses it for good: the numbers stay, the answer in fi.json.
    await offer.getByTestId('bridge-cash-start-close').click()
    await expect(offer).toHaveCount(0)
    await expect.poll(answer).toBe('kept')
    expect(await opening()).toBeNull()
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
