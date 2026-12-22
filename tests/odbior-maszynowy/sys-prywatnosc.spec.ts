// Machine acceptance, group `sys`: „Odsłuchaj” without and with a Polish voice (MO.18, MO.17, RY.4 – what is read,
// captured from speechSynthesis.speak) and hiding the amounts by idleness and a locked screen (US.25).
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { json } from '../e2e/files'
import { log, sleep, startMachine, useState } from './lab'
import { plain, pulpitEnergy, quickExpense, quickPage, quickState } from './sys-pomoc'

const P = 'sys-prywatnosc'
const DAY = '2026-12-22'

/** A Polish system voice for the window (the lab's Chromium has none) and a recorder of what would be read. */
async function fakePolishVoice(page: Page) {
  await page.evaluate(() => {
    const voice = { lang: 'pl-PL', name: 'Polski (test)', voiceURI: 'pl-test', localService: true, default: true }
    const s = window.speechSynthesis as any
    ;(window as any).__said = []
    s.getVoices = () => [voice]
    s.speak = (u: SpeechSynthesisUtterance) => (window as any).__said.push({ text: u.text, lang: u.lang, voice: u.voice ? (u.voice as any).name : null })
    s.cancel = () => undefined
    // The real setter takes only a voice the system listed: the test's voice is kept as given.
    Object.defineProperty(SpeechSynthesisUtterance.prototype, 'voice', {
      configurable: true,
      get() {
        return (this as any).__voice ?? null
      },
      set(v) {
        ;(this as any).__voice = v
      }
    })
    s.dispatchEvent(new Event('voiceschanged'))
  })
}

const said = (page: Page) => page.evaluate(() => (window as any).__said as Array<{ text: string; lang: string; voice: string | null }>)

async function speakOnce(page: Page): Promise<{ text: string; lang: string; voice: string | null }> {
  const before = (await said(page)).length
  await page.getByTestId('briefing-speak').click()
  await expect.poll(async () => (await said(page)).length).toBe(before + 1)
  return (await said(page))[before]!
}

test('MO.18 / MO.17 / RY.4: „Odsłuchaj” bez polskiego głosu i z nim; US.25: bezczynność i blokada ekranu', async () => {
  const { dataDir } = useState('rok', P)
  const userData = join(mkdtempSync(join(tmpdir(), 'fi-sys-ud-')), 'userData')
  const m = await startMachine({
    dataDir,
    userData,
    clock: `${DAY} 10:00:00`,
    prefs: { hideIdleMin: 1 },
    env: { FI_SYSTEM_IDLE: '0', FI_IDLE_CHECK_MS: '1000' }
  })
  const page = m.page
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible({ timeout: 60_000 })

    // MO.18: no system voice – after Chromium's 2 s no button, no hint (D106 pkt 4).
    await sleep(3000)
    const voices = await page.evaluate(() => (window.speechSynthesis ? window.speechSynthesis.getVoices().map((v) => v.lang) : null))
    const header = plain(await page.getByTestId('briefing-items').locator('xpath=ancestor::section[1]').innerText().catch(() => ''))
    log(P, `głosy systemu w laboratorium: ${JSON.stringify(voices)}; przycisk „Odsłuchaj”: ${await page.getByTestId('briefing-speak').count()}; tekst o głosie: ${/głos/i.test(await page.locator('body').innerText())}`)
    expect(await page.getByTestId('briefing-speak').count()).toBe(0)
    expect(await page.getByText(/brak (polskiego )?głosu/i).count()).toBe(0)
    void header
    await m.shot('MO18-bez-glosu')

    // MO.17 / RY.4: with a Polish voice the button comes; what is read.
    await fakePolishVoice(page)
    await page.getByTestId('nav-operations').click()
    await page.getByTestId('nav-bridge').click()
    await expect(page.getByTestId('briefing-speak')).toBeVisible()
    const normal = await speakOnce(page)
    const energy = await pulpitEnergy(page)
    log(P, `zwykły dzień (Pulpit ${energy}): ${JSON.stringify(normal)}`)
    expect(normal.lang).toBe('pl-PL')
    expect(normal.voice).toBe('Polski (test)')
    expect(normal.text).toMatch(/^Podsumowanie dnia, 22 grudnia\. Na dziś: 93 złote 54 grosze\./)

    // Hidden amounts: no amount read.
    await page.keyboard.press('Control+Shift+Digit4')
    await expect(page.getByTestId('bridge-energy')).toContainText('•••')
    const hidden = await speakOnce(page)
    log(P, `ukryte kwoty: ${JSON.stringify(hidden.text)}`)
    expect(hidden.text).toContain('Na dziś: kwota ukryta.')
    expect(hidden.text).not.toMatch(/\d+ (złot|grosz)|\d,\d\d|•/)
    await page.keyboard.press('Control+Shift+Digit4')
    await expect(page.getByTestId('bridge-energy')).not.toContainText('•••')

    // The day over its amount: „przekroczone o …”, never „0 złotych”.
    await page.evaluate('window.fi.quickOpen()')
    await expect.poll(async () => (await quickState(m))?.visible).toBe(true)
    await quickExpense(await quickPage(m), '500,00', 'Duży zakup')
    await expect.poll(async () => (await quickState(m))?.visible, { timeout: 10_000 }).toBe(false)
    await expect(page.getByTestId('bridge-energy')).toContainText('−')
    const over = await speakOnce(page)
    log(P, `przekroczenie (Pulpit ${await pulpitEnergy(page)}): ${JSON.stringify(over.text)}`)
    expect(over.text).toMatch(/Na dziś przekroczone o 406 złotych 46 groszy\./)
    expect(over.text).not.toContain('0 złotych')
    await m.shot('RY4-przekroczenie')

    // US.25: 70 s of idleness (the system's idle time read by the main process) – hidden in the window and the tray.
    await expect.poll(async () => plain(await m.tooltip())).not.toContain('•••')
    const t0 = Date.now()
    await m.app.evaluate(() => {
      process.env.FI_SYSTEM_IDLE = '70'
    })
    await expect.poll(async () => (await json(join(userData, 'config.json'))).prefs.hideAmounts, { timeout: 15_000 }).toBe(true)
    await expect(page.getByTestId('bridge-energy')).toContainText('•••')
    await expect.poll(async () => plain(await m.tooltip())).toContain('Na dziś: ••• zł')
    log(P, `bezczynność 70 s przy „po 1 min”: ukryte po ${Date.now() - t0} ms (sprawdzanie co 1 s); dymek „${plain(await m.tooltip()).replace('\n', ' | ')}”`)

    // Shown for the session while idle: stays shown; a locked screen hides it at once, unlocking does not show it.
    await m.app.evaluate(() => {
      process.env.FI_SYSTEM_IDLE = '0'
    })
    await page.evaluate('window.fi.revealAmounts(null)')
    await expect(page.getByTestId('bridge-energy')).not.toContainText('•••')
    await m.app.evaluate(() => {
      process.env.FI_SYSTEM_IDLE = '70'
    })
    await sleep(3000)
    const keptShown = !(await page.getByTestId('bridge-energy').innerText()).includes('•••')
    log(P, `„do końca sesji” + bezczynność 70 s: kwoty ${keptShown ? 'dalej widoczne' : 'ukryte'}`)
    await m.app.evaluate(({ powerMonitor }) => {
      powerMonitor.emit('lock-screen')
    })
    await expect(page.getByTestId('bridge-energy')).toContainText('•••')
    await m.app.evaluate(({ powerMonitor }) => {
      powerMonitor.emit('unlock-screen')
    })
    await sleep(1500)
    expect(await page.getByTestId('bridge-energy').innerText()).toContain('•••')
    expect(plain(await m.tooltip())).toContain('Na dziś: ••• zł')
    log(P, 'blokada ekranu przy „do końca sesji”: ukryte od razu, po odblokowaniu dalej ukryte (okno i dymek)')

    // Shown for 5 minutes, then Win+L: hidden too.
    await m.app.evaluate(() => {
      process.env.FI_SYSTEM_IDLE = '0'
    })
    await page.evaluate('window.fi.revealAmounts(5)')
    await expect(page.getByTestId('bridge-energy')).not.toContainText('•••')
    await m.app.evaluate(({ powerMonitor }) => {
      powerMonitor.emit('lock-screen')
    })
    await expect(page.getByTestId('bridge-energy')).toContainText('•••')
    log(P, 'blokada ekranu przy „na 5 minut”: ukryte')
    expect(keptShown).toBe(true)
  } finally {
    log(P, `błędy okna: ${JSON.stringify(m.errors)}`)
    await m.stop()
  }
})
