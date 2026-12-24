// 1.29.0 (D167, W8 and A5) on the phone: the account's balance confirmed on Pulpit with a tap („Zgadza się”, „Inna kwota”),
// a household member's money given back by hand with a tap – with „Cofnij”; the second tap of a double tap never acts on the
// row that moved up under the finger.
import type { Page } from '@playwright/test'
import { expect, test } from './page-errors'
import { addDays, addMonths, warsawNow } from '../../src/shared/calc/dates'
import { CASH_ACCOUNT_ID, MBANK_ACCOUNT_ID, XTB_WALLET_ACCOUNT_ID } from '../../src/shared/schema/budget'
import { startPhoneServer, seedDrive, zl, type PhoneServer } from './server'

const FOLDER = 'FinancialIntel'
const GROCERIES = '01KDEFCAT00000000000000101'
const TATA = '01KD167PERS000000000000001'
const OLA = '01KD167PERS000000000000002'
const IKEA = '01KD167TE40000000000000001'
const APTEKA = '01KD167TE40000000000000002'

let srv: PhoneServer

test.beforeEach(async ({ page }) => {
  srv = await startPhoneServer()
  const { date: today, month } = warsawNow()
  const start = `${addMonths(month, -1)}-01`
  const person = (id: string, name: string) => ({ id, name, bankNames: [], inflow: 'advance', archived: false, via: null, opening: { owed: 0, deposit: 0 } })
  const purchase = (id: string, back: number, amount: number, counterparty: string, memberId: string) => ({ id, date: addDays(today, -back), accountId: MBANK_ACCOUNT_ID, amount: -zl(amount), categoryId: GROCERIES, counterparty, refundable: true, memberId })
  seedDrive(srv.drive, FOLDER, {
    settings: (s) => ({
      ...s,
      budget: { ...s.budget, start },
      household: { ...s.household, since: start, assignFrom: start, members: [...s.household.members, person(TATA, 'Tata'), person(OLA, 'Ola')] }
    }),
    records: {
      balances: [
        { date: start, accountId: MBANK_ACCOUNT_ID, kind: 'opening', amount: zl(5000) },
        { date: start, accountId: XTB_WALLET_ACCOUNT_ID, kind: 'opening', amount: zl(300) }
      ],
      transactions: [purchase(IKEA, 3, 480, 'IKEA', TATA), purchase(APTEKA, 2, 40, 'Apteka', OLA)]
    }
  })
  await page.addInitScript((cfg) => {
    window.__FI_PHONE_TEST__ = cfg
  }, { graphBase: `${srv.url}/v1.0`, authority: `${srv.url}/v1.0`, version: '1.29.0-test' })
})

test.afterEach(async () => {
  await srv.close()
})

async function connect(page: Page): Promise<void> {
  await page.goto(`${srv.url}/index.html`)
  await page.getByTestId('phone-client-id').fill('0a1b2c3d-1111-2222-3333-444455556666')
  await page.getByTestId('phone-signin').click()
  await page.getByTestId('phone-folder-connect').click()
  await expect(page.getByTestId('page-bridge')).toBeVisible()
}

const drive = (dir: string) =>
  srv.drive
    .files(FOLDER)
    .filter((f) => f.startsWith(`${dir}/`))
    .map((f) => JSON.parse(srv.drive.read(`${FOLDER}/${f}`)!) as Record<string, unknown>)
const confirmed = () => drive('balances').filter((b) => b.kind === 'confirmation').map((b) => [b.accountId, b.amount])
const toast = (page: Page, text: string) => page.getByTestId('toast').filter({ hasText: text })

test('Saldo na Pulpicie: „Zgadza się” i „Cofnij”, dwa szybkie dotknięcia – jedno konto, „Inna kwota” z pytaniem przy różnicy', async ({ page }) => {
  await connect(page)
  const row = (name: string) => page.locator(`[data-testid="bridge-balance-row"][data-name="${name}"]`)
  const match = row('mBank').getByTestId('bridge-balance-match')
  await expect(row('mBank').getByTestId('bridge-balance-now')).toHaveText('4 480,00 zł')
  // A finger's height, both buttons as wide.
  const [a, b] = [(await match.boundingBox())!, (await row('mBank').getByTestId('bridge-balance-other').boundingBox())!]
  expect(a.height).toBeGreaterThanOrEqual(44)
  expect(Math.abs(a.width - b.width)).toBeLessThan(2)

  await match.scrollIntoViewIfNeeded()
  const at = (await match.boundingBox())!
  await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2)
  await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2)
  await expect(row('mBank')).toHaveCount(0)
  await expect(row('Portfel XTB')).toBeVisible()
  await expect.poll(confirmed, { timeout: 20_000 }).toEqual([[MBANK_ACCOUNT_ID, zl(4480)]])
  await toast(page, 'mBank: saldo potwierdzone').getByTestId('toast-action').tap()
  await expect(row('mBank')).toBeVisible()
  await expect.poll(confirmed, { timeout: 20_000 }).toEqual([])

  // „Inna kwota”: the field in the buttons' place – no words of a keyboard; a difference asks first.
  await row('Portfel XTB').getByTestId('bridge-balance-other').tap()
  const amount = row('Portfel XTB').getByTestId('bridge-balance-amount')
  await expect(amount).toBeFocused()
  await expect(row('Portfel XTB')).not.toContainText('Enter')
  await amount.fill('250')
  await row('Portfel XTB').getByTestId('bridge-balance-confirm').tap()
  await expect(row('Portfel XTB').getByTestId('confirm-ask')).toContainText('−50,00 zł')
  // Another amount typed: the question was about the one before.
  await amount.tap()
  await amount.fill('260')
  await expect(row('Portfel XTB').getByTestId('confirm-ask')).toHaveCount(0)
  await row('Portfel XTB').getByTestId('bridge-balance-confirm').tap()
  await expect(row('Portfel XTB').getByTestId('confirm-ask')).toContainText('−40,00 zł')
  await row('Portfel XTB').getByTestId('confirm-ask-yes').tap()
  await expect(row('Portfel XTB')).toHaveCount(0)
  await expect.poll(confirmed, { timeout: 20_000 }).toEqual([[XTB_WALLET_ACCOUNT_ID, zl(260)]])
  await expect.poll(() => drive('transactions').filter((t) => t.kind === 'correction').map((t) => t.amount), { timeout: 20_000 }).toEqual([-zl(40)])
})

test('Domownik oddaje gotówkę na telefonie: cały dług jednym dotknięciem, „Inna kwota…” w miejscu, „Cofnij”; w Nadchodzących to samo', async ({ page }) => {
  await connect(page)
  const person = (name: string) => page.getByTestId('bridge-member').filter({ hasText: name })
  const cash = () => drive('transactions').filter((t) => t.accountId === CASH_ACCOUNT_ID).map((t) => [t.memberId, t.amount, t.covers])
  const whole = person('Tata').getByTestId('bridge-member-cash')
  await expect(whole).toHaveText('Oddał(a) 480,00 zł gotówką')
  expect((await whole.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await whole.scrollIntoViewIfNeeded()
  const at = (await whole.boundingBox())!
  // The next person moves up under the second tap – it pays nothing back.
  await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2)
  await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2)
  await expect(person('Tata')).toHaveCount(0)
  await expect(person('Ola').getByTestId('bridge-member-cash')).toHaveText('Oddał(a) 40,00 zł gotówką')
  await expect.poll(cash, { timeout: 20_000 }).toEqual([[TATA, zl(480), [IKEA]]])
  await toast(page, 'Oddane gotówką (Tata): 480,00 zł.').getByTestId('toast-action').tap()
  await expect(whole).toBeVisible()
  await expect.poll(cash, { timeout: 20_000 }).toEqual([])

  await person('Tata').getByTestId('bridge-member-other').tap()
  const amount = person('Tata').getByTestId('bridge-member-amount')
  await expect(amount).toBeFocused()
  await amount.fill('200')
  await person('Tata').getByTestId('bridge-member-confirm').tap()
  await expect(toast(page, 'Oddane gotówką (Tata): 200,00 zł – zwrot do przypisania: 200,00 zł.')).toBeVisible()
  // Money of his waits to be assigned: the editor from now on.
  await expect(person('Tata').getByTestId('bridge-member-repay')).toHaveText('Oddał(a) gotówką…')
  await expect.poll(cash, { timeout: 20_000 }).toEqual([[TATA, zl(200), []]])

  await page.getByTestId('phone-nav-more').tap()
  await page.getByTestId('phone-more-radar').tap()
  const ola = page.locator('[data-testid="radar-member"][data-member="Ola"]')
  // No quicker than a person: a tap within 0,9 s of the last one that wrote is its echo.
  await page.waitForTimeout(1000)
  await ola.getByTestId('radar-member-cash').tap()
  await expect(ola).toHaveCount(0)
  await expect.poll(() => cash().filter(([m]) => m === OLA), { timeout: 20_000 }).toEqual([[OLA, zl(40), [APTEKA]]])
})
