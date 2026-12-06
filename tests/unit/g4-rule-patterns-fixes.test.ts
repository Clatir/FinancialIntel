import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { findRule, ruleTargetOf } from '@shared/import/classify'
import { conditionsFromRow, patternWarning, regexFromRow } from '@shared/import/conditions'
import { completeMapping, decodeAs, guessCsv, parseMappedCsv } from '@shared/import/csv'
import { parseMbank, type MbankRow } from '@shared/import/mbank'
import { decodeText } from '@shared/import/text'
import { importRuleSchema, type ImportRule, type RuleCondition } from '@shared/schema'

// G4-2 (1.24.4, przegląd 1.24.0 I1-1, I1-4; T670–T672): a pattern „/…/” of a rule of conditions – made of a row by
// „wzorzec /…/” (T508) it matches that row (the name's words, not the key without spaces), its flags `g`/`y` keep no
// state between rows, and a pattern that catches almost everything is said at it in the editor.

const NOW = '2026-12-06T09:00:00.000Z'
let seq = 0
const makeId = () => `01KG42${String(++seq).padStart(20, '0')}`
const when = (conditions: RuleCondition[], over: Partial<ImportRule> = {}): ImportRule =>
  importRuleSchema.parse({ id: makeId(), match: 'reguła', mode: 'conditions', direction: 'out', label: 'Reguła', kind: 'expense', categoryId: null, conditions, combine: 'all', learned: false, hits: 0, updatedAt: NOW, ...over })
const target = (counterparty: string, title = '', operation?: string) => ruleTargetOf({ counterparty, title, ...(operation ? { operation } : {}) }).target
const fixture = (...path: string[]) => new Uint8Array(readFileSync(join(__dirname, '..', 'fixtures', ...path)))

/** The rows of the three fixtures as the import reads them (lista, historia, another bank's CSV). */
function fixtureRows(): Array<{ file: string; row: MbankRow }> {
  const out: Array<{ file: string; row: MbankRow }> = []
  for (const name of ['lista_operacji.csv', 'historia_rachunku.csv']) for (const row of parseMbank(decodeText(fixture('mbank', name))).rows) out.push({ file: name, row })
  const csv = fixture('csv', 'inny_bank.csv')
  const done = completeMapping(guessCsv(csv)!.draft)
  if (!('mapping' in done)) throw new Error(done.missing)
  for (const row of parseMappedCsv(decodeAs(csv, 'auto'), done.mapping).rows) out.push({ file: 'inny_bank.csv', row })
  return out
}

describe('I1-1 – wzorzec /…/ kontrahenta pasuje do wiersza, z którego powstał (T670)', () => {
  it('przycisk „wzorzec /…/” z nazwy z dwóch i więcej słów – reguła łapie ten sam wiersz (findRule)', () => {
    for (const name of ['ORANGE POLSKA', 'PGE Dystrybucja 123', 'KAWIARNIA MOKKA', 'NETIA']) {
      const [c] = conditionsFromRow({ counterparty: name }, { regex: true })
      const rule = when([c!])
      expect(findRule([rule], target(name), 'out', -5000)?.id, `${name} → ${c!.value}`).toBe(rule.id)
    }
  })

  it('ścieżka edytora: tekst warunku z wiersza, potem „wzorzec /…/” – ta sama reguła; liczby pasują w następnym miesiącu', () => {
    const [seed] = conditionsFromRow({ counterparty: 'PGE Dystrybucja 123' })
    const rx = regexFromRow(seed!.value!)
    expect(rx).toBe('/pge\\s+dystrybucja\\s+\\d+/i')
    const rule = when([{ field: 'counterparty', value: rx }])
    expect(findRule([rule], target('PGE Dystrybucja 123'), 'out', -9000)?.id).toBe(rule.id)
    expect(findRule([rule], target('PGE DYSTRYBUCJA 456'), 'out', -9100)?.id).toBe(rule.id)
    expect(findRule([rule], target('PGE OBRÓT'), 'out', -9100)).toBeNull()
  })

  it('wzorzec wpisany ręcznie ze spacją pasuje do nazwy; wzorce dotychczasowe (po kluczu bez spacji) dalej pasują', () => {
    const spaced = when([{ field: 'counterparty', value: '/orange polska/i' }])
    expect(findRule([spaced], target('ORANGE POLSKA S.A.'), 'out', -5000)?.id).toBe(spaced.id)
    expect(findRule([spaced], target('PLAY'), 'out', -5000)).toBeNull()
    // Before: tried on the keys only – a pattern written for them keeps matching (nothing that matched stops).
    const keyed = when([{ field: 'counterparty', value: '/orangepolska/i' }])
    expect(findRule([keyed], target('ORANGE POLSKA'), 'out', -5000)?.id).toBe(keyed.id)
    const brand = when([{ field: 'counterparty', value: '/^orlen$/i' }])
    expect(findRule([brand], target('ORLEN STACJA NR 123'), 'out', -5000)?.id).toBe(brand.id)
  })

  it('każdy wiersz plików przykładowych: wzorzec z jego kontrahenta i z jego tytułu łapie ten sam wiersz', () => {
    const missed: string[] = []
    let tried = 0
    for (const { file, row } of fixtureRows()) {
      const direction = row.amount < 0 ? 'out' : 'in'
      const t = ruleTargetOf(row).target
      for (const field of ['counterparty', 'title'] as const) {
        const text = row[field]
        const value = regexFromRow(text)
        if (!value) continue
        tried++
        const rule = when([{ field, value }], { direction })
        if (findRule([rule], t, direction, row.amount)?.id !== rule.id) missed.push(`${file}:${row.line} ${field} „${text}” → ${value}`)
      }
    }
    expect(tried).toBeGreaterThan(40)
    expect(missed).toEqual([])
  })

  it('wzorzec z tytułu: liczba doklejona do słowa i znak „?” banku – ten sam wiersz', () => {
    for (const title of ['Darowizna SCHRONIS67048', 'Op?ata za pr?d 11/2026', 'Faktura FV12345/2026 Netia SA']) {
      const [c] = conditionsFromRow({ title }, { regex: true })
      const rule = when([c!])
      expect(findRule([rule], target('JAN NOWAK', title, 'PRZELEW WYCHODZĄCY'), 'out', -5000)?.id, `${title} → ${c!.value}`).toBe(rule.id)
    }
  })
})

describe('I1-4 – flagi g / y i wzorce, które łapią prawie wszystko (T671, T672)', () => {
  it('flaga g: ta sama reguła na kolejnych wierszach daje ten sam wynik (bez stanu lastIndex)', () => {
    const rule = when([{ field: 'title', value: '/czynsz/gi' }])
    const t = target('SPÓŁDZIELNIA', 'Czynsz za listopad', 'PRZELEW WYCHODZĄCY')
    expect([1, 2, 3, 4].map(() => findRule([rule], t, 'out', -65000)?.id ?? null)).toEqual([rule.id, rule.id, rule.id, rule.id])
    // Two words – only the name's words hold it (not a key tried after it from the start).
    const name = when([{ field: 'counterparty', value: '/orange\\s+polska/g' }])
    expect([1, 2, 3].map(() => findRule([name], target('ORANGE POLSKA'), 'out', -5000)?.id ?? null)).toEqual([name.id, name.id, name.id])
  })

  it('flaga y: wzorzec szuka w całej nazwie, nie tylko od miejsca poprzedniego trafienia', () => {
    const rule = when([{ field: 'counterparty', value: '/mokka/y' }])
    expect(findRule([rule], target('KAWIARNIA MOKKA'), 'out', -1250)?.id).toBe(rule.id)
    expect(findRule([rule], target('KAWIARNIA MOKKA'), 'out', -1250)?.id).toBe(rule.id)
  })

  it('ostrzeżenie: wzorzec pasujący do pustego tekstu albo do każdej litery', () => {
    const broad = 'Ten wzorzec pasuje do prawie każdej nazwy – warunek spełni prawie każda operacja.'
    for (const value of ['/.*/', '/a*/i', '/(orlen)?/', '/|orlen/', '/./', '/\\w/', '/[a-z]/i'])
      expect(patternWarning({ field: 'counterparty', value }), value).toBe(broad)
    expect(patternWarning({ field: 'title', value: '/.*/' })).toBe('Ten wzorzec pasuje do prawie każdego tytułu – warunek spełni prawie każda operacja.')
    for (const value of ['/orlen/i', '/orange\\s+polska/i', '/faktura\\s+\\d+/i', '/^zabka/', 'orlen', 'a', '']) expect(patternWarning({ field: 'counterparty', value }), value).toBeNull()
    expect(patternWarning({ field: 'amount', min: 0, max: null })).toBeNull()
  })

  it('przegląd R1 6: wzorzec tylko pustego tekstu (`/^$/`, `/^\\s*$/`) – bez ostrzeżenia; pusty razem ze zwykłym tekstem – z nim', () => {
    for (const value of ['/^$/', '/^\\s*$/', '/^\\s+$/i', '/^(orlen)?$/i', '/^$|orlen/']) expect(patternWarning({ field: 'counterparty', value }), value).toBeNull()
    expect(patternWarning({ field: 'title', value: '/^$/' })).toBeNull()
    // Unanchored, the empty match is everywhere; a lone space – in every name of two words.
    const broad = 'Ten wzorzec pasuje do prawie każdej nazwy – warunek spełni prawie każda operacja.'
    for (const value of ['/(orlen)?/', '/|orlen/', '/\\s/', '/\\s*/']) expect(patternWarning({ field: 'counterparty', value }), value).toBe(broad)
  })

  it('ostrzeżenie: wzorzec z błędem jest czytany jak zwykły fragment – mówi, jaki', () => {
    expect(patternWarning({ field: 'counterparty', value: '/(/i' })).toBe('Ten wzorzec ma błąd – warunek szuka w nazwie zwykłego tekstu „i”.')
    expect(patternWarning({ field: 'title', value: '/czynsz[/' })).toBe('Ten wzorzec ma błąd – warunek szuka w tytule zwykłego tekstu „czynsz”.')
    expect(patternWarning({ field: 'counterparty', value: '/orlen/x' })).toBe('Ten wzorzec ma błąd – warunek szuka w nazwie zwykłego tekstu „orlenx”.')
    // Nothing of letters or digits left: the save refuses it (`conditionRefusal`) – no warning beside the refusal.
    expect(patternWarning({ field: 'counterparty', value: '/(/' })).toBeNull()
    // As before: such a condition is a fragment („contains i”) – the warning says so, the rule stays as saved.
    const rule = when([{ field: 'counterparty', value: '/(/i' }])
    expect(findRule([rule], target('BIEDRONKA 1234'), 'out', -1000)?.id).toBe(rule.id)
  })
})
