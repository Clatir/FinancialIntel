// Machine acceptance, group `raporty`: RE.6 (CSV – special characters and formulas), RE.9 (the files Excel opens – the
// bytes: separator, BOM, numbers and dates of the XLSX, widths), RE.10 (the PDFs of the month summary and the year review
// – pdftotext against the screen, Polish letters, fonts, the first pages as PNG). The persona „rok” with operations whose
// cells look like formulas, a note with `;` `"` and a line break, Polish letters and a receipt with parts (10.12.2026).
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { startMachine, text, useState } from './lab'
import {
  answerSave,
  go,
  grosze,
  OUT,
  parseCsv,
  pdfFonts,
  pdfInfo,
  pdfPages,
  pdfText,
  plain,
  proposed,
  recordsOf,
  say,
  special,
  step,
  toasts,
  waitFile,
  xlsxList,
  xlsxPart
} from './raporty-pomoc'

const P = 'raporty-eksport'

async function dateIn(page: Page, id: string, v: string): Promise<void> {
  const f = page.getByTestId(id)
  await f.click()
  await f.fill(v)
  await f.press('Enter')
  await page.waitForTimeout(300)
}

test('RE.6, RE.9, RE.10: eksport CSV / Excel / PDF na stanie „rok” ze znakami specjalnymi', async () => {
  const { dataDir } = useState('rok', P)
  special(dataDir)
  writeFileSync(join(OUT, `${P}.log`), `# ${new Date().toISOString()}\n`)
  const m = await startMachine({ dataDir, clock: '2026-12-21 10:00:00', config: { prefs: { sounds: { enabled: false }, notify: { briefing: false } } } })
  const { page, app } = m
  const files: Record<string, string> = {}
  try {
    await page.getByTestId('page-bridge').waitFor({ timeout: 120_000 })
    await page.waitForTimeout(1500)

    // ---------------- the exports of the whole budget (01.10.2025 – today)
    await go(page, '0', 'page-reports')
    await page.getByRole('radio', { name: 'Eksport' }).click()
    await dateIn(page, 'export-from', '01.10.2025')
    say(P, 'pola okresu', { od: await page.getByTestId('export-from').inputValue(), do: await page.getByTestId('export-to').inputValue() })
    for (const [k, id, ext] of [
      ['ops', 'export-operations-csv', 'csv'],
      ['parts', 'export-parts-csv', 'csv'],
      ['months', 'export-months-csv', 'csv'],
      ['xlsx', 'export-xlsx', 'xlsx']
    ] as const) {
      const f = join(OUT, `re-${k}.${ext}`)
      await answerSave(app, f)
      await page.getByTestId(id).click()
      const ok = await waitFile(f)
      await page.waitForTimeout(800)
      files[k] = f
      say(P, `eksport ${k}`, `${ok ? 'zapisany' : 'BRAK'} ${f}; komunikat: ${JSON.stringify(await toasts(page))}`)
    }
    say(P, 'nazwy proponowane', (await proposed(app)).map((o) => o.defaultPath))
    await m.shot('raporty-eksport-panel')

    // ---------------- PDF of the month summary (11.2026) and of the year review (2026), with the screens
    await page.getByRole('radio', { name: 'Podsumowanie miesiąca' }).click()
    await page.getByTestId('reports-debrief-month').selectOption('2026-11')
    await page.waitForTimeout(600)
    const debriefScreen = await text(page, '[data-testid="reports-debrief"]')
    writeFileSync(join(OUT, 're-debrief-2026-11-ekran.txt'), debriefScreen)
    await m.shot('raporty-debrief-ekran')
    files.debrief = join(OUT, 're-debriefing.pdf')
    await answerSave(app, files.debrief)
    await page.getByTestId('reports-debrief-pdf').click()
    say(P, 'PDF podsumowania', `${(await waitFile(files.debrief)) ? 'zapisany' : 'BRAK'}; ${JSON.stringify(await toasts(page))}`)
    await page.getByRole('radio', { name: 'Przegląd roczny' }).click()
    await page.getByTestId('reports-year-select').selectOption('2026')
    await page.waitForTimeout(600)
    const yearScreen = await text(page, '[data-testid="reports-year"]').catch(async () => text(page, '[data-testid="page-reports"]'))
    writeFileSync(join(OUT, 're-year-2026-ekran.txt'), yearScreen)
    files.year = join(OUT, 're-przeglad.pdf')
    await answerSave(app, files.year)
    await page.getByTestId('reports-year-pdf').click()
    say(P, 'PDF przeglądu', `${(await waitFile(files.year)) ? 'zapisany' : 'BRAK'}; ${JSON.stringify(await toasts(page))}`)
    say(P, 'nazwy proponowane (z PDF)', (await proposed(app)).map((o) => o.defaultPath))
    say(P, 'błędy okna', m.errors)
  } finally {
    await m.stop()
  }

  // ======================= the files
  // ---- RE.6: the operations CSV, byte by byte
  await step(P, 'RE.6 CSV operacji', async () => {
    const buf = (await import('node:fs')).readFileSync(files.ops!)
    const raw = buf.toString('utf8')
    const bom = buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf
    const rows = parseCsv(raw)
    const header = rows[0]!
    const mine = rows.filter((r) => r.some((c) => /SUMA|600 100|rabat|@firma|Zażółć|Carrefour|Tab/.test(c)))
    const rawLines = raw.split('\r\n').filter((l) => /SUMA|600 100|rabat|@firma|Zażółć|Carrefour|cytat|nowa linia/.test(l))
    say(P, 'RE.6 nagłówek', { bom, crlf: raw.includes('\r\n'), kolumn: header.length, header, wierszy: rows.length - 1, cp1250: !raw.includes('\ufffd') })
    say(P, 'RE.6 wiersze specjalne (po parsowaniu)', mine)
    say(P, 'RE.6 surowe linie pliku', rawLines)
    expect(bom).toBe(true)
    for (const r of mine) expect(r.length).toBe(header.length)
    const cells = mine.flat()
    for (const v of ["'=SUMA(A1)", "'+48 600 100 200", "'-rabat", "'@firma", 'Zażółć gęślą jaźń']) expect(cells).toContain(v)
    expect(raw).toContain('"a;b ""cytat""\nnowa linia; koniec"')
  })
  // ---- RE.9: CSVs as Excel opens them; the XLSX unpacked
  await step(P, 'RE.9 CSV i XLSX', async () => {
    const fs = await import('node:fs')
    for (const k of ['ops', 'parts', 'months'] as const) {
      const raw = fs.readFileSync(files[k]!).toString('utf8')
      const rows = parseCsv(raw)
      const h = rows[0]!
      const amountCols = h.map((c, i) => [c, i] as const).filter(([c]) => /kwota|zł/i.test(c))
      const bad = rows.slice(1).filter((r) => r.length !== h.length).length
      const sums = amountCols.map(([c, i]) => [c, rows.slice(1).reduce((s, r) => s + (grosze(r[i] ?? '') || 0), 0) / 100, rows.slice(1).filter((r) => r[i] && Number.isNaN(grosze(r[i]!))).length])
      const dateCol = h.findIndex((c) => /data/i.test(c))
      say(P, `RE.9 ${k}.csv`, {
        bom: raw.startsWith('\ufeff'),
        sep: raw.split('\r\n')[0]!.includes(';') ? ';' : '?',
        sepLine: raw.startsWith('\ufeffsep=') || raw.startsWith('sep='),
        kolumny: h,
        wierszy: rows.length - 1,
        wierszy_o_zlej_liczbie_kolumn: bad,
        sumy_kolumn_kwot: sums,
        przyklad_daty: dateCol >= 0 ? rows[1]?.[dateCol] : null,
        przyklad_wiersza: rows[1]
      })
    }
    const x = files.xlsx!
    const list = xlsxList(x)
    const wb = xlsxPart(x, 'xl/workbook.xml')
    const sheets = [...wb.matchAll(/<sheet [^>]*name="([^"]+)"/g)].map((mm) => mm[1])
    say(P, 'RE.9 xlsx części', { pliki: list, arkusze: sheets })
    const ss = list.includes('xl/sharedStrings.xml') ? xlsxPart(x, 'xl/sharedStrings.xml') : ''
    const strings = [...ss.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((mm) => mm[1]!.replace(/<[^>]+>/g, ''))
    for (const f of list.filter((p) => /^xl\/worksheets\/sheet\d+\.xml$/.test(p))) {
      const xml = xlsxPart(x, f)
      const cols = [...xml.matchAll(/<col [^>]*>/g)].map((mm) => mm[0])
      const rowsXml = [...xml.matchAll(/<row [^>]*>([\s\S]*?)<\/row>/g)].map((mm) => mm[1]!)
      const cellsOf = (r: string) =>
        [...r.matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map((mm) => {
          const t = /t="(\w+)"/.exec(mm[2]!)?.[1] ?? 'n'
          const s = /s="(\d+)"/.exec(mm[2]!)?.[1]
          const v = /<v>([\s\S]*?)<\/v>/.exec(mm[3] ?? '')?.[1] ?? /<t[^>]*>([\s\S]*?)<\/t>/.exec(mm[3] ?? '')?.[1] ?? ''
          return { col: mm[1]!, t, s, v: t === 's' ? strings[Number(v)] : v }
        })
      const head = rowsXml[0] ? cellsOf(rowsXml[0]) : []
      const second = rowsXml[1] ? cellsOf(rowsXml[1]) : []
      // the amount column: its header names „Kwota”; the sum of its numbers
      const amountCol = head.find((c) => /^Kwota/i.test(String(c.v)))?.col
      let sum = 0
      let numeric = 0
      let text = 0
      for (const r of rowsXml.slice(1)) {
        const c = cellsOf(r).find((cc) => cc.col === amountCol)
        if (!c) continue
        if (c.t === 'n') {
          sum += Number(c.v)
          numeric++
        } else text++
      }
      say(P, `RE.9 ${f}`, { szerokosci: cols, naglowek: head.map((c) => c.v), drugi_wiersz: second, kolumna_kwot: amountCol, liczb: numeric, tekstem: text, suma: Math.round(sum * 100) / 100, wierszy: rowsXml.length - 1 })
    }
    const styles = xlsxPart(x, 'xl/styles.xml')
    say(P, 'RE.9 style (numFmt)', [...styles.matchAll(/<numFmt [^>]*>/g)].map((mm) => mm[0]))
    const special = strings.filter((s) => /SUMA|600 100|rabat|@firma|Zażółć|cytat/.test(s))
    say(P, 'RE.9 xlsx – teksty specjalne (shared strings)', special)
    // independent sum of the records in the period (expenses and incomes, all kinds) for comparison
    const tx = recordsOf(dataDir, 'transactions').filter((t) => !t.deletedAt && t.date >= '2025-10-01' && t.date <= '2026-12-21')
    say(P, 'RE.9 rekordy w okresie (folder)', { operacji: tx.length, suma_kwot: tx.reduce((s, t) => s + t.amount, 0) / 100, przyszlych: recordsOf(dataDir, 'transactions').filter((t) => t.date > '2026-12-21').length })
  })
  // ---- RE.10: the PDFs
  await step(P, 'RE.10 PDF', async () => {
    for (const k of ['debrief', 'year'] as const) {
      const f = files[k]!
      const t = pdfText(f)
      writeFileSync(join(OUT, `re-${k}.txt`), t)
      say(P, `RE.10 ${k} pdfinfo`, pdfInfo(f).split('\n').filter((l) => /Pages|Page size|Producer|Title/.test(l)))
      say(P, `RE.10 ${k} czcionki`, pdfFonts(f))
      say(P, `RE.10 ${k} tekst (początek)`, t.slice(0, 3500))
      say(P, `RE.10 ${k} strony PNG`, pdfPages(f, join(OUT, `re-${k}-strona`), 3))
      say(P, `RE.10 ${k} polskie litery / znaki zastępcze`, { polskie: /[ąęłńóśźżĄĘŁŃÓŚŹŻ]/.test(t), zastepcze: (t.match(/\ufffd|□/g) ?? []).length, http: /https?:\/\//.test(t) })
      // amounts of the screen absent from the PDF
      const screen = (await import('node:fs')).readFileSync(join(OUT, k === 'debrief' ? 're-debrief-2026-11-ekran.txt' : 're-year-2026-ekran.txt'), 'utf8')
      const amounts = [...new Set(plain(screen).match(/[+−-]?\d{1,3}(?: \d{3})*,\d{2}/g) ?? [])]
      const pdfPlain = plain(t).replace(/\s+/g, ' ')
      const missing = amounts.filter((a) => !pdfPlain.includes(a.replace('−', '-')) && !pdfPlain.includes(a))
      say(P, `RE.10 ${k} kwoty z ekranu: ${amounts.length}, brak w PDF: ${missing.length}`, missing)
    }
  })
})
