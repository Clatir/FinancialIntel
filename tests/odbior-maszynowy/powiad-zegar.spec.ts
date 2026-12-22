// Group „powiad” – a probe of the lab's clock: after a while running, `setClock` gives exactly the time written?
import { test } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { seedFolder } from '../e2e/seed'
import { startMachine, sleep } from './lab'

test('zegar laboratorium po setClock', async () => {
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-powiad-zegar-')), 'FinancialIntel')
  seedFolder(dataDir, {})
  const m = await startMachine({ dataDir, clock: '2026-12-27 10:00:00' })
  const now = () => m.app.evaluate(() => new Date().toString())
  try {
    console.log('start', await now())
    await sleep(60_000)
    console.log('po 60 s', await now())
    m.setClock('2026-12-27 17:58:00')
    await sleep(2000)
    console.log('setClock 17:58 +2 s', await now(), '| okno', await m.page.evaluate(() => new Date().toString()))
  } finally {
    await m.stop()
  }
})
