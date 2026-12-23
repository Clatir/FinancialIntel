import { promises as fs, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { recordRelPath } from '../../src/shared/paths'
import { launch } from './app'
import { records } from './files'
import { seedFolder } from './seed'
import { warsawNow } from '../../src/shared/calc/dates'

/** What the main process has on disk now (the watcher's rescan without waiting for it). */
const rescan = () => (globalThis as unknown as { fi: { rescan(): Promise<void> } }).fi.rescan()

test('zmiana fi.json z drugiego komputera, kopia konfliktu OneDrive i plik z błędem', async () => {
  const { page, app, dataDir, errors } = await launch()
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    const file = join(dataDir, 'fi.json')
    const fi = JSON.parse(await fs.readFile(file, 'utf8'))

    // Another computer renamed the ship (OneDrive wrote the file): taken without asking (nothing edited here).
    const theirs = { ...fi, updatedAt: new Date(Date.now() + 1000).toISOString(), updatedBy: 'LAPTOP', settings: { ...fi.settings, shipName: 'Orzeł' } }
    await fs.writeFile(file, `${JSON.stringify(theirs, null, 2)}\n`)
    await page.evaluate(rescan)
    await expect(page.getByTestId('menu-ship-name')).toHaveText('Orzeł')

    // A copy made by OneDrive next to it: a conflict to resolve.
    const copy = { ...theirs, updatedAt: new Date(Date.now() + 2000).toISOString(), updatedBy: 'PC2', settings: { ...theirs.settings, shipName: 'Jastrząb' } }
    await fs.writeFile(join(dataDir, 'fi-PC2.json'), `${JSON.stringify(copy, null, 2)}\n`)
    // A half-synced record: a problem, never overwritten.
    await fs.mkdir(join(dataDir, 'transactions', '2026'), { recursive: true })
    await fs.writeFile(join(dataDir, 'transactions', '2026', '2026-10-16_01JB0000000000000000000000.json'), '{ "id": ')
    await page.evaluate(rescan)
    await expect(page.getByTestId('banner-sync')).toBeVisible()
    await expect(page.getByTestId('nav-sync')).toContainText('2')

    await page.getByTestId('nav-sync').click()
    await expect(page.getByTestId('problem-row')).toHaveCount(1)
    await expect(page.getByTestId('newer-copy')).toBeVisible()
    await page.getByTestId('keep-copy').click()
    await expect(page.getByTestId('menu-ship-name')).toHaveText('Jastrząb')
    await expect.poll(async () => (await fs.readdir(dataDir)).filter((n) => n.startsWith('fi')).sort()).toEqual(['fi.json'])
    expect(JSON.parse(await fs.readFile(file, 'utf8')).settings.shipName).toBe('Jastrząb')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('pole w trakcie pisania a zmiana tego wpisu na drugim komputerze (1.4.3): wpisany tekst zostaje, okno to mówi', async () => {
  const { page, app, dataDir, errors } = await launch()
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    await page.keyboard.press('Control+2')
    await page.keyboard.press('Control+n')
    await page.getByTestId('operation-amount').fill('12,50')
    await page.getByTestId('operation-amount').press('Enter')
    await expect.poll(async () => (await records(dataDir, 'transactions')).length).toBe(1)
    const [op] = await records(dataDir, 'transactions')
    // Typing here, not left yet; meanwhile another computer names the same operation (OneDrive brings it).
    await page.getByTestId('operation-counterparty').click()
    await page.getByTestId('operation-counterparty').fill('Mój sklep')
    const file = join(dataDir, ...recordRelPath('transactions', op as never).split('/'))
    await fs.writeFile(file, `${JSON.stringify({ ...op, counterparty: 'Sklep z laptopa', updatedAt: new Date(Date.now() + 1000).toISOString(), updatedBy: 'LAPTOP' }, null, 2)}\n`)
    await page.evaluate(rescan)
    await expect(page.getByTestId('operation-row')).toContainText('Sklep z laptopa')
    await page.getByTestId('operation-counterparty').press('Enter')
    await expect(page.getByRole('status').filter({ hasText: 'zmienił się w międzyczasie na innym komputerze' })).toBeVisible()
    await expect.poll(async () => (await records(dataDir, 'transactions'))[0]?.counterparty).toBe('Mój sklep')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('kopia fi.json różniąca się tylko kolejnością reguł importu (D148): karta i „Scal…” mówią o kolejności, „Zachowaj tę wersję” przy oryginale ją zachowuje', async () => {
  const at = '2026-11-01T00:00:00.000Z'
  const ruleA = { id: '01K6H3Z0W8Q4M2N5P7R9S1T3VA', match: 'allegro', mode: 'exact', label: 'Allegro – prezenty', updatedAt: at }
  const ruleB = { id: '01K6H3Z0W8Q4M2N5P7R9S1T3VB', match: 'lidl', mode: 'exact', label: 'Lidl', updatedAt: at }
  const { date: today } = warsawNow()
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-sync-order-')), 'FinancialIntel')
  // The settlements' start already set: the app fills nothing of fi.json in the background meanwhile.
  seedFolder(dataDir, {
    settings: (s) => ({ ...s, import: { ...s.import, rules: [ruleA, ruleB] as never }, household: { ...s.household, since: today, openingIds: [], assignFrom: today } })
  })
  const { page, app, errors } = await launch({ dataDir })
  try {
    await expect(page.getByTestId('page-bridge')).toBeVisible()
    const file = join(dataDir, 'fi.json')
    // fi.json as the app left it (a background fill done before the copy is made from it).
    let last = ''
    await expect.poll(async () => {
      const now = await fs.readFile(file, 'utf8')
      const same = now === last
      last = now
      return same
    }, { intervals: [1000] }).toBe(true)
    const fi = JSON.parse(last)
    expect(fi.settings.import.rules).toHaveLength(2)
    // The other computer swapped the two rules (the first that holds decides); OneDrive left its version beside.
    const copy = { ...fi, updatedAt: new Date(Date.now() + 2000).toISOString(), updatedBy: 'PC2', settings: { ...fi.settings, import: { ...fi.settings.import, rules: [...fi.settings.import.rules].reverse() } } }
    await fs.writeFile(join(dataDir, 'fi-PC2.json'), `${JSON.stringify(copy, null, 2)}\n`)
    await page.evaluate(rescan)
    await page.getByTestId('nav-sync').click()

    const changes = page.getByTestId('conflict-changes')
    await expect(changes.getByTestId('change-row')).toHaveCount(1)
    await expect(changes.getByTestId('change-row')).toHaveAttribute('data-kind', 'order')
    await expect(changes.getByTestId('change-row')).toHaveText(/Reguły importu\s*kolejność zmieniona/)
    await expect(changes).not.toContainText('pozycje')

    await page.getByTestId('conflict-merge-open').click()
    const merge = page.getByTestId('conflict-merge')
    await expect(merge.getByTestId('conflict-merge-order')).toHaveText(
      'Kolejność pozycji (Reguły importu) – scalona wersja weźmie ją z kopii; kolejność oryginału zachowasz przyciskiem „Zachowaj tę wersję”.'
    )
    await expect(merge.getByTestId('conflict-merge-field')).toHaveCount(0)
    await expect(merge.getByTestId('conflict-merge-clean')).toHaveCount(0)

    // The original's order kept as the sentence says.
    await page.getByTestId('keep-canonical').click()
    await expect.poll(async () => (await fs.readdir(dataDir)).filter((n) => n.startsWith('fi')).sort()).toEqual(['fi.json'])
    expect(JSON.parse(await fs.readFile(file, 'utf8')).settings.import.rules.map((r: { id: string }) => r.id)).toEqual([ruleA.id, ruleB.id])
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
