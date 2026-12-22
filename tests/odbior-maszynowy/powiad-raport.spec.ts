/**
 * Group „powiad” – RY.10 (the week's report on Sunday from 18:00, a week chosen on Wednesday not kept) and SY.18's
 * installment 3 days late, with the clock set exactly (setClockExact – the lab's setClock adds the time run).
 */
import { expect, test } from '@playwright/test'
import { startMachine, sleep, type Machine } from './lab'
import { appClock, prepareTerminy, screenAfterClick, step, titles, started } from './powiad-pomoc'

const P = 'powiad-raport'
const results: Record<string, unknown> = {}
const note = (k: string, v: unknown) => {
  results[k] = v
  console.log(`[${P}] ${k}:`, JSON.stringify(v))
}

async function toTray(m: Machine): Promise<void> {
  await m.closeToTray()
  await expect.poll(() => m.windows().then((w) => w.filter((x) => x.visible).length), { timeout: 10_000 }).toBe(0)
}

const panelHead = async (m: Machine) => (await m.page.getByTestId('reports-watch').innerText()).split('\n')[0]

test('raport tygodnia w niedzielę od 18:00 i rata po terminie', async () => {
  test.setTimeout(20 * 60_000)
  const { dataDir } = prepareTerminy(P)
  const m = started(await startMachine({ dataDir, clock: '2026-12-23 17:00:00', config: { prefs: { sounds: { enabled: false }, notify: { briefing: false } } } }), '2026-12-23 17:00:00')
  try {
    await expect.poll(() => m.notes().then((n) => n.length), { timeout: 90_000 }).toBeGreaterThan(0)
    await sleep(3000)
    note('start', (await m.notes()).map((n) => `${n.title} | ${n.body}`))
    // Wednesday: Raporty → Raport tygodnia moved 3 weeks back.
    await m.page.locator('nav').getByText('Raporty', { exact: true }).click()
    await m.page.getByTestId('page-reports').getByText('Raport tygodnia', { exact: true }).first().click()
    note('wed-default', await panelHead(m))
    for (let i = 0; i < 3; i++) await m.page.getByTestId('reports-watch-prev').click()
    note('wed-back3', await panelHead(m))
    await toTray(m)

    let fresh = await step(m, P, '2026-12-27 17:58:00', null)
    note('sun-1758', { clock: await appClock(m), notes: titles(fresh) })
    expect.soft(titles(fresh)).not.toContain('Raport tygodnia')
    fresh = await step(m, P, '2026-12-27 18:01:00', /Raport tygodnia/)
    const watch = (await m.notes()).find((n) => n.title === 'Raport tygodnia')
    note('sun-1801', { notes: fresh.map((n) => `${n.title} | ${n.body}`), at: watch?.at })
    expect.soft(fresh.filter((n) => n.title === 'Raport tygodnia').map((n) => n.body)).toEqual(['Tydzień w liczbach, kiedy wydajesz najwięcej, koperty na następny tydzień – Raporty.'])
    note('sun-click', await screenAfterClick(m, 'Raport tygodnia'))
    note('sun-click-panel', await panelHead(m))
    await m.shot('powiad-RY10-raport-tygodnia')
    await m.page.locator('nav').getByText('Pulpit', { exact: true }).click()
    await m.page.locator('nav').getByText('Raporty', { exact: true }).click()
    note('sun-menu-panel', await panelHead(m))
    await toTray(m)
    fresh = await step(m, P, '2026-12-27 21:30:00', null)
    note('sun-later', titles(fresh))

    // The installment of 28.12: nothing on 30.12, „Rata pożyczki po terminie” on 31.12 – once.
    fresh = await step(m, P, '2026-12-30 10:00:00', null)
    note('d30', fresh.map((n) => `${n.title} | ${n.body}`))
    fresh = await step(m, P, '2026-12-31 10:00:00', /Rata pożyczki/)
    note('d31', fresh.map((n) => `${n.title} | ${n.body}`))
    note('d31-click', await screenAfterClick(m, 'Rata pożyczki po terminie').catch((e) => `błąd: ${e}`))
    await toTray(m)
    fresh = await step(m, P, '2026-12-31 15:00:00', null)
    note('d31-later', titles(fresh))
  } finally {
    console.log(`[${P}] WYNIKI`, JSON.stringify(results, null, 1))
    await m.stop()
  }
})
