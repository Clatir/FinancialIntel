/**
 * Group „powiad” – notifications of the day's budget and the envelopes from quick entries (PM.30, SY.17 – the limits):
 * the persona `rok` on 21.12.2026 (Na dziś zostało 74,13 zł z 86,13 zł at the start), the main window in the tray, its
 * sound of the alarm caught in the window (AudioContext's oscillators – real sound is the user's to hear).
 */
import { expect, test, type Page } from '@playwright/test'
import { startMachine, useState, sleep, type Machine } from './lab'
import { since, step, titles, waitNotes, started } from './powiad-pomoc'

const P = 'powiad-limity'
const results: Record<string, unknown> = {}
const note = (k: string, v: unknown) => {
  results[k] = v
  console.log(`[${P}] ${k}:`, JSON.stringify(v))
}

async function toTray(m: Machine): Promise<void> {
  await m.closeToTray()
  await expect.poll(() => m.windows().then((w) => w.filter((x) => x.visible && !/quick/.test(x.url)).length), { timeout: 10_000 }).toBe(0)
}

/** A quick entry (the global shortcut's window): an expense of `zl` in a category, saved. */
async function quickExpense(m: Machine, zl: string, counterparty: string, categoryId: string): Promise<string> {
  await m.page.evaluate('window.fi.quickOpen()')
  let quick: Page | undefined
  await expect.poll(() => (quick = m.app.windows().find((w) => w.url().includes('quick=1')))).toBeTruthy()
  const q = quick!
  await expect(q.getByTestId('quick-amount')).toBeVisible()
  await q.getByTestId('quick-amount').click()
  await q.getByTestId('quick-amount').fill(zl)
  await q.getByTestId('quick-amount').press('Tab')
  await q.getByTestId('quick-counterparty').fill(counterparty)
  try {
    await q.evaluate('document.activeElement?.blur?.()')
    await q.getByTestId('quick-category').click({ timeout: 10_000 })
    const list = q.getByTestId('quick-category-list').first()
    await list.waitFor({ timeout: 10_000 })
    await list.locator(`[role="option"][data-id="${categoryId}"]`).first().click({ timeout: 10_000 })
    await list.waitFor({ state: 'detached', timeout: 10_000 })
  } catch (e) {
    await q.screenshot({ path: `/tmp/fi-odbior/zrzuty/powiad-limity-quick-${zl}.png` }).catch(() => undefined)
    throw e
  }
  const preview = (await q.getByTestId('quick-preview').innerText().catch(() => '')).replace(/\s+/g, ' ')
  await q.getByTestId('quick-save').click({ timeout: 10_000 })
  await expect.poll(() => m.windows().then((w) => w.some((x) => /quick/.test(x.url) && x.visible)), { timeout: 15_000 }).toBe(false)
  return preview
}

/** The alarm's sound in the main window: oscillators started (alarm – its notes), counted with their moment. */
async function catchSounds(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as any
    w.__sounds = []
    // The alarm: square waves (440 and 330 Hz); the entry's blip – sine.
    const orig = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (this: OscillatorNode, when?: number) {
      w.__sounds.push(`${this.type}:${Math.round(this.frequency.value)}`)
      return orig.call(this, when)
    }
  })
}
const sounds = (page: Page) => page.evaluate(() => ((window as any).__sounds as string[]).length)
const soundsSince = (page: Page, from: number) => page.evaluate((f) => ((window as any).__sounds as string[]).slice(f), from)

async function energy(m: Machine): Promise<string> {
  await m.trayClick()
  await sleep(1500)
  const t = (await m.page.getByTestId('bridge-energy').first().innerText().catch(() => '')).replace(/\s+/g, ' ')
  return t
}

test('powiadomienia budżetu na dziś i kopert – szybkie wpisy', async () => {
  test.setTimeout(30 * 60_000)
  const { dataDir } = useState('rok', P)
  // Sounds on (the alarm's sound is caught in the window); the briefing off – it comes only when the window opens.
  const config = { prefs: { sounds: { enabled: true, volume: 0.5 }, notify: { briefing: false } } }
  const m = started(await startMachine({ dataDir, clock: '2026-12-21 10:00:00', config }), '2026-12-21 10:00:00')
  try {
    await catchSounds(m.page)
    await expect.poll(() => m.notes().then((n) => n.length), { timeout: 90_000 }).toBeGreaterThan(0)
    await sleep(3000)
    note('start', (await m.notes()).map((n) => `${n.title} | ${n.body}`))
    note('start-energy', await energy(m))
    await toTray(m)

    const round = async (key: string, zl: string, who: string, cat: string, want: RegExp | null) => {
      const from = (await m.notes()).length
      const s0 = await sounds(m.page)
      const preview = await quickExpense(m, zl, who, cat)
      const fresh = await waitNotes(m, from, want, 80_000)
      note(key, { preview, notes: fresh.map((n) => `${n.title} | ${n.body}`), oscillators: await soundsSince(m.page, s0) })
      return fresh
    }
    // 1. Jedzenie 60 zł: today's budget below 20% of the allowance.
    let fresh = await round('low-daily', '60', 'BIEDRONKA 1234', '01KDEFCAT00000000000000101', /na wyczerpaniu/)
    expect.soft(fresh.find((n) => n.title === 'Budżet na dziś na wyczerpaniu')?.body).toMatch(/^Zostało 14,13 zł z 86,13 zł/)
    note('low-daily-energy', await energy(m))
    note('low-daily-click', await (async () => {
      await m.clickNote('Budżet na dziś na wyczerpaniu')
      await sleep(1500)
      return (await m.page.getByTestId('page-title').first().innerText()).trim()
    })())
    await toTray(m)
    // 2. Zdrowie 75 zł (planned, 49,51 of 150): above 80%.
    fresh = await round('env-80', '75', 'APTEKA TESTOWA', '01KDEFCAT00000000000000501', /Zdrowie/)
    expect.soft(fresh.find((n) => /Zdrowie/.test(n.title))?.title).toBe('Koperta Zdrowie ponad 80%')
    expect.soft(fresh.find((n) => /Zdrowie/.test(n.title))?.body).toBe('Zostało 25,49 zł z 150,00 zł.')
    // 3. Zdrowie 30 zł more: overrun – an alarm.
    fresh = await round('env-100', '30', 'APTEKA TESTOWA', '01KDEFCAT00000000000000501', /Zdrowie/)
    expect.soft(fresh.find((n) => /Zdrowie/.test(n.title))?.title).toBe('Koperta Zdrowie przekroczona')
    expect.soft(fresh.find((n) => /Zdrowie/.test(n.title))?.body).toMatch(/^Wydane 154,51 zł z 150,00 zł/)
    note('env-100-click', await (async () => {
      await m.clickNote('Koperta Zdrowie przekroczona')
      await sleep(1500)
      const t = (await m.page.getByTestId('page-title').first().innerText()).trim()
      await m.shot('powiad-PM30-plan-miesiaca')
      return t
    })())
    await toTray(m)
    // 4. Jedzenie 20 zł: over today's allowance – an alarm.
    fresh = await round('daily-over', '20', 'ZABKA Z1234', '01KDEFCAT00000000000000101', /Przydział dnia/)
    expect.soft(fresh.find((n) => n.title === 'Przydział dnia przekroczony')?.body).toMatch(/^Ponad przydział o 5,87 zł/)
    note('daily-over-energy', await energy(m))
    await toTray(m)
    // 5. Rozrywka i hobby 460 zł (a daily envelope of 450): over its share – gently, no alarm.
    fresh = await round('daily-env', '460', 'KINO TESTOWE', '01KDEFCAT00000000000000601', /Rozrywka/)
    expect.soft(fresh.find((n) => /Rozrywka/.test(n.title))?.title).toBe('Koperta Rozrywka i hobby ponad podział')
    // No repeat a minute later (each once).
    fresh = await step(m, P, '2026-12-21 12:00:00', null)
    note('again', titles(fresh))
    // Switched off (low, overrun): Zwierzęta 75 zł (130,71 of 200 – over) – nothing.
    await m.page.evaluate(() => (window as any).fi.setMachinePrefs({ notify: { low: false, overrun: false } }))
    fresh = await round('off', '75', 'ZOOPLUS', '01KDEFCAT00000000000000401', null)
    const all = await m.notes()
    const counts: Record<string, number> = {}
    for (const n of all) counts[n.title] = (counts[n.title] ?? 0) + 1
    note('counts', counts)
    note('sent', await m.page.evaluate(() => localStorage.getItem('fi.notify.sent')))
    void since
  } finally {
    console.log(`[${P}] WYNIKI`, JSON.stringify(results, null, 1))
    await m.stop()
  }
})
