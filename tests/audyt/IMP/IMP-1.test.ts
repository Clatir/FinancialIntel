// bug IMP-1: wiersz zrzutu bez odczytanej kwoty znika bez śladu (staje się „nagłówkiem dnia”), a jego dzień liczy się jako pokazany w całości – inny zakup łączy się z operacją z tego dnia
import { expect, it } from 'vitest'
import { categoryIndex } from '../../../src/shared/calc/operations'
import { createDefaultSettings } from '../../../src/shared/defaults'
import { parseMbank, type MbankFile } from '../../../src/shared/import/mbank'
import { buildImport, coverageOf, planImport, type ImportChoices } from '../../../src/shared/import/reconcile'
import { screenFile } from '../../../src/shared/import/screen/file'
import { readScreen } from '../../../src/shared/import/screen/layout'
import type { OcrLine, OcrWord } from '../../../src/shared/import/screen/types'
import { MBANK_ACCOUNT_ID, type Transaction } from '../../../src/shared/schema'

const TODAY = '2026-12-11'
const settings = createDefaultSettings('2026-01-01T00:00:00.000Z').settings
const ctx = () => ({ rules: [], ownNames: ['JAN KAPITAN'], categories: categoryIndex(settings.categories) })
let seq = 0
const makeId = () => `01K6${String(++seq).padStart(22, '0')}`
const emptyChoices = (): ImportChoices => ({ themes: {}, rememberThemes: {}, groups: {}, rows: {}, remember: {}, noMerge: {}, removeVanished: {}, restoreDeleted: {}, skip: {}, moveHere: {} })

/** A word at [x0, x1) on a row whose text is 36 px tall from `y` (as Tesseract reads the prepared image ×3). */
const w = (text: string, x0: number, x1: number, y: number): OcrWord => ({ text, confidence: 93, x0, x1, y0: y, y1: y + 36 })

/** A row of mBank's light list: the date, the name, the category „X - Y”, the amount words. */
function mbankRow(y: number, date: string, name: string[], category: [string, string], amount: string[]): OcrLine {
  const words: OcrWord[] = [w(date, 60, 250, y)]
  let x = 400
  for (const n of name) {
    words.push(w(n, x, x + n.length * 22, y))
    x += n.length * 22 + 15
  }
  words.push(w(category[0], 900, 900 + category[0].length * 22, y), w('-', 1100, 1115, y), w(category[1], 1130, 1130 + category[1].length * 22, y))
  x = 1700
  for (const a of amount) {
    words.push(w(a, x, x + a.length * 24, y))
    x += a.length * 24 + 15
  }
  return { words }
}

/** mBank's list of operations (CSV) of 1.–4.12, imported before. */
function lista(rows: Array<[string, string, number]>): MbankFile {
  const pl = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`
  const zl = (g: number) => `${g < 0 ? '-' : ''}${Math.floor(Math.abs(g) / 100)},${String(Math.abs(g) % 100).padStart(2, '0')}`
  const lines = ['#Klient;;;', 'JAN KAPITAN;;;', '#Za okres:;;;', '01.12.2026;04.12.2026;;', '#Data operacji;#Opis operacji;#Kategoria;#Kwota']
  for (const [date, desc, amount] of rows) lines.push(`${pl(date)};${desc};;${zl(amount)} PLN`)
  return parseMbank(`${lines.join('\r\n')}\r\n`)
}

function importOnto(f: MbankFile, existing: readonly Transaction[]) {
  const plan = planImport(f, MBANK_ACCOUNT_ID, existing, ctx())
  const result = buildImport(plan, emptyChoices(), { now: '2026-12-05T10:00:00.000Z', makeId, rules: [] })
  return { plan, after: [...existing, ...result.create] }
}

it.fails('IMP-1: wiersz zrzutu bez odczytanej kwoty nie czyni swojego dnia „pokazanym w całości” – inny zakup 5.12 jest nowy', () => {
  // The budget: mBank's CSV of 1.–4.12, the café of 3.12 among them.
  const budget = importOnto(
    lista([
      ['2026-12-01', 'SKLEP OLA  ZAKUP PRZY UŻYCIU KARTY W KRAJU', -3000],
      ['2026-12-02', 'BOLT.EU  ZAKUP PRZY UŻYCIU KARTY - INTERNET', -1249],
      ['2026-12-03', 'KAWIARNIA MOKKA  ZAKUP PRZY UŻYCIU KARTY W KRAJU', -1200],
      ['2026-12-04', 'SKLEP OLA  ZAKUP PRZY UŻYCIU KARTY W KRAJU', -2499]
    ]),
    []
  ).after
  expect(budget).toHaveLength(4)

  // A screenshot of mBank's list 1.–6.12: the café of 3.12 with its amount misread („l2,0O”), another café purchase 5.12.
  const read = readScreen(
    [
      mbankRow(300, '6.12.2026', ['Apteka'], ['Zdrowie', 'apteka'], ['-19,99', 'PLN']),
      mbankRow(420, '5.12.2026', ['Kawiarnia', 'Mokka'], ['Osobiste', 'kawa'], ['-12,00', 'PLN']),
      mbankRow(540, '4.12.2026', ['Sklep', 'Ola'], ['Osobiste', 'inne'], ['-24,99', 'PLN']),
      mbankRow(660, '3.12.2026', ['Kawiarnia', 'Mokka'], ['Osobiste', 'kawa'], ['-l2,0O', 'PLN']),
      mbankRow(780, '2.12.2026', ['Bolt'], ['Transport', 'taxi'], ['-12,49', 'PLN']),
      mbankRow(900, '1.12.2026', ['Sklep', 'Ola'], ['Osobiste', 'inne'], ['-30,00', 'PLN'])
    ],
    [],
    TODAY
  )
  expect(read.source).toBe('mbank')
  // The rows read with their amounts (taken by default).
  expect(read.rows.filter((r) => r.amount != null).map((r) => [r.date, r.amount])).toEqual([
    ['2026-12-06', -1999],
    ['2026-12-05', -1200],
    ['2026-12-04', -2499],
    ['2026-12-02', -1249],
    ['2026-12-01', -3000]
  ])
  const file = screenFile(read.rows)
  // Correct: the day of the row whose amount was not read is not „shown whole, empty” (T817 – its row is not in the file).
  const covers = coverageOf(file)
  const plan = planImport(file, MBANK_ACCOUNT_ID, budget, ctx())
  const cafe5 = plan.rows.find((p) => p.row.date === '2026-12-05')!
  // Correct: the café of 5.12 is another purchase – new, not „known” as the café of 3.12 (B5 ±3 days).
  expect({ covered3: covers('2026-12-03'), cafe5: cafe5.status }).toEqual({ covered3: false, cafe5: 'new' })
})
