import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { warsawNow } from '../../src/shared/calc/dates'
import { launch } from './app'
import { json } from './files'
import { seedFolder, zl } from './seed'

const MBANK = '01KDEFACC00000000000000001'

// The game's freezing in the background went with its layer (B3, T729): its two tests here – a computer in the tray
// freezes nothing, the first freezing waits after the folder's opening – with it.

test('dwa komputery (1.5.3, N20, F21): baner tylko dla komputera w użyciu, w Synchronizacji – w użyciu / w zasobniku i ostatnia zmiana', async () => {
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-presence-')), 'FinancialIntel')
  const { date: today } = warsawNow()
  // An operation the laptop wrote: the newest change from another computer.
  seedFolder(dataDir, { records: { transactions: [{ date: today, accountId: MBANK, amount: -zl(12), counterparty: 'Kiosk', updatedBy: 'LAPTOP', updatedAt: '2026-10-18T19:05:00.000Z' }] } })
  const now = Date.now()
  const presence = (name: string, data: Record<string, unknown>) => {
    mkdirSync(join(dataDir, '.presence'), { recursive: true })
    writeFileSync(join(dataDir, '.presence', `${name}.json`), `${JSON.stringify({ machine: name, lastSeen: new Date(now).toISOString(), appVersion: '1.5.3', ...data }, null, 2)}\n`)
  }
  // The laptop used a minute ago; the desktop in the tray (its last move 20 minutes ago).
  presence('LAPTOP', { activeAt: new Date(now - 60_000).toISOString() })
  presence('DESKTOP', { activeAt: new Date(now - 20 * 60_000).toISOString() })
  const { app, page, errors } = await launch({ dataDir })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await expect(page.getByTestId('banner-other')).toContainText('w użyciu na: LAPTOP')
    await expect(page.getByTestId('banner-other')).not.toContainText('DESKTOP')
    // This computer says it is in use.
    await expect.poll(async () => typeof (await json(join(dataDir, '.presence', 'E2E-PC.json')).catch(() => ({}))).activeAt).toBe('string')

    await page.getByTestId('nav-sync').click()
    await expect(page.locator('[data-testid="sync-machine"][data-in-use="yes"]')).toContainText('LAPTOP – w użyciu')
    await expect(page.locator('[data-testid="sync-machine"][data-in-use="no"]')).toContainText('DESKTOP – w zasobniku')
    await expect(page.getByTestId('sync-last-remote')).toContainText('LAPTOP')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
