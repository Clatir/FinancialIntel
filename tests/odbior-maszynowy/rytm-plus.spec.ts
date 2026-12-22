// Group „rytm”, run 6 – „Miesiąc zamknięty na plus” (RY.21, RY.22): the first look at the month plan after the month's end
// (1.01.2027 05:05, persona „rok”), the sound counted (oscillators started by the app's own sounds – switched on for this
// run), the animation (computed animation names), a restart and the second look; every closed month of the persona in
// Plan miesiąca, Raporty → Podsumowanie miesiąca and the months' CSV – the same verdict everywhere?
import { test } from '@playwright/test'
import { startMachine, useState, type Machine } from './lab'
import { dumper, go, monthsCsv, textOf } from './rytm-pomoc'

const SOUNDS = { enabled: true, volume: 0.3, events: { entry: true, docking: true, alarm: true, promotion: true, plus: true } }

async function countSounds(m: Machine): Promise<void> {
  await m.page.evaluate(() => {
    const w = window as unknown as { __osc?: number }
    if (w.__osc != null) return
    w.__osc = 0
    const orig = AudioContext.prototype.createOscillator
    AudioContext.prototype.createOscillator = function (this: AudioContext) {
      w.__osc = (w.__osc ?? 0) + 1
      return orig.call(this)
    }
  })
}
const sounds = (m: Machine) => m.page.evaluate(() => (window as unknown as { __osc?: number }).__osc ?? 0)

async function plusBlock(m: Machine): Promise<unknown> {
  const b = m.page.getByTestId('month-plus')
  if (!(await b.count())) return { blok: null, minus: await textOf(m.page, 'month-minus') }
  return b.evaluate((e) => ({
    blok: (e as HTMLElement).innerText,
    animacje: [e, ...Array.from(e.querySelectorAll('*'))].map((x) => getComputedStyle(x).animationName).filter((n) => n && n !== 'none')
  }))
}

test('rytm – miesiąc na plus (1.01.2027)', async () => {
  test.setTimeout(30 * 60_000)
  const st = useState('rok', 'rytm-plus')
  const dump = dumper('rytm-plus')
  const env: Record<string, string> = st.ictjDir ? { FI_ICTJ_DIR: st.ictjDir } : {}
  let m = await startMachine({ dataDir: st.dataDir, clock: '2026-12-31 20:00:00', env, config: { prefs: { sounds: SOUNDS } } })
  const userData = m.userData
  try {
    await m.page.getByTestId('page-bridge').waitFor({ timeout: 90_000 })
    await m.page.waitForTimeout(5000)
    await countSounds(m)
    await go(m.page, '4', 'page-month')
    dump('3112-przed-koncem', { blok: await plusBlock(m), podsumowanie: await textOf(m.page, 'month-debrief'), dzwieki: await sounds(m) })
    await go(m.page, '1', 'page-bridge')
    m.setClock('2027-01-01 05:05:00')
    await m.page.waitForTimeout(3000)
    await m.page.mouse.move(200, 200)
    await m.page.waitForTimeout(2000)
    const s0 = await sounds(m)
    await go(m.page, '4', 'page-month')
    await m.page.waitForTimeout(1500)
    dump('0101-pierwsze', { blok: await plusBlock(m), dzwiekiPrzed: s0, dzwiekiPo: await sounds(m), podsumowanie: await textOf(m.page, 'month-debrief') })
    await m.page.getByTestId('month-debrief').screenshot({ path: '/tmp/fi-odbior/zrzuty/RY.22-blok-pierwszy.png' })
    await go(m.page, '1', 'page-bridge')
    const s1 = await sounds(m)
    await go(m.page, '4', 'page-month')
    await m.page.waitForTimeout(1500)
    dump('0101-drugie', { blok: await plusBlock(m), dzwiekiPrzed: s1, dzwiekiPo: await sounds(m) })
  } finally {
    await m.stop()
  }
  m = await startMachine({ dataDir: st.dataDir, userData, clock: '2027-01-01 05:30:00', env })
  try {
    await m.page.getByTestId('page-bridge').waitFor({ timeout: 90_000 })
    await m.page.waitForTimeout(5000)
    await countSounds(m)
    await go(m.page, '4', 'page-month')
    await m.page.waitForTimeout(1500)
    dump('0101-po-restarcie', { blok: await plusBlock(m), dzwieki: await sounds(m) })
    // Every closed month: Plan miesiąca (‹ in the header) and Raporty.
    const plan: Record<string, unknown> = {}
    for (let i = 0; i < 16; i++) {
      const label = await textOf(m.page, 'header-month-label')
      const debrief = await textOf(m.page, 'month-debrief')
      plan[label] = { werdykt: (await plusBlock(m)) as unknown, energia: await textOf(m.page, 'debrief-energy'), dzwieki: await sounds(m), skrot: debrief.slice(0, 400) }
      if (/sierpień 2026|wrzesień 2026|listopad 2025/.test(label)) await m.page.getByTestId('month-debrief').screenshot({ path: `/tmp/fi-odbior/zrzuty/RY.21-${label.replace(/\s+/g, '-')}.png` })
      const prev = m.page.getByTestId('header-month-prev')
      if (!(await prev.isEnabled().catch(() => false))) break
      await prev.click()
      await m.page.waitForTimeout(900)
    }
    dump('plan-miesiace', plan)
    await go(m.page, '0', 'page-reports')
    await m.page.getByRole('radio', { name: 'Podsumowanie miesiąca' }).click()
    await m.page.waitForTimeout(800)
    const sel = m.page.getByTestId('reports-debrief-month')
    const opts = await sel.locator('option').evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value))
    const rep: Record<string, string> = {}
    for (const o of opts) {
      await sel.selectOption(o)
      await m.page.waitForTimeout(600)
      const t = await textOf(m.page, 'reports-debrief')
      rep[o] = (t.match(/(Miesiąc zamknięty na plus[^|]*\|[^|]*|Budżet miesiąca wyczerpany[^|]*|Miesiąc trwa[^|]*)/)?.[0] ?? '(brak werdyktu)') + ' ## ' + (t.match(/Wydane z budżetu[^|]*\|[^|]*/)?.[0] ?? '')
    }
    dump('raporty-miesiace', rep)
    dump('csv', await monthsCsv(m, '2025-10-01', '2026-12-31'))
    dump('bledy', m.errors)
  } finally {
    await m.stop()
  }
})
