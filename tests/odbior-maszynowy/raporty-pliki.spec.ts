// Machine acceptance, group `raporty`: the points of the user's own files, done on the persona's synthetic equivalents.
// - KR.33: the start wizard to the end in a new empty folder with the persona's whole mBank history (rok-historia.csv) –
//   the proposals of the salary, the envelopes and the fixed costs read, the time of the whole run measured.
// - IM.56 + DO.24 (one start on a copy of „rok”): the two mBank files of 14–20.12.2026 („lista operacji”, „historia
//   rachunku”) opened – rows, period and balance against the files themselves; the history imported; the ICTTJ
//   withdrawal of 18.12 (3 200 zł) docked with the bank's inflow of 19.12; „Otwórz ICTTJ”; the ICTTJ folder's checksums
//   before and after (FI writes nothing there).
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { LAB, startMachine, text, useState } from './lab'
import { answerOpen, checksums, diff, go, OUT, plain, recordsOf, say, step, toasts } from './raporty-pomoc'

const FILES = join(LAB, 'pliki')
const decode = (f: string) => new TextDecoder('windows-1250').decode(readFileSync(f))
const WIZ = '[data-testid="page-wizard"]'

async function amount(page: Page, label: string, v: string) {
  const f = page.getByLabel(label, { exact: true })
  await f.click()
  await f.fill(v)
  await f.press('Enter')
}

/** A group decision: every group of the token and the money's direction gets the kind (as tests/audyt/kr-pomoc.ts). */
async function decide(page: Page, token: string, dir: 'in' | 'out', option: string): Promise<number> {
  const search = page.getByTestId('import-search')
  await search.fill(token)
  await page.waitForTimeout(300)
  const groups = page.locator(`[data-testid="import-group"][data-group*="|${dir}|"]`)
  let n = 0
  for (let i = 0; i < (await groups.count()); i++) {
    const kind = groups.nth(i).getByTestId('import-group-kind')
    if ((await kind.count()) && (await kind.inputValue()) !== option) {
      await kind.selectOption(option, { timeout: 3000 }).then(
        () => n++,
        () => undefined
      )
      await page.waitForTimeout(150)
    }
  }
  await search.fill('')
  return n
}

async function openBankFile(page: Page, app: import('@playwright/test').ElectronApplication, file: string): Promise<string> {
  await answerOpen(app, [file])
  await page.getByTestId('import-pick').click()
  await expect(page.getByTestId('import-file')).toBeVisible({ timeout: 60_000 })
  await page.waitForTimeout(1000)
  return plain(await text(page, '[data-testid="page-import"]'))
}

test('KR.33: kreator startu do końca z historią mBanku persony (rok-historia.csv)', async () => {
  const P = 'raporty-kreator'
  writeFileSync(join(OUT, `${P}.log`), `# ${new Date().toISOString()}\n`)
  const csv = decode(join(FILES, 'rok-historia.csv'))
  const lines = csv.split('\r\n').filter((l) => /^\d{2}\.\d{2}\.\d{4};\d{2}\.\d{2}\.\d{4};/.test(l))
  const lastSaldo = lines.at(-1)!.split(';').at(-2)!
  say(P, 'plik', { wierszy_operacji: lines.length, pierwsza: lines[0]!.slice(0, 10), ostatnia: lines.at(-1)!.slice(0, 10), saldo_koncowe: lastSaldo })
  const dataDir = join(mkdtempSync(join(tmpdir(), 'fi-raporty-kr-')), 'FinancialIntel')
  const { ictjDir } = useState('rok', P)
  const ictjBefore = checksums(ictjDir!)
  const m = await startMachine({ dataDir, clock: '2026-12-14 19:00:00', env: { FI_WIZARD_AUTO: '1', FI_ICTJ_DIR: ictjDir! }, config: { prefs: { sounds: { enabled: false }, notify: { briefing: false } } } })
  const { page, app } = m
  const t0 = Date.now()
  const times: Record<string, number> = {}
  const mark = (k: string) => (times[k] = Math.round((Date.now() - t0) / 1000))
  try {
    await expect(page.getByTestId('page-wizard')).toBeVisible({ timeout: 60_000 })
    say(P, 'krok 1', plain(await text(page, WIZ)).slice(0, 1500))
    await m.shot('KR.33-krok1')
    await amount(page, 'Saldo mBank', lastSaldo.replace(/\s/g, ''))
    await amount(page, 'Saldo Portfel XTB', '2450')
    await amount(page, 'Saldo Gotówka', '180').catch(() => undefined)
    await page.getByTestId('wizard-member-name').fill('Anna')
    await page.getByTestId('wizard-member-add').click()
    mark('krok1')
    await page.getByTestId('wizard-next').click()
    say(P, 'krok 2', plain(await text(page, WIZ)).slice(0, 1500))
    await step(P, 'import z kreatora', async () => {
      await page.getByTestId('wizard-import').click()
      await expect(page.getByTestId('page-import')).toBeVisible({ timeout: 15_000 })
      const before = await openBankFile(page, app, join(FILES, 'rok-historia.csv'))
      say(P, 'import – podgląd (początek)', before.slice(0, 2500))
      const sure = page.getByTestId('import-accept-sure')
      if ((await sure.count()) && (await sure.isEnabled())) await sure.click()
      const d: Record<string, number> = {}
      for (const [tok, dir, opt] of [
        ['firma testowa', 'in', 'income'],
        ['xtb', 'in', 'trading'],
        ['xtb', 'out', 'trading'],
        ['urząd skarbowy', 'out', 'tax']
      ] as const)
        d[`${tok}/${dir}`] = await decide(page, tok, dir, opt)
      const counts: Record<string, string> = {}
      for (const k of ['new', 'merge', 'known', 'excluded']) {
        const c = page.getByTestId(`import-count-${k}`)
        if (await c.count()) counts[k] = plain(await c.innerText())
      }
      say(P, 'import – decyzje i liczniki', { decyzje: d, liczniki: counts })
      await m.shot('KR.33-import')
      await page.getByTestId('import-run').click()
      await expect(page.getByTestId('import-done')).toBeVisible({ timeout: 90_000 })
      say(P, 'import – wynik', plain(await text(page, '[data-testid="import-done"]')))
      await page.getByTestId('import-back-to-wizard').click()
      await expect(page.getByTestId('page-wizard')).toBeVisible()
      await page.waitForTimeout(1500)
    })
    mark('import')
    say(P, 'po imporcie: operacji w folderze', recordsOf(dataDir, 'transactions').length)
    for (const i of [2, 3, 4, 5, 6]) {
      await step(P, `krok ${i + 1}`, async () => {
        await page.getByTestId(`wizard-step-${i}`).click()
        await page.waitForTimeout(800)
        if (i === 4) {
          const sug = page.getByTestId('wizard-ictj-suggested')
          if (await sug.count()) await sug.click()
          await page.waitForTimeout(2500)
        }
        const t = plain(await text(page, WIZ))
        say(P, `krok ${i + 1} – tekst`, t.slice(0, 3000))
        if (i === 2) say(P, 'krok 3 – pole pensji', await page.getByTestId('wizard-salary').inputValue())
        if (i === 3) {
          const cargo = page.getByTestId('wizard-cargo')
          const props: string[] = []
          for (let k = 0; k < (await cargo.count()); k++) props.push(plain(await cargo.nth(k).innerText()).replace(/\s+/g, ' '))
          const env = page.getByTestId('wizard-envelope')
          const envs: string[] = []
          for (let k = 0; k < (await env.count()); k++) envs.push(`${await env.nth(k).getAttribute('data-name')}=${await env.nth(k).locator('input').inputValue()}`)
          say(P, 'krok 4 – propozycje stałych kosztów', props)
          say(P, 'krok 4 – koperty (propozycje)', envs)
          for (let k = 0; k < (await cargo.count()); k++) if (/WSPÓLNOTA|NETIA|NETFLIX|CITYFIT|PLAY|P4|SPOTIFY|TAURON|PGE/i.test(props[k]!)) await cargo.nth(k).locator('input').check()
          await page.waitForTimeout(600)
          say(P, 'krok 4 – po zaznaczeniu stałych opłat', plain(await text(page, WIZ)).slice(0, 3000))
        }
        await m.shot(`KR.33-krok${i + 1}`)
      })
    }
    mark('kroki')
    await step(P, 'Uruchom budżet', async () => {
      const sc = page.getByTestId('wizard-shortcut')
      if (await sc.count()) {
        await sc.click()
        await sc.press('Backspace')
      }
      await page.getByTestId('wizard-finish').click()
      await expect(page.getByTestId('page-bridge')).toBeVisible({ timeout: 60_000 })
      await page.waitForTimeout(1500)
      say(P, 'Pulpit po kreatorze', plain(await text(page, '[data-testid="page-bridge"]')).slice(0, 1500))
      say(P, 'komunikaty', await toasts(page))
      await m.shot('KR.33-pulpit')
    })
    mark('koniec')
    say(P, 'czasy (s od startu)', times)
    say(P, 'folder ICTTJ po kreatorze', diff(ictjBefore, checksums(ictjDir!)))
    say(P, 'rekordy', { containers: recordsOf(dataDir, 'containers').map((c) => [c.name, c.amount, c.cycle ?? c.every]), months: recordsOf(dataDir, 'months').map((x) => [x.month, x.salary]), goals: recordsOf(dataDir, 'goals').map((g) => [g.name, g.target, g.source]) })
    say(P, 'błędy okna', m.errors)
  } finally {
    await m.stop()
  }
})

test('IM.56 i DO.24: dwa pliki mBanku 14–20.12, import historii, dokowanie wypłaty ICTTJ, folder ICTTJ bez zmian', async () => {
  const P = 'raporty-mbank'
  writeFileSync(join(OUT, `${P}.log`), `# ${new Date().toISOString()}\n`)
  const lista = decode(join(FILES, 'rok-nowe-lista.csv'))
  const hist = decode(join(FILES, 'rok-nowe-historia.csv'))
  const lRows = lista.split('\r\n').filter((l) => /^\d{2}\.\d{2}\.\d{4};/.test(l) && /PLN$/.test(l))
  const hRows = hist.split('\r\n').filter((l) => /^\d{2}\.\d{2}\.\d{4};\d{2}\.\d{2}\.\d{4};/.test(l))
  say(P, 'pliki (odczyt niezależny)', {
    lista: { wierszy: lRows.length, nierozliczone: lRows.filter((l) => /nierozliczona/.test(l)).length, okres: /#Za okres:;;;\r?\n([^;]+);([^;]+);/.exec(lista)?.slice(1) },
    historia: { wierszy: hRows.length, okres: /#Za okres:;\r?\n([^;]+);([^;]+);/.exec(hist)?.slice(1), saldo_koncowe: hRows.at(-1)!.split(';').at(-2), polskie: [...new Set(hist.match(/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g))].join('') }
  })
  const { dataDir, ictjDir } = useState('rok', P)
  const before = checksums(ictjDir!)
  const m = await startMachine({ dataDir, clock: '2026-12-21 10:00:00', env: { FI_ICTJ_DIR: ictjDir! }, config: { prefs: { sounds: { enabled: false }, notify: { briefing: false } } } })
  const { page, app } = m
  try {
    await page.getByTestId('page-bridge').waitFor({ timeout: 120_000 })
    await page.waitForTimeout(1500)
    const dockRows = async () => (await page.locator('[data-testid="docking-row"]').allInnerTexts()).map(plain)
    say(P, 'DO.24 Pulpit przed importem – podział wpływu', await dockRows())
    // ---- IM.56: lista operacji (opened, not imported)
    await go(page, '3', 'page-import')
    await step(P, 'IM.56 lista operacji', async () => {
      const t = await openBankFile(page, app, join(FILES, 'rok-nowe-lista.csv'))
      const counts: Record<string, string> = {}
      for (const k of ['new', 'merge', 'known', 'excluded', 'maybe']) {
        const c = page.getByTestId(`import-count-${k}`)
        if (await c.count()) counts[k] = plain(await c.innerText())
      }
      say(P, 'IM.56 lista – ekran (początek)', t.slice(0, 2500))
      say(P, 'IM.56 lista – liczniki', counts)
      await m.shot('IM.56-lista')
      await page.getByTestId('import-close').click()
      await page.waitForTimeout(800)
    })
    // ---- IM.56: historia rachunku – opened, read, imported
    await step(P, 'IM.56 historia rachunku', async () => {
      const t = await openBankFile(page, app, join(FILES, 'rok-nowe-historia.csv'))
      const counts: Record<string, string> = {}
      for (const k of ['new', 'merge', 'known', 'excluded', 'maybe']) {
        const c = page.getByTestId(`import-count-${k}`)
        if (await c.count()) counts[k] = plain(await c.innerText())
      }
      say(P, 'IM.56 historia – ekran (początek)', t.slice(0, 3000))
      say(P, 'IM.56 historia – liczniki', counts)
      await m.shot('IM.56-historia')
      const sure = page.getByTestId('import-accept-sure')
      if ((await sure.count()) && (await sure.isEnabled())) await sure.click()
      await page.getByTestId('import-run').click()
      await expect(page.getByTestId('import-done')).toBeVisible({ timeout: 90_000 })
      say(P, 'IM.56 historia – wynik importu', plain(await text(page, '[data-testid="import-done"]')))
      const conf = recordsOf(dataDir, 'balances').filter((b) => b.kind === 'confirmation' && b.date >= '2026-12-14')
      say(P, 'IM.56 potwierdzenia sald z pliku', conf.map((b) => [b.date, b.accountId, b.amount, b.note]))
      const tx = recordsOf(dataDir, 'transactions').filter((x) => x.date >= '2026-12-14' && x.date <= '2026-12-20' && x.bank)
      say(P, 'IM.56 operacje z banku 14–20.12 w folderze', { liczba: tx.length, kontrahenci: [...new Set(tx.map((x) => x.counterparty))] })
    })
    // ---- DO.24: the withdrawal of 18.12 docked
    await step(P, 'DO.24 dokowanie', async () => {
      await go(page, '1', 'page-bridge')
      await page.waitForTimeout(1500)
      const rows = await dockRows()
      say(P, 'DO.24 Pulpit po imporcie – podział wpływu', rows)
      await page.locator('[data-testid="docking-row"]').filter({ hasText: '3 200,00' }).first().click()
      await expect(page.getByTestId('docking-dialog')).toBeVisible()
      await page.waitForTimeout(800)
      say(P, 'DO.24 okno podziału', plain(await text(page, '[data-testid="docking-dialog"]')).slice(0, 2500))
      await m.shot('DO.24-okno-podzialu')
      await page.getByTestId('docking-confirm').click()
      await expect(page.getByTestId('docking-dialog')).toHaveCount(0)
      await page.waitForTimeout(1500)
      say(P, 'DO.24 Pulpit po podziale', (await dockRows()).concat(await toasts(page)))
      const dk = recordsOf(dataDir, 'dockings').filter((d) => JSON.stringify(d).includes('01KAZ700000000000000000011'))
      say(P, 'DO.24 rekord podziału', dk)
      await page.getByTestId('nav-open-ictj').click()
      await page.waitForTimeout(2000)
      say(P, 'DO.24 Otwórz ICTTJ – komunikaty', await toasts(page))
    })
    say(P, 'błędy okna', m.errors)
  } finally {
    await m.stop()
  }
  const d = diff(before, checksums(ictjDir!))
  say(P, 'DO.24 folder ICTTJ przed/po (sha256 + mtime)', { plikow: before.size, ...d })
  expect(d).toEqual({ added: [], removed: [], changed: [] })
})
