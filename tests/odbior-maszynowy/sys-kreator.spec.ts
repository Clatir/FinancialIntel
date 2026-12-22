// Machine acceptance, group `sys`: the first start on a computer without OneDrive (SY.3) – the proposal in Dokumenty,
// the wizard to the end, the start with Windows proposed on, Ctrl+Alt+B at once.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { json } from '../e2e/files'
import { log, startMachine } from './lab'
import { plain, quickState } from './sys-pomoc'

const P = 'sys-kreator'

async function amount(page: Page, label: string, value: string): Promise<void> {
  const field = page.getByLabel(label, { exact: true })
  await field.click()
  await field.fill(value)
  await field.press('Enter')
}

test('SY.3: pierwszy start bez OneDrive – „Utwórz w Dokumentach”, kreator do końca, start z Windows proponowany, Ctrl+Alt+B od razu', async () => {
  const home = mkdtempSync(join(tmpdir(), 'fi-sys-home-'))
  const m = await startMachine({
    clock: '2026-12-21 10:00:00',
    usePreset: false,
    // No test preset of the proposal and no OneDrive variables: the app's own choice (Dokumenty of this HOME).
    env: { FI_DEFAULT_DATA_DIR: '', OneDrive: '', OneDriveConsumer: '', OneDriveCommercial: '', HOME: home, XDG_CONFIG_HOME: join(home, '.config'), FI_WIZARD_AUTO: '1' }
  })
  const page = m.page
  try {
    await expect(page.getByTestId('folder-setup')).toBeVisible({ timeout: 60_000 })
    const button = plain(await page.getByTestId('setup-default').innerText())
    const dir = plain(await page.getByTestId('setup-default-dir').innerText())
    log(P, `propozycja: „${button.replace(/\n/g, ' | ')}”`)
    expect(button).toContain('Utwórz w Dokumentach')
    // Linux without an XDG Documents folder gives HOME itself for app.getPath('documents'); Windows – Dokumenty.
    expect(dir.startsWith(home)).toBe(true)
    expect(dir).toMatch(/(\/(Documents|Dokumenty))?\/FinancialIntel – OneDrive nie jest skonfigurowany na tym komputerze$/)
    await m.shot('SY3-propozycja')
    await page.getByTestId('setup-default').click()
    await expect(page.getByTestId('page-wizard')).toBeVisible()
    await page.getByTestId('wizard-quick-start').click()
    await amount(page, 'Saldo mBank', '25000')
    await amount(page, 'Saldo Portfel XTB', '0')
    await amount(page, 'Pensja', '5000')
    const rest = plain(await page.getByTestId('wizard-quick-rest').innerText())
    log(P, `szybki start – reszta: „${rest.replace(/\n/g, ' | ')}”`)
    expect(rest).toContain('start z Windows włączony')
    await m.shot('SY3-kreator')
    await page.getByTestId('wizard-finish').click()
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    const userData = m.userData
    await expect.poll(async () => (await json(join(userData, 'config.json'))).tray?.launchAtLogin).toBe(true)
    log(P, `config.json tray: ${JSON.stringify((await json(join(userData, 'config.json'))).tray)}`)
    // Ctrl+Alt+B right away.
    expect(await m.pressShortcut('Control+Alt+B')).toBe(true)
    await expect.poll(async () => (await quickState(m))?.visible).toBe(true)
    log(P, 'Ctrl+Alt+B po kreatorze: szybki wpis widoczny')
  } finally {
    log(P, `błędy okna: ${JSON.stringify(m.errors)}`)
    await m.stop()
  }
})
