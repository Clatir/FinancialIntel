// bug SCH-2: reguła importu zapamiętana dla długiej nazwy z banku (label / match > 200 znaków) znika bez słowa przy zapisie fi.json (lenientList w importRuleSchema)
import { expect, it } from 'vitest'
import { createDefaultSettings } from '../../../src/shared/defaults'
import { parseMappedCsv } from '../../../src/shared/import/csv'
import { ruleTargetOf, upsertRule } from '../../../src/shared/import/classify'
import { csvMappingSchema, defaultCategoryId, settingsFileSchema } from '../../../src/shared/schema'

it.fails('SCH-2: reguła „Zapamiętaj” dla operacji z długim opisem z CSV innego banku zostaje w fi.json po zapisie', () => {
  // CSV innego banku bez kolumny kontrahenta: kontrahentem jest opis (przycięty do 300 znaków).
  const what =
    'Oplata za usluge serwisowa urzadzenia klimatyzacyjnego w lokalu mieszkalnym wraz z dojazdem technika oraz wymiana filtrow ' +
    'i odgrzybianiem instalacji zgodnie z umowa serwisowa zawarta na okres dwunastu miesiecy z mozliwoscia przedluzenia na kolejny rok'
  const csv = `Data;Kwota;Opis\r\n2026-12-01;-249,99;${what}\r\n`
  const mapping = csvMappingSchema.parse({ separator: ';', header: true, columns: { date: 0, amount: 1, description: 2 } })
  const file = parseMappedCsv(csv, mapping)
  const row = file.rows[0]!
  expect(row.counterparty.length).toBeGreaterThan(200)
  expect(row.counterparty.length).toBeLessThanOrEqual(300)

  // „Zapamiętaj” kategorię (rememberCategory w Operacjach): klucz marki i nazwa z banku, jak okno je liczy.
  const { brand } = ruleTargetOf({ counterparty: row.counterparty, title: row.title, operation: row.operation })
  expect(brand.key.length).toBeGreaterThan(0)
  const fi = createDefaultSettings('2026-12-01T10:00:00.000Z')
  const before = fi.settings.import.rules.length
  const rules = upsertRule(
    fi.settings.import.rules,
    { match: brand.key, direction: 'out', label: brand.brand?.label ?? row.counterparty, kind: 'expense', categoryId: defaultCategoryId(1), refundable: false, memberId: null, household: false, counterAccountId: null },
    { now: '2026-12-01T10:00:00.000Z', makeId: () => '01K6H3Z0W8Q4M2N5P7R9S1T3V5', hits: 1 }
  )
  expect(rules).toHaveLength(before + 1)
  const edited = { ...fi, settings: { ...fi.settings, import: { ...fi.settings.import, rules } } }

  // Proces główny parsuje fi.json przed każdym zapisem (DataStore.writeSettings – SCHEMAS.fi.parse).
  const saved = settingsFileSchema.parse(edited)
  expect(saved.settings.import.rules.map((r) => r.id)).toContain('01K6H3Z0W8Q4M2N5P7R9S1T3V5')
  expect(saved.settings.import.rules).toHaveLength(before + 1)
})
