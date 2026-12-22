// Machine acceptance, group `sys`: two computers on one folder one after another (DA.37 – what one machine can show):
// A writes and goes to the tray, B works, A comes back; no conflict copies, no banner for a computer only in the tray.
// Never two writing at once (D2): the other computer „in the tray” is its presence file put back as it left it.
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { expect, test } from '@playwright/test'
import { records } from '../e2e/files'
import { log, startMachine, useState, type Machine } from './lab'
import { quickExpense, quickPage, quickState } from './sys-pomoc'

const P = 'sys-dwa'

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}

async function expense(m: Machine, amount: string, who: string) {
  await m.page.evaluate('window.fi.quickOpen()')
  await expect.poll(async () => (await quickState(m))?.visible).toBe(true)
  await quickExpense(await quickPage(m), amount, who)
  await expect.poll(async () => (await quickState(m))?.visible, { timeout: 10_000 }).toBe(false)
}

/**
 * Stops the app and puts its presence back as a computer left in the tray: its heartbeat a minute before the other
 * computer's start (`nextClock`, the app's faked clock), its last move 20 minutes before that.
 */
async function toTray(m: Machine, dataDir: string, name: string, nextClock: string) {
  const file = join(dataDir, '.presence', `${name}.json`)
  await m.closeToTray()
  await expect.poll(() => existsSync(file)).toBe(true)
  const kept = JSON.parse(readFileSync(file, 'utf8'))
  await m.stop()
  const at = new Date(`${nextClock.replace(' ', 'T')}+01:00`).getTime()
  const back = { ...kept, lastSeen: new Date(at - 60_000).toISOString(), activeAt: new Date(at - 21 * 60_000).toISOString() }
  writeFileSync(file, `${JSON.stringify(back, null, 2)}\n`)
  return back
}

test('DA.37 (symulacja): A dodaje i chowa do zasobnika, B pracuje, A wraca – zmiany w obie strony, bez banera i kopii konfliktu', async () => {
  const { dataDir } = useState('rok', P)
  const udA = join(mkdtempSync(join(tmpdir(), 'fi-sys-A-')), 'userData')
  const udB = join(mkdtempSync(join(tmpdir(), 'fi-sys-B-')), 'userData')
  const before = new Set(walk(dataDir).map((f) => relative(dataDir, f)))

  const a = await startMachine({ dataDir, userData: udA, machine: 'KOMPUTER-A', clock: '2026-12-22 10:00:00' })
  await expect(a.page.getByTestId('page-bridge')).toBeVisible({ timeout: 60_000 })
  await expense(a, '11,17', 'Na komputerze A')
  await expect.poll(async () => (await records(dataDir, 'transactions')).some((t) => t.amount === -1117)).toBe(true)
  const presA = await toTray(a, dataDir, 'KOMPUTER-A', '2026-12-22 14:00:00')
  log(P, `A: wpis 11,17, w zasobniku (obecność ${JSON.stringify(presA)})`)

  const b = await startMachine({ dataDir, userData: udB, machine: 'KOMPUTER-B', clock: '2026-12-22 14:00:00' })
  try {
    await expect(b.page.getByTestId('page-bridge')).toBeVisible({ timeout: 60_000 })
    await b.page.waitForTimeout(3000)
    const banner = await b.page.getByTestId('banner-other').count()
    await b.page.getByTestId('nav-operations').click()
    await expect(b.page.getByTestId('operation-row').filter({ hasText: 'Na komputerze A' })).toHaveCount(1)
    await b.page.getByTestId('nav-sync').click()
    const machines = await b.page.getByTestId('sync-machine').allInnerTexts()
    log(P, `B: baner „w użyciu na” ${banner ? 'JEST' : 'brak'}; Synchronizacja: ${JSON.stringify(machines)}; wpis A widoczny`)
    expect(banner).toBe(0)
    await expense(b, '22,29', 'Na komputerze B')
    await expect.poll(async () => (await records(dataDir, 'transactions')).some((t) => t.amount === -2229)).toBe(true)
    log(P, `B: powiadomienia ${JSON.stringify((await b.notes()).map((n) => n.title))}`)
  } finally {
    await toTray(b, dataDir, 'KOMPUTER-B', '2026-12-22 18:00:00')
  }

  const a2 = await startMachine({ dataDir, userData: udA, machine: 'KOMPUTER-A', clock: '2026-12-22 18:00:00' })
  try {
    await expect(a2.page.getByTestId('page-bridge')).toBeVisible({ timeout: 60_000 })
    await a2.page.waitForTimeout(3000)
    const banner = await a2.page.getByTestId('banner-other').count()
    await a2.page.getByTestId('nav-operations').click()
    await expect(a2.page.getByTestId('operation-row').filter({ hasText: 'Na komputerze B' })).toHaveCount(1)
    log(P, `A po powrocie: wpis B widoczny, baner ${banner ? 'JEST' : 'brak'}`)
    expect(banner).toBe(0)
    const tx = (await records(dataDir, 'transactions')).filter((t) => t.amount === -1117 || t.amount === -2229)
    log(P, `wpisy: ${JSON.stringify(tx.map((t) => ({ amount: t.amount, updatedBy: t.updatedBy })))}`)
    expect(tx.map((t) => t.updatedBy).sort()).toEqual(['KOMPUTER-A', 'KOMPUTER-B'])
  } finally {
    await a2.stop()
  }
  const added = walk(dataDir).map((f) => relative(dataDir, f)).filter((f) => !before.has(f) && !f.startsWith('.history') && !f.startsWith('.presence'))
  const copies = added.filter((f) => /-KOMPUTER-|zewnetrzna/i.test(f))
  log(P, `nowe pliki w folderze (bez .history i .presence): ${JSON.stringify(added)}; kopie konfliktu: ${JSON.stringify(copies)}`)
  expect(copies).toEqual([])
})
