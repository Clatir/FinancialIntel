// T905: a mark in the operations' list is one line – „domownik · do oddania” broke into two and was cut at the top and the
// bottom in a 1280 px window; too little room cuts it sideways, the whole text in its hint.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { addMonths, warsawNow } from '../../src/shared/calc/dates'
import { launch } from './app'
import { seedFolder, zl } from './seed'

const ACC = '01KDEFACC00000000000000001'
const GROCERIES = '01KDEFCAT00000000000000101'
const MAMA = '01KMEMMAMA0000000000000001'

test('znacznik „domownik · do oddania” w jednej linii, ucięty tylko w poziomie, z całym tekstem w podpowiedzi', async () => {
  const { month, date } = warsawNow()
  const start = `${addMonths(month, -1)}-01`
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-marks-')), 'FinancialIntel')
  seedFolder(dataDir, {
    settings: (s) => ({
      ...s,
      budget: { ...s.budget, start },
      household: { since: start, members: [...s.household.members, { id: MAMA, name: 'Mama', bankNames: [], inflow: 'income', archived: false, via: null, opening: { owed: 0, deposit: 0 } }] }
    }),
    records: {
      balances: [{ date: start, accountId: ACC, kind: 'opening', amount: zl(20000) }],
      transactions: [{ date, accountId: ACC, amount: -zl(60), categoryId: GROCERIES, counterparty: 'Apteka', refundable: true, memberId: MAMA }]
    }
  })
  const { app, page, errors } = await launch({ dataDir })
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(1280, 800))
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.keyboard.press('Control+2')
    await expect(page.getByTestId('page-operations')).toBeVisible()
    const row = page.getByTestId('operation-row').filter({ hasText: 'Apteka' })
    const mark = row.locator('[title="domownik · do oddania"]')
    await expect(mark).toBeVisible()
    const box = await mark.evaluate((el) => {
      const text = el.firstElementChild ?? el
      const range = el.ownerDocument.createRange()
      range.selectNodeContents(text)
      return { badge: el.getBoundingClientRect().height, lines: new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size, over: text.scrollHeight - text.clientHeight, cut: text.scrollWidth - text.clientWidth, nowrap: el.ownerDocument.defaultView!.getComputedStyle(el).whiteSpace }
    })
    expect(box.lines).toBe(1)
    expect(box.badge).toBeLessThanOrEqual(20.5)
    expect(box.over).toBeLessThanOrEqual(1)
    // The wider „Oznaczenia” (D149): the whole mark at 1280 px.
    expect(box.cut).toBeLessThanOrEqual(0)
    expect(box.nowrap).toBe('nowrap')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
