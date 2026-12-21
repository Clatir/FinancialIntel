import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { launch } from './app'

/** Many saved layouts in the smallest window: the „Układ” menu scrolls, its default layout stays reachable. */
test('menu „Układ” mieści się w najmniejszym oknie i przewija się do układu domyślnego', async () => {
  const first = await launch()
  await expect(first.page.getByTestId('layout-menu')).toBeVisible()
  await first.app.close()
  const file = join(first.dataDir, 'fi.json')
  const fi = JSON.parse(readFileSync(file, 'utf8'))
  fi.settings.layoutPresets = Array.from({ length: 14 }, (_, i) => ({
    id: `01KD00000000000000000000${String(i + 10)}`,
    name: `Układ ${i + 1}`,
    page: 'bridge',
    panels: { 'bridge:Koperty': { hidden: true } },
    columns: {}
  }))
  writeFileSync(file, JSON.stringify(fi))

  const { app, page, errors } = await launch({ dataDir: first.dataDir, userData: first.userData })
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setSize(1024, 640))
  await expect.poll(() => page.evaluate<number>('window.innerHeight')).toBeLessThanOrEqual(640)
  await page.getByTestId('layout-menu').click()
  const body = page.getByTestId('layout-menu-body')
  await expect(body.getByTestId('layout-preset')).toHaveCount(14)
  // The panels' list keeps its height – the whole menu scrolls, not the list squeezed to its frame.
  const firstPanel = body.getByTestId('layout-panel').first()
  const list = firstPanel.locator('xpath=ancestor::div[1]')
  const size = await list.evaluate((el) => ({ shown: el.clientHeight, whole: el.scrollHeight }))
  expect(size.shown).toBeGreaterThanOrEqual(Math.min(size.whole, 258))
  await expect(firstPanel).toBeInViewport()
  const box = (await body.boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(await page.evaluate<number>('window.innerHeight'))
  await body.evaluate((el) => el.scrollTo(0, el.scrollHeight))
  await expect(body.getByTestId('layout-reset-page')).toBeInViewport()
  expect(errors).toEqual([])
  await app.close()
})
