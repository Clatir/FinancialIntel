/**
 * The correctness review of 22.12.2026 – IMP-1, IMP-2:
 * - a screenshot's row whose amount was not read is a row to check (`amount: null`, `doubt: 'amount'`, not taken by default),
 *   never a day's header – its day is no day „shown whole, empty” (T817), another purchase alike a few days on stays new;
 * - the audit of the rules gives a rule's archived category to nothing, as the import does (N86) – nothing „niespójne”,
 *   nothing for „Zastosuj do historii” to write into it.
 */
import { describe, expect, it } from 'vitest'
import { categoryIndex } from '@shared/calc/operations'
import { createDefaultSettings } from '@shared/defaults'
import { auditRules, inconsistentCount } from '@shared/import/audit'
import { classifyRow, ruleTargetOf } from '@shared/import/classify'
import { parseMbank, type MbankFile, type MbankRow } from '@shared/import/mbank'
import { buildImport, coverageOf, planImport, type ImportChoices } from '@shared/import/reconcile'
import { screenFile } from '@shared/import/screen/file'
import { readScreen } from '@shared/import/screen/layout'
import type { OcrLine, OcrWord } from '@shared/import/screen/types'
import { defaultCategoryId, importRuleSchema, MBANK_ACCOUNT_ID, SCHEMA_VERSION, transactionSchema, type ImportRule, type Transaction } from '@shared/schema'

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

/** A screenshot of mBank's list 1.–6.12: the café of 3.12 with its amount misread („l2,0O”), another café purchase 5.12. */
const misread = () =>
  readScreen(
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

describe('IMP-1: wiersz zrzutu bez odczytanej kwoty', () => {
  it('IMP-1: wiersz zrzutu bez odczytanej kwoty nie czyni swojego dnia „pokazanym w całości” – inny zakup 5.12 jest nowy', () => {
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

    const read = misread()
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
    // The day of the row whose amount was not read is not „shown whole, empty” (T817 – its row is not in the file).
    const covers = coverageOf(file)
    const plan = planImport(file, MBANK_ACCOUNT_ID, budget, ctx())
    const cafe5 = plan.rows.find((p) => p.row.date === '2026-12-05')!
    // The café of 5.12 is another purchase – new, not „known” as the café of 3.12 (B5 ±3 days).
    expect({ covered3: covers('2026-12-03'), cafe5: cafe5.status }).toEqual({ covered3: false, cafe5: 'new' })
  })

  it('wiersz na liście do sprawdzenia: data, nazwa bez zepsutej kwoty, kategoria, kwota do wpisania; dzień wśród niewziętych', () => {
    const read = misread()
    const row = read.rows.find((r) => r.amount == null)
    expect(row).toEqual({ date: '2026-12-03', time: null, name: 'Kawiarnia Mokka', amount: null, category: 'Osobiste - kawa', cancelled: false, doubt: 'amount', text: expect.stringContaining('-l2,0O') })
    // The next row (2.12) keeps its own date – the row without an amount is no day's header.
    expect(read.rows.map((r) => r.date)).toEqual(['2026-12-06', '2026-12-05', '2026-12-04', '2026-12-03', '2026-12-02', '2026-12-01'])
    expect(screenFile(read.rows).notTakenDays).toEqual(['2026-12-03'])
  })

  it('XTB: nagłówek dnia zostaje nagłówkiem; wiersz z „Szczegóły” bez kwoty – do sprawdzenia z datą nagłówka', () => {
    const header = (y: number, ...words: string[]): OcrLine => {
      let x = 60
      return {
        words: words.map((t) => {
          const word = w(t, x, x + t.length * 22, y)
          x += t.length * 22 + 15
          return word
        })
      }
    }
    const xtbRow = (y: number, name: string, amount: string[]): OcrLine => {
      const words = [w(name, 165, 165 + name.length * 20, y)]
      let x = 1890
      for (const a of amount) {
        words.push(w(a, x, x + a.length * 24, y))
        x += a.length * 24 + 15
      }
      words.push(w('Szczegóły', 2790, 2975, y))
      return { words }
    }
    const read = readScreen([header(300, '20', 'listopada'), xtbRow(420, 'Sklep', ['-24.99', 'PLN']), xtbRow(560, 'Kawiarnia', ['-l2.5O', 'PŁN']), xtbRow(700, 'Apteka', ['-10.50', 'PLN'])], [], TODAY)
    expect(read.source).toBe('xtb')
    expect(read.rows.map((r) => [r.date, r.name, r.amount, r.doubt])).toEqual([
      ['2026-11-20', 'Sklep', -2499, null],
      ['2026-11-20', 'Kawiarnia', null, 'amount'],
      ['2026-11-20', 'Apteka', -1050, null]
    ])
  })

  it('linia z datą i słowami, ale bez znaku wiersza (kategorii, „Szczegóły”, waluty) – dalej nagłówek, nie wiersz', () => {
    const read = readScreen(
      [
        { words: [w('3.12.2026', 60, 250, 100), w('Środa', 300, 420, 100)] },
        { words: [w('Kino', 60, 160, 200), w('-18,00', 1700, 1840, 200), w('PLN', 1855, 1930, 200)] }
      ],
      [],
      TODAY
    )
    expect(read.rows.map((r) => [r.date, r.name, r.amount])).toEqual([['2026-12-03', 'Kino', -1800]])
  })
})

describe('IMP-2: audyt reguł a kategoria zarchiwizowana', () => {
  // „Jedzenie” (the rule's category, archived since) and „Spożywcze” (where the user moved the purchases by hand).
  const AT = '2026-01-01T00:00:00.000Z'
  const OLD = defaultCategoryId(1, 3)
  const NEW = defaultCategoryId(1, 1)
  const categories = categoryIndex(settings.categories.map((c) => (c.id === OLD ? { ...c, archived: true } : c)))
  const SHOP = 'ZABKA Z1234 WARSZAWA'
  const { target } = ruleTargetOf({ counterparty: SHOP, title: '' })
  const rule: ImportRule = importRuleSchema.parse({ id: makeId(), match: target.key, mode: 'exact', direction: 'out', label: 'Żabka', kind: 'expense', categoryId: OLD, learned: true, hits: 3, updatedAt: AT })
  const bankRow = (date: string, amount: number): MbankRow => ({ line: 1, date, description: SHOP, operation: 'ZAKUP PRZY UŻYCIU KARTY', counterparty: SHOP, title: '', accountNo: '', category: '', amount, pending: false, balanceAfter: null })
  const tx = (date: string, amount: number, categoryId = NEW): Transaction =>
    transactionSchema.parse({
      schemaVersion: SCHEMA_VERSION,
      id: makeId(),
      createdAt: AT,
      updatedAt: AT,
      date,
      accountId: MBANK_ACCOUNT_ID,
      amount,
      kind: 'expense',
      categoryId,
      counterparty: 'Żabka',
      bank: { key: `k-${date}-${amount}`, description: SHOP, counterparty: SHOP, operation: 'ZAKUP PRZY UŻYCIU KARTY', importedAt: AT }
    })

  it('IMP-2: audyt nie proponuje przeniesienia operacji do kategorii zarchiwizowanej, której import już nie nadaje', () => {
    // The import (N86, T232): the rule's archived category is not given – the user is asked for a new one.
    const imported = classifyRow(bankRow('2026-12-10', -1250), { rules: [rule], ownNames: [], categories, accountId: MBANK_ACCOUNT_ID })
    expect(imported.decision.ruleId).toBe(rule.id)
    expect(imported.decision.categoryId).toBeNull()

    // The purchases the user moved to „Spożywcze” after archiving „Jedzenie”: the same rule in the audit.
    const ops = [tx('2026-12-01', -1250), tx('2026-12-05', -890)]
    const audit = auditRules([rule], ops, {}, [], undefined, categories)
    expect(audit.hits.get(rule.id)).toHaveLength(2)
    // Nothing „niespójne” and nothing for „Zastosuj do historii” to write into the archived category.
    expect(audit.differ.get(rule.id) ?? []).toEqual([])
    expect(inconsistentCount(audit)).toBe(0)
  })

  it('kategoria reguły w użyciu – audyt jak dotąd proponuje ją operacjom w innej', () => {
    const live = categoryIndex(settings.categories)
    const ops = [tx('2026-12-01', -1250), tx('2026-12-05', -890, OLD)]
    const audit = auditRules([rule], ops, {}, [], undefined, live)
    expect((audit.differ.get(rule.id) ?? []).map((d) => [d.before.categoryId, d.after.categoryId])).toEqual([[NEW, OLD]])
  })
})
