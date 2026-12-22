// Machine acceptance, group `raporty`, one start on the persona „rok” (21.12.2026 10:00):
// - WY.4 the drop from the peak: the weekly line read from the chart's bubble, the drop recomputed (running peak − value)
//   against „Największy spadek od szczytu” and the caption on the chart;
// - WY.9 „Kiedy wydajesz najwięcej”: every cell of the map against the records (own part of purchases with a time in the
//   6-month period), the counters „z godziną / bez godziny”; a whole purchase for a household member and a return with a
//   time added on 18.12 (Friday 18:xx) must not count;
// - WY.25 the glossary (F1) and the tooltips: each term with a sentence, no reference to the spec / decisions, no ICT term;
// - WY.28 screenshots of the analyses' charts;
// - DW.20 (D113): no promotion screen and no promotion sound after the freeze of the day;
// - IN.25 (D116): the main screens in the light and the dark mode (1280×900);
// - OKNO-1024: Operacje with the editor and the month's Sankey at 1024×768 against 1280×900.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { IMG, startMachine, useState, WORK } from './lab'
import { addRecords, cat, fixedId, go, MAREK, OUT, plain, recordsOf, say, step, WALLET } from './raporty-pomoc'

const P = 'raporty-analizy'
const SHOTS = join(WORK, 'raporty', 'zrzuty')
mkdirSync(SHOTS, { recursive: true })

const ICT = /Daily Bias|Killzone|FVG|Order Block|Silver Bullet|\bBOS\b|CHoCH|Judas|Turtle|Liquidity|Premium|Discount|\bDOL\b|Equilibrium|[Dd]rawdown/
const REFS = /\bspec(yfikacj\w*)?\b|\b[DT]\d{2,3}\b|\bAP-\d+|\bUX-\d+/

/** The window's content size (main window). */
async function size(m: { app: import('@playwright/test').ElectronApplication }, w: number, h: number) {
  await m.app.evaluate(({ BrowserWindow }, [w, h]) => {
    const win = BrowserWindow.getAllWindows().find((x) => !/quick=1|detached=/.test(x.webContents.getURL()))!
    if (win.isMaximized()) win.unmaximize()
    win.setContentSize(w, h)
  }, [w, h] as const)
}

/** Texts of the page that a person reads: visible text and the tooltips (title, aria-label). */
async function pageWords(page: Page): Promise<{ text: string; titles: string[] }> {
  return page.evaluate(() => {
    const d = (globalThis as any).document
    const titles = [...d.querySelectorAll('[title],[aria-label]')].map((e: any) => e.getAttribute('title') ?? e.getAttribute('aria-label')).filter(Boolean)
    return { text: d.body.innerText as string, titles: [...new Set(titles)] as string[] }
  })
}

test('WY.4, WY.9, WY.25, WY.28, DW.20, IN.25, okno 1024 px – Analizy, wygląd i okno na stanie „rok”', async () => {
  const { dataDir, ictjDir } = useState('rok', P)
  // WY.9: a purchase wholly for Marek with a time and a return with a time – neither is my cost.
  addRecords(dataDir, 'transactions', [
    { id: fixedId(31), accountId: WALLET, kind: 'expense', date: '2026-12-18', time: '18:30', counterparty: 'Prezent dla Marka', amount: -50000, categoryId: cat('0801'), refundable: true, memberId: MAREK },
    { id: fixedId(32), accountId: WALLET, kind: 'expense', date: '2026-12-18', time: '19:10', counterparty: 'Zwrot butów', amount: 12000, categoryId: cat('0801') }
  ])
  writeFileSync(join(OUT, `${P}.log`), `# ${new Date().toISOString()}\n`)
  const config = { prefs: { sounds: { enabled: true, volume: 0.5, events: { entry: true, docking: true, alarm: true, promotion: true, plus: true } }, notify: { briefing: false } } }
  const m = await startMachine({ dataDir, clock: '2026-12-21 10:00:00', config, env: { FI_ICTJ_DIR: ictjDir!, FI_FREEZE_AFTER_OPEN_MS: '20000', FI_FREEZE_QUIET_MS: '5000' } })
  const { page } = m
  const t0 = Date.now()
  try {
    await page.getByTestId('page-bridge').waitFor({ timeout: 120_000 })
    // DW.20: every oscillator started (the sounds are synthesized) and every text added to the page – recorded from now.
    await page.evaluate(() => {
      const g = globalThis as any
      g.__osc = []
      const start = g.OscillatorNode.prototype.start
      g.OscillatorNode.prototype.start = function (this: any, ...a: unknown[]) {
        g.__osc.push(`${this.type}:${this.frequency.value}`)
        return start.apply(this, a)
      }
      g.__seen = []
      new g.MutationObserver((list: any[]) => {
        for (const r of list)
          for (const n of r.addedNodes) {
            const t = (n.textContent ?? '') as string
            if (/Awans|Do dzieła|Dowództwo|Stopień od/.test(t)) g.__seen.push(t.slice(0, 200))
          }
      }).observe(g.document.body, { childList: true, subtree: true })
    })
    await size(m, 1280, 900)
    await page.waitForTimeout(800)
    say(P, 'okno', await m.windows())

    // ======================= WY.4
    await step(P, 'WY.4', async () => {
      await go(page, '9', 'page-intel')
      await page.getByTestId('intel-tab-structure').click()
      const chart = page.getByTestId('intel-wealth-chart')
      await expect(chart.locator('svg').first()).toBeVisible()
      const points = Number(await chart.getAttribute('data-points'))
      const box = (await chart.locator('svg').first().boundingBox())!
      const series = new Map<string, number>()
      for (let x = box.x + 1; x < box.x + box.width - 1; x += 2) {
        await page.mouse.move(x, box.y + box.height / 2)
        const b = page.getByTestId('intel-wealth-bubble')
        if (!(await b.count())) continue
        const t = plain(await b.innerText())
        const mm = /tydzień do (\d{2})\.(\d{2})\.(\d{4})\s+(-?[\d ]+,\d{2}) zł/.exec(t)
        if (mm) series.set(`${mm[3]}-${mm[2]}-${mm[1]}`, Math.round(Number(mm[4]!.replace(/ /g, '').replace(',', '.')) * 100))
      }
      await page.mouse.move(box.x - 40, box.y - 40)
      const dates = [...series.keys()].sort()
      let peak = -Infinity
      let worst = { dd: 0, date: '', peak: 0, peakDate: '' }
      let peakDate = ''
      const highs: string[] = []
      for (const d of dates) {
        const v = series.get(d)!
        if (v > peak) {
          if (peak !== -Infinity) highs.push(d)
          peak = v
          peakDate = d
        }
        const dd = v - peak
        if (dd < worst.dd) worst = { dd, date: d, peak, peakDate }
      }
      const fact = plain(await page.getByTestId('intel-wealth-drop-max').innerText())
      const caption = plain(await page.getByTestId('intel-wealth-drop').innerText().catch(() => ''))
      const marks = await chart.getAttribute('data-marks')
      say(P, 'WY.4 odczyt', {
        punktow_wykresu: points,
        odczytanych_tygodni: dates.length,
        pierwszy: [dates[0], series.get(dates[0]!)],
        ostatni: [dates.at(-1), series.get(dates.at(-1)!)],
        szczyt_najwyzszy: Math.max(...series.values()) / 100,
        wyrocznia_najwiekszy_spadek: worst.dd / 100,
        dolek: worst.date,
        szczyt_przed_dolkiem: [worst.peakDate, worst.peak / 100],
        nowe_szczyty_tygodnie: highs.length,
        ekran_fakt: fact,
        ekran_podpis: caption,
        data_marks: marks
      })
      writeFileSync(join(OUT, 'wy4-seria.json'), JSON.stringify([...series.entries()].sort()))
      await page.getByTestId('intel-wealth').screenshot({ path: join(SHOTS, 'WY.28-majatek.png') })
    })

    // ======================= WY.9
    await step(P, 'WY.9', async () => {
      await page.getByTestId('intel-tab-spending').click()
      const period = await page.getByTestId('intel-period').locator('[aria-checked="true"]').innerText()
      const panel = page.getByTestId('intel-killzones-panel')
      await panel.scrollIntoViewIfNeeded()
      const cells = await panel.locator('[data-testid="killzone-cell"]').evaluateAll((els) => els.map((e) => ({ d: e.getAttribute('data-weekday'), h: e.getAttribute('data-hour'), label: e.getAttribute('aria-label') })))
      const legend = plain(await panel.innerText())
      // the oracle: own part (not a household member's, not paid from a goal) of expenses with a time, 01.07.2026 – 21.12.2026
      const tx = recordsOf(dataDir, 'transactions').filter((t) => t.date >= '2026-07-01' && t.date <= '2026-12-21' && t.kind === 'expense')
      const own = (t: any): number => {
        if (t.goalId) return 0
        if (!t.splits?.length) return t.refundable ? 0 : Math.max(0, -t.amount)
        return Math.max(0, -t.splits.filter((s: any) => !s.refundable && !s.goalId).reduce((a: number, s: any) => a + s.amount, 0))
      }
      const grid = new Map<string, { cost: number; n: number }>()
      let withT = 0
      let without = 0
      for (const t of tx) {
        const c = own(t)
        if (c <= 0) continue
        if (!t.time) {
          without++
          continue
        }
        withT++
        const wd = ((new Date(`${t.date}T12:00:00Z`).getUTCDay() + 6) % 7) + 1
        const k = `${wd}:${Number(t.time.slice(0, 2))}`
        const g = grid.get(k) ?? { cost: 0, n: 0 }
        g.cost += c
        g.n++
        grid.set(k, g)
      }
      const zl = (g: number) => `${(g / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} zł`
      const mismatches: string[] = []
      for (const c of cells) {
        const o = grid.get(`${c.d}:${c.h}`)
        const lab = plain(c.label)
        if (!o || !lab.includes(`${o.n} zak.`) || !lab.includes(zl(o.cost))) mismatches.push(`${c.d}:${c.h} ekran „${lab}” wyrocznia ${o ? `${o.n} zak. ${zl(o.cost)}` : 'brak'}`)
      }
      for (const [k] of grid) if (!cells.some((c) => `${c.d}:${c.h}` === k)) mismatches.push(`${k}: na ekranie brak pola, wyrocznia ${JSON.stringify(grid.get(k))}`)
      const top = [...grid.entries()].sort((a, b) => b[1].cost - a[1].cost).slice(0, 4)
      const imported00 = tx.filter((t) => t.bank && t.time === '00:00').length
      say(P, 'WY.9 odczyt', {
        okres: period,
        pol_na_ekranie: cells.length,
        pol_wyrocznia: grid.size,
        rozbieznosci: mismatches,
        licznik_ekran: /Zakupy z godziną: \d+, bez godziny: \d+/.exec(legend)?.[0],
        licznik_wyrocznia: `z godziną: ${withT}, bez godziny: ${without}`,
        najwiecej_ekran: /najwięcej: [^\n]+/.exec(legend)?.[0],
        top4_wyrocznia: top.map(([k, v]) => `${k} ${v.n} zak. ${zl(v.cost)}`),
        piatek_18_ekran: cells.find((c) => c.d === '5' && c.h === '18')?.label,
        piatek_19_ekran: cells.find((c) => c.d === '5' && c.h === '19')?.label,
        import_z_godzina_00: imported00
      })
      expect(mismatches).toEqual([])
      await panel.screenshot({ path: join(SHOTS, 'WY.28-kiedy-wydajesz.png') })
    })

    // ======================= WY.28 – the other charts
    await step(P, 'WY.28', async () => {
      await page.getByTestId('intel-tab-forecasts').click()
      await page.waitForTimeout(800)
      await page.getByTestId('intel-forecast').screenshot({ path: join(SHOTS, 'WY.28-prognoza.png') })
      await page.getByTestId('intel-course').screenshot({ path: join(SHOTS, 'WY.28-kurs.png') }).catch(async () => page.screenshot({ path: join(SHOTS, 'WY.28-prognozy.png') }))
      await page.screenshot({ path: join(SHOTS, 'WY.28-prognozy-strona.png') })
      await page.getByTestId('intel-tab-spending').click()
      await page.waitForTimeout(500)
      await page.screenshot({ path: join(SHOTS, 'WY.28-wydatki-strona.png') })
      await page.getByTestId('intel-tab-structure').click()
      await page.waitForTimeout(500)
      await page.screenshot({ path: join(SHOTS, 'WY.28-struktura-strona.png') })
    })

    // ======================= WY.25 – glossary and tooltips of Analizy
    await step(P, 'WY.25', async () => {
      await page.keyboard.press('F1')
      await expect(page.getByTestId('shortcuts-glossary')).toBeVisible()
      const terms = (await page.getByTestId('glossary-term').allInnerTexts()).map(plain)
      await page.screenshot({ path: join(SHOTS, 'WY.25-slowniczek.png') })
      await page.keyboard.press('Escape')
      const words: Record<string, { ict: string[]; refs: string[] }> = {}
      for (const tab of ['structure', 'spending', 'forecasts', 'log']) {
        await page.getByTestId(`intel-tab-${tab}`).click()
        await page.waitForTimeout(500)
        const w = await pageWords(page)
        words[tab] = {
          ict: [w.text, ...w.titles].filter((s) => ICT.test(s)).map((s) => s.slice(0, 160)),
          refs: w.titles.filter((s) => REFS.test(s)).map((s) => s.slice(0, 160))
        }
      }
      say(P, 'WY.25 słowniczek', { liczba: terms.length, bez_zdania: terms.filter((t) => !/ – .{12,}/.test(t)), z_odsylaczem: terms.filter((t) => REFS.test(t)), z_ict: terms.filter((t) => ICT.test(t)), terminy: terms.map((t) => t.split(' – ')[0]) })
      say(P, 'WY.25 Analizy – ICT i odsyłacze w tekstach i dymkach', words)
    })

    // ======================= IN.25 – the screens in both modes (and ICT / references on each)
    const screens: Array<[string, string, string]> = [
      ['pulpit', '1', 'page-bridge'],
      ['operacje', '2', 'page-operations'],
      ['import', '3', 'page-import'],
      ['plan-miesiaca', '4', 'page-month'],
      ['stale-koszty', '5', 'page-cargo'],
      ['cele', '6', 'page-starmap'],
      ['nadchodzace', '7', 'page-radar'],
      ['analizy', '9', 'page-intel'],
      ['raporty', '0', 'page-reports']
    ]
    const found: Record<string, { ict: string[]; refs: string[] }> = {}
    for (const theme of ['Jasny', 'Ciemny'] as const) {
      await step(P, `IN.25 ${theme}`, async () => {
        await page.keyboard.press('Control+,')
        await page.getByTestId('settings-tab-view').click()
        await page.getByTestId('settings-theme').getByRole('radio', { name: theme }).click()
        await page.waitForTimeout(600)
        const tag = theme === 'Jasny' ? 'jasny' : 'ciemny'
        await page.screenshot({ path: join(SHOTS, `IN.25-${tag}-ustawienia.png`) })
        for (const [name, key, id] of screens) {
          await page.keyboard.press(`Control+${key}`)
          await page.locator(`[data-testid="${id}"]`).first().waitFor({ timeout: 30_000 }).catch(() => undefined)
          await page.waitForTimeout(900)
          await page.screenshot({ path: join(SHOTS, `IN.25-${tag}-${name}.png`) })
          if (theme === 'Jasny') {
            const w = await pageWords(page)
            found[name] = { ict: [w.text, ...w.titles].filter((s) => ICT.test(s)).map((s) => s.slice(0, 160)), refs: w.titles.filter((s) => REFS.test(s)).map((s) => s.slice(0, 160)) }
          }
        }
        await page.keyboard.press('Control+1')
        await page.waitForTimeout(400)
        await page.keyboard.press('Control+k')
        await expect(page.getByTestId('palette')).toBeVisible()
        await page.waitForTimeout(400)
        await page.screenshot({ path: join(SHOTS, `IN.25-${tag}-paleta.png`) })
        await page.keyboard.press('Escape')
        await page.evaluate('window.fi.quickOpen()')
        let quick: Page | undefined
        await expect.poll(() => (quick = m.app.windows().find((w) => w.url().includes('quick=1'))), { timeout: 20_000 }).toBeTruthy()
        await expect(quick!.getByTestId('quick-amount')).toBeVisible()
        await quick!.waitForTimeout(500)
        await quick!.screenshot({ path: join(SHOTS, `IN.25-${tag}-szybki-wpis.png`) })
        await quick!.keyboard.press('Escape')
        await page.waitForTimeout(500)
      })
    }
    say(P, 'IN.25 / WY.25 – ICT i odsyłacze na ekranach (tryb jasny)', found)

    // ======================= OKNO-1024
    for (const [w, h] of [
      [1280, 900],
      [1024, 768]
    ] as const) {
      await step(P, `okno ${w}`, async () => {
        await size(m, w, h)
        await expect.poll(() => page.evaluate('window.innerWidth')).toBe(w)
        const inner = await page.evaluate('[window.innerWidth, window.innerHeight, window.devicePixelRatio]')
        await go(page, '2', 'page-operations')
        await page.getByTestId('operation-row').first().click()
        await expect(page.getByTestId('operation-editor')).toBeVisible()
        await page.waitForTimeout(800)
        const list = await page.getByTestId('operations-list').boundingBox()
        const editor = await page.getByTestId('operation-editor').boundingBox()
        // cells whose text is cut (scrollWidth > clientWidth) in the first rows of the list
        const cut = await page.evaluate(() => {
          const d = (globalThis as any).document
          const rows = [...d.querySelectorAll('[data-testid="operation-row"]')].slice(0, 12)
          const out: string[] = []
          for (const r of rows as any[]) for (const c of r.querySelectorAll('*')) if (c.children.length === 0 && c.scrollWidth > c.clientWidth + 1 && c.textContent.trim()) out.push(`${c.textContent.trim()} (${c.clientWidth}/${c.scrollWidth}px)`)
          const head = [...d.querySelectorAll('[data-testid="operations-list"] [role="columnheader"], [data-testid="operations-header"] *')].map((e: any) => `${e.textContent.trim()}:${Math.round(e.getBoundingClientRect().width)}`).filter((s: string) => !s.startsWith(':'))
          return { out: out.slice(0, 30), head: head.slice(0, 30) }
        })
        await page.screenshot({ path: join(IMG, `${w}-operacje-edytor.png`) })
        say(P, `OKNO ${w}×${h} Operacje`, { inner, lista: list, edytor: editor, uciete: cut.out, kolumny: cut.head })
        await page.keyboard.press('Escape')
        await go(page, '0', 'page-reports')
        await page.getByRole('radio', { name: 'Podsumowanie miesiąca' }).click()
        await page.getByTestId('reports-debrief-month').selectOption('2026-11')
        await page.waitForTimeout(800)
        const sankey = page.getByTestId('reports-sankey')
        await sankey.scrollIntoViewIfNeeded()
        const labels = (await sankey.getByTestId('reports-sankey-label').allTextContents()).map(plain)
        const sb = await sankey.boundingBox()
        await page.screenshot({ path: join(IMG, `${w}-sankey.png`) })
        say(P, `OKNO ${w}×${h} Sankey`, { szerokosc: sb?.width, etykiet: labels.length, uciete: labels.filter((l) => l.includes('…')), wszystkie: labels })
      })
    }

    // ======================= DW.20 – after the freeze of the day (20 s after the opening + 5 s quiet)
    await step(P, 'DW.20', async () => {
      const wait = 60_000 - (Date.now() - t0)
      if (wait > 0) await page.waitForTimeout(wait)
      const osc = (await page.evaluate('globalThis.__osc')) as string[]
      const seen = (await page.evaluate('globalThis.__seen')) as string[]
      const dialogs = await page.getByRole('dialog').allInnerTexts()
      const dirs = recordsOf(dataDir, 'game')
      say(P, 'DW.20', {
        sekund_od_otwarcia: Math.round((Date.now() - t0) / 1000),
        oscylatory: osc,
        fanfara_awansu_1046Hz: osc.includes('triangle:1046.5'),
        teksty_awansu_dodane: seen,
        okna_dialogowe: dialogs,
        rekordy_gry: dirs.length,
        awanse_w_rekordach: dirs.flatMap((g) => g.promotions ?? []).slice(-3)
      })
      await page.keyboard.press('Control+1')
      await page.waitForTimeout(600)
      await page.screenshot({ path: join(SHOTS, 'DW.20-pulpit-po-zamrozeniu.png') })
      expect(osc.includes('triangle:1046.5')).toBe(false)
      expect(seen.filter((s) => /Awans|Stopień od/.test(s))).toEqual([])
    })
    say(P, 'błędy okna', m.errors)
  } finally {
    await m.stop()
  }
})
