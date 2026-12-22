// Machine acceptance, group `sys`: the sounds after D113 (US.19) – which events have one, the volume, a switched-off
// event and all sounds off. The window's WebAudio is recorded (oscillators and the master gain); hearing stays a person's.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { json } from '../e2e/files'
import { log, startMachine, useState } from './lab'
import { quickExpense, quickPage, quickState } from './sys-pomoc'

const P = 'sys-dzwieki'
const DAY = '2026-12-22'

interface Sound {
  master: number
  notes: Array<{ type: string; freq: number }>
}

/** Replaces AudioContext with a recorder (before any sound made the app's context). */
async function recordAudio(page: Page) {
  await page.evaluate(() => {
    const Real = window.AudioContext
    const w = window as any
    w.__sounds = [] as Sound[]
    class Rec extends Real {
      override createGain(): GainNode {
        const g = super.createGain()
        const connect = g.connect.bind(g) as (...a: any[]) => any
        ;(g as any).connect = (dest: any, ...rest: any[]) => {
          // The master gain goes to the speakers: a new sound starts.
          if (dest === this.destination) w.__sounds.push({ master: Math.round(g.gain.value * 1000) / 1000, notes: [] })
          return connect(dest, ...rest)
        }
        return g
      }
      override createOscillator(): OscillatorNode {
        const o = super.createOscillator()
        const start = o.start.bind(o)
        ;(o as any).start = (t?: number) => {
          w.__sounds[w.__sounds.length - 1]?.notes.push({ type: o.type, freq: o.frequency.value })
          return start(t)
        }
        return o
      }
    }
    w.AudioContext = Rec
  })
}

const sounds = (page: Page) => page.evaluate(() => (window as any).__sounds as Sound[])
const freqs = (s: Sound) => s.notes.map((n) => `${n.type} ${Math.round(n.freq)}`).join(', ')

test('US.19: dźwięki zdarzeń – które są, głośność 30 % / 100 %, wyłączone zdarzenie i wszystkie wyłączone milczą', async () => {
  const { dataDir } = useState('rok', P)
  const userData = join(mkdtempSync(join(tmpdir(), 'fi-sys-ud-')), 'userData')
  // Sounds off at the start (the lab's default): no context is made before the recorder.
  const m = await startMachine({ dataDir, userData, clock: `${DAY} 10:00:00` })
  const page = m.page
  const switchOf = (label: string) => page.locator('label').filter({ hasText: new RegExp(`^${label}$`) }).getByRole('switch')
  const expense = async (amount: string) => {
    await page.evaluate('window.fi.quickOpen()')
    await expect.poll(async () => (await quickState(m))?.visible).toBe(true)
    await quickExpense(await quickPage(m), amount)
    await expect.poll(async () => (await quickState(m))?.visible, { timeout: 10_000 }).toBe(false)
  }
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible({ timeout: 60_000 })
    await recordAudio(page)
    await page.getByTestId('nav-settings').click()
    await page.getByTestId('settings-tab-notify').click()
    const enabled = page.getByTestId('sounds-enabled').getByRole('switch')
    await expect(enabled).toHaveAttribute('aria-checked', 'false')
    await enabled.click()
    await expect(enabled).toHaveAttribute('aria-checked', 'true')

    // The events listed (after D113 no promotion) and each „▶” at 30 %.
    const panel = page.locator('div').filter({ has: page.getByTestId('sounds-enabled') }).last()
    const labels = await panel.locator('label').allInnerTexts()
    log(P, `zdarzenia z dźwiękiem w Ustawieniach: ${JSON.stringify(labels)}`)
    expect(labels).toEqual(['Dźwięki zdarzeń (syntezowane w aplikacji)', 'Wpis operacji', 'Podział wpływu z XTB', 'Alert', 'Miesiąc zamknięty na plus'])
    expect((await json(join(userData, 'config.json'))).prefs.sounds.volume).toBe(0.3)
    const plays = panel.getByTitle('Odsłuchaj')
    expect(await plays.count()).toBe(4)
    const heard: string[] = []
    for (let i = 0; i < 4; i++) {
      await plays.nth(i).click()
      await expect.poll(async () => (await sounds(page)).length).toBe(i + 1)
      const s = (await sounds(page))[i]!
      heard.push(`${labels[i + 1]}: głośność ${s.master} (${freqs(s)})`)
      expect(s.master).toBeCloseTo(0.3 * 0.35, 3)
    }
    log(P, `▶ przy 30 %: ${heard.join(' | ')}`)
    const all = await sounds(page)
    expect(new Set(all.map(freqs)).size).toBe(4)

    // 100 %: the slider let go plays the entry's sound at full volume.
    await page.getByTestId('sounds-volume').fill('100')
    await page.getByTestId('sounds-volume').blur()
    await expect.poll(async () => (await sounds(page)).length).toBe(5)
    const full = (await sounds(page))[4]!
    log(P, `głośność 100 %: ${full.master} (${freqs(full)})`)
    expect(full.master).toBeCloseTo(0.35, 3)
    expect((await json(join(userData, 'config.json'))).prefs.sounds.volume).toBe(1)

    // The entry's own sound with a quick entry; switched off – silent; on again – heard; all off – silent.
    await expense('3,00')
    await expect.poll(async () => (await sounds(page)).length).toBe(6)
    log(P, `szybki wpis 3,00: ${freqs((await sounds(page))[5]!)}`)
    await switchOf('Wpis operacji').click()
    await expect(switchOf('Wpis operacji')).toHaveAttribute('aria-checked', 'false')
    await expense('4,00')
    await page.waitForTimeout(1500)
    const afterOff = (await sounds(page)).length
    log(P, `„Wpis operacji” wyłączony, szybki wpis 4,00: dźwięków ${afterOff - 6}`)
    expect(afterOff).toBe(6)
    await switchOf('Wpis operacji').click()
    await enabled.click()
    await expect(enabled).toHaveAttribute('aria-checked', 'false')
    await expense('5,00')
    await page.waitForTimeout(1500)
    const afterAllOff = (await sounds(page)).length
    log(P, `wszystkie dźwięki wyłączone, szybki wpis 5,00: dźwięków ${afterAllOff - 6}`)
    expect(afterAllOff).toBe(6)
    // „▶” plays even with sounds off (a preview), at the set volume.
    await plays.nth(2).click()
    await expect.poll(async () => (await sounds(page)).length).toBe(7)
    log(P, `▶ „Alert” przy wyłączonych dźwiękach: ${freqs((await sounds(page))[6]!)} (podgląd gra)`)
  } finally {
    log(P, `błędy okna: ${JSON.stringify(m.errors)}`)
    await m.stop()
  }
})
