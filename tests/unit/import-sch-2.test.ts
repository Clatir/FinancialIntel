// SCH-2 (correctness review 22.12.2026): a rule learned for a long name from the bank (its key / name over 200 characters –
// a CSV of another bank without the counterparty's column gives the description, up to 300) stays in fi.json on save
// (`lenientList` of `importRuleSchema` would drop it without a word) – and still decides the next import of that name.
import { expect, it } from 'vitest'
import { createDefaultSettings } from '@shared/defaults'
import { parseMappedCsv } from '@shared/import/csv'
import { findRule, ruleTargetOf, upsertRule } from '@shared/import/classify'
import { csvMappingSchema, defaultCategoryId, settingsFileSchema } from '@shared/schema'

const RULE_ID = '01K6H3Z0W8Q4M2N5P7R9S1T3V5'

it('SCH-2: reguła „Zapamiętaj” dla operacji z długim opisem z CSV innego banku zostaje w fi.json po zapisie i dalej pasuje', () => {
  // CSV innego banku bez kolumny kontrahenta: kontrahentem jest opis (przycięty do 300 znaków).
  const what =
    'Oplata za usluge serwisowa urzadzenia klimatyzacyjnego w lokalu mieszkalnym wraz z dojazdem technika oraz wymiana filtrow ' +
    'i odgrzybianiem instalacji zgodnie z umowa serwisowa zawarta na okres dwunastu miesiecy z mozliwoscia przedluzenia na kolejny rok ' +
    'oraz serwisem awaryjnym dostepnym calodobowo w dni robocze i swieta panstwowe dla klientow indywidualnych i firm'
  const csv = `Data;Kwota;Opis\r\n2026-12-01;-249,99;${what}\r\n`
  const mapping = csvMappingSchema.parse({ separator: ';', header: true, columns: { date: 0, amount: 1, description: 2 } })
  const file = parseMappedCsv(csv, mapping)
  const row = file.rows[0]!
  expect(row.counterparty.length).toBeGreaterThan(200)
  expect(row.counterparty.length).toBeLessThanOrEqual(300)

  // „Zapamiętaj” kategorię (rememberCategory w Operacjach): klucz marki i nazwa z banku, jak okno je liczy.
  const { target, brand } = ruleTargetOf({ counterparty: row.counterparty, title: row.title, operation: row.operation })
  expect(brand.key.length).toBeGreaterThan(200)
  const fi = createDefaultSettings('2026-12-01T10:00:00.000Z')
  const before = fi.settings.import.rules.length
  const rules = upsertRule(
    fi.settings.import.rules,
    { match: brand.key, direction: 'out', label: brand.brand?.label ?? row.counterparty, kind: 'expense', categoryId: defaultCategoryId(1), refundable: false, memberId: null, household: false, counterAccountId: null },
    { now: '2026-12-01T10:00:00.000Z', makeId: () => RULE_ID, hits: 1 }
  )
  expect(rules).toHaveLength(before + 1)
  const edited = { ...fi, settings: { ...fi.settings, import: { ...fi.settings.import, rules } } }

  // Proces główny parsuje fi.json przed każdym zapisem (DataStore.writeSettings – SCHEMAS.fi.parse).
  const saved = settingsFileSchema.parse(edited)
  expect(saved.settings.import.rules.map((r) => r.id)).toContain(RULE_ID)
  expect(saved.settings.import.rules).toHaveLength(before + 1)
  // Kolejny import tej nazwy bierze zapamiętaną regułę (klucz nieprzycięty – dopasowanie bez zmian).
  expect(findRule(saved.settings.import.rules, target, 'out', -24999)?.id).toBe(RULE_ID)
})
