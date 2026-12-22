// A probe of the lab itself: the clock, the recorded tray and notifications work (not a point of the acceptance).
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { seedFolder } from '../e2e/seed'
import { startMachine } from './lab'

test('sonda laboratorium', async () => {
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-sonda-')), 'FinancialIntel')
  seedFolder(dataDir, { settings: (s) => ({ ...s, budget: { ...s.budget, start: '2026-11-01' } }) })
  const m = await startMachine({ dataDir, clock: '2026-12-21 10:00:00' })
  try {
    await expect.poll(() => m.page.evaluate(() => new Date().toISOString())).toContain('2026-12-21T09:')
    console.log('menu', await m.menuLabels())
    console.log('tooltip', await m.tooltip())
    console.log('shortcuts', await m.shortcuts())
    await m.closeToTray()
    await expect.poll(() => m.notes().then((n) => n.length)).toBeGreaterThan(0)
    console.log('notes', await m.notes())
    console.log('windows', await m.windows())
  } finally {
    await m.stop()
  }
})
