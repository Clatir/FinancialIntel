/**
 * Group „powiad” – DO.20 in detail: a payout's notification clicked with the window in the tray (does the delivery's
 * window open – a MutationObserver logs it appearing and going), and three payouts at once in the tray (every
 * notification recorded for 90 s). Twice each.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { startMachine, useState, sleep, type Machine } from './lab'
import { since, waitNotes } from './powiad-pomoc'

const P = 'powiad-dok'

function payout(ictjDir: string, id: string, amount: number): void {
  const date = '2026-12-21'
  const p = { schemaVersion: 1, id, createdAt: `${date}T19:00:00.000Z`, updatedAt: `${date}T19:00:00.000Z`, kind: 'withdrawal', date, amount, pool: 'current', note: '', categoryId: null, goal: null }
  mkdirSync(join(ictjDir, 'payouts', '2026'), { recursive: true })
  writeFileSync(join(ictjDir, 'payouts', '2026', `${date}_${id}.json`), `${JSON.stringify(p, null, 2)}\n`)
}

async function toTray(m: Machine): Promise<void> {
  await m.closeToTray()
  await expect.poll(() => m.windows().then((w) => w.filter((x) => x.visible).length), { timeout: 10_000 }).toBe(0)
}

test('DO.20 – klik z zasobnika i trzy wypłaty naraz', async () => {
  test.setTimeout(20 * 60_000)
  const { dataDir, ictjDir } = useState('rok', P)
  const m = await startMachine({ dataDir, clock: '2026-12-21 10:00:00', env: { FI_ICTJ_DIR: ictjDir! }, config: { prefs: { sounds: { enabled: false }, notify: { briefing: false } } } })
  try {
    await expect.poll(() => m.notes().then((n) => n.length), { timeout: 90_000 }).toBeGreaterThan(0)
    await sleep(3000)
    await m.page.evaluate(() => {
      const w = window as any
      w.__dlg = []
      let was = false
      new MutationObserver(() => {
        const now = !!document.querySelector('[data-testid="docking-dialog"]')
        if (now !== was) w.__dlg.push(`${now ? 'open' : 'close'}@${Date.now()}`)
        was = now
      }).observe(document.body, { childList: true, subtree: true })
    })
    for (const [i, id] of ['01KAZ70000000000000000Q001', '01KAZ70000000000000000Q002'].entries()) {
      await toTray(m)
      const from = (await m.notes()).length
      payout(ictjDir!, id, 2100 + i * 100)
      const fresh = await waitNotes(m, from, /ICTTJ/, 50_000)
      await m.page.evaluate(() => ((window as any).__dlg.length = 0))
      const t = Date.now()
      await m.clickNote(from)
      await sleep(8000)
      console.log(`[${P}] klik z zasobnika ${i}:`, JSON.stringify({ notes: fresh.map((n) => n.title + ' | ' + n.body), dlg: await m.page.evaluate((t0) => (window as any).__dlg.map((s: string) => s.replace(/@(\d+)/, (_, x) => `+${Number(x) - t0}ms`)), t), now: await m.page.getByTestId('docking-dialog').count() }))
      if (await m.page.getByTestId('docking-dialog').count()) await m.page.keyboard.press('Escape')
    }
    for (const run of [0, 1]) {
      await toTray(m)
      const from = (await m.notes()).length
      for (let k = 0; k < 3; k++) payout(ictjDir!, `01KAZ70000000000000000R${run}0${k}`, 300 + k)
      await sleep(90_000)
      console.log(`[${P}] trzy naraz ${run}:`, JSON.stringify((await since(m, from)).map((n) => `${n.title} | ${n.body} | ${n.at}`)))
      console.log(`[${P}] klucze ${run}:`, await m.page.evaluate((r) => Object.keys(JSON.parse(localStorage.getItem('fi.notify.sent') ?? '{}')).filter((k) => k.includes(`R${r}0`)), run))
      console.log(`[${P}] status ${run}:`, JSON.stringify(m.errors))
    }
  } finally {
    await m.stop()
  }
})
