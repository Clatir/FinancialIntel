// B3 (1.25.0, D113, T715, T728–T733): the game's layer hidden. Before, this file tested Dowództwo – the days frozen in
// the background, the promotion's screen, the week's mission in the briefing, the freezing question after a gap in the
// imports, the backlog frozen in portions. Now none of it: no Dowództwo (Ctrl+8 free), no celebration nor question, the
// game's files in the folder untouched and nothing new written; the budget's warnings stay.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { addDays, addMonths, warsawNow } from '../../src/shared/calc/dates'
import { gameMonthId } from '../../src/shared/calc/game'
import { launch } from './app'
import { json, records } from './files'
import { seedFolder, zl } from './seed'

const MBANK = '01KDEFACC00000000000000001'
const FOOD = '01KDEFCAT00000000000000100'

test('gra ukryta: bez Dowództwa i okien gry, game/*.json nietknięte, Ctrl+8 wolne; ostrzeżenia budżetu zostają', async () => {
  const { date: today, month } = warsawNow()
  const budget = `${addMonths(month, -3)}-01`
  // The game started 32 days ago and a gap in the imports – before B3 the days froze on opening (a promotion's screen)
  // or waited with the question; one month of it frozen by an earlier version.
  const start = addDays(today, -32)
  const old = addMonths(month, -2)
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-game-off-')), 'FinancialIntel')
  seedFolder(dataDir, {
    settings: (s) => ({
      ...s,
      budget: { ...s.budget, start: budget },
      layers: { ...s.layers, assumedCosts: zl(3000) },
      game: { ...s.game, start },
      import: { ...s.import, lastImport: { [MBANK]: `${addDays(today, -8)}T08:00:00.000Z` }, coveredTo: { [MBANK]: addDays(today, -9) } }
    }),
    records: {
      balances: [{ date: budget, accountId: MBANK, kind: 'opening', amount: zl(40000) }],
      months: [{ month: addMonths(month, -3), salary: zl(4000), envelopes: { [FOOD]: zl(1500) } }],
      game: [{ id: gameMonthId(old), month: old, promotions: [{ id: '01KB3000000000000000000001', at: '2026-01-01T00:00:00.000Z', rank: 'ensign', change: 'up', day: null }] }],
      // A purchase in tonight's quiet hours, its note in the log: the night's mark and the warning stay (not the game's).
      transactions: [{ date: today, time: '23:30', accountId: MBANK, amount: -zl(30), categoryId: FOOD, counterparty: 'Nocny sklep', logNote: 'zapomniałem' }]
    }
  })
  const before = await records(dataDir, 'game')
  const { app, page, dataDir: dir, errors } = await launch({ dataDir })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    // The old version froze the days within a second or two of opening.
    await page.waitForTimeout(3000)
    await expect(page.getByTestId('celebration')).toHaveCount(0)
    await expect(page.getByTestId('freeze-ask')).toHaveCount(0)
    await expect(page.getByTestId('nav-command')).toHaveCount(0)
    await expect(page.locator('[data-testid="briefing-item"][data-kind="mission"]')).toHaveCount(0)
    await expect(page.getByTestId('ship-class')).toHaveCount(0)

    // The game's files: the same, none new; its start in fi.json unchanged.
    expect(await records(dir, 'game')).toEqual(before)
    expect((await json(join(dir, 'fi.json'))).settings.game.start).toBe(start)

    // Ctrl+8 is free: nothing opens.
    await page.getByTestId('nav-operations').click()
    await expect(page.getByTestId('page-operations')).toBeVisible()
    await page.keyboard.press('Control+8')
    await page.waitForTimeout(300)
    await expect(page.getByTestId('page-operations')).toBeVisible()
    await expect(page.getByTestId('page-command')).toHaveCount(0)

    // Ustawienia → „Rezerwy i limity”: „Limity i ostrzeżenia” with the envelope's alert, none of the game's thresholds.
    await page.keyboard.press('Control+,')
    await page.getByTestId('settings-tab-layers').click()
    await expect(page.getByTestId('settings-tab-layers')).toContainText('Rezerwy i limity')
    await expect(page.getByTestId('settings-limits')).toContainText('Limity i ostrzeżenia')
    await expect(page.getByTestId('game-serious-pct')).toBeVisible()
    for (const id of ['settings-game', 'game-promote-days', 'game-window-days', 'game-demote', 'game-mission-days']) await expect(page.getByTestId(id)).toHaveCount(0)
    await page.getByTestId('game-serious-pct').fill('35')
    await page.getByTestId('game-serious-pct').press('Tab')
    await expect.poll(async () => (await json(join(dir, 'fi.json'))).settings.game.seriousEnvelopePct).toBe(35)
    // Still nothing of the game written.
    expect(await records(dir, 'game')).toEqual(before)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
