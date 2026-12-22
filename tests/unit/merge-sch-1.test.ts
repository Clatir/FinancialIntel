// SCH-1 (correctness review 22.12.2026): zapas kopert planu miesiąca (loot.envelopes), pominięta nowa cena kontenera (priceIgnored) i dawny zwrot należności (repaid) w Historii, zmianach z drugiego komputera i konfliktach jako surowe grosze bez „zł” i bez ukrycia kwot
import { expect, it } from 'vitest'
import { diffRecords, formatValue, isAmountPath, readableChanges } from '@shared/merge'

const FOOD = '01K6H3Z0W8Q4M2N5P7R9S1T3V5'
const PLAN = '01K6H3Z0W8Q4M2N5P7R9S1T3V7'
const BOX = '01K6H3Z0W8Q4M2N5P7R9S1T3V8'
const TX = '01K6H3Z0W8Q4M2N5P7R9S1T3V9'

const masked = (g: number) => (g < 0 ? '−••• zł' : '••• zł')

/** How the window of changes writes each changed field (the path, the value „after”, amounts masked – Ctrl+Shift+4). */
function shown(before: unknown, after: unknown): Array<{ path: string; text: string }> {
  return readableChanges(diffRecords(before, after)).map((c) => ({ path: c.path.join('.'), text: formatValue(c.after, 80, { path: c.path, amount: masked }) }))
}

it('SCH-1: kwoty w groszach loot.envelopes.*, priceIgnored i repaid są kwotami – pokazane jako złote i ukrywane z kwotami', () => {
  // Plan miesiąca: zapas koperty „Jedzenie” na następny miesiąc 50,00 zł → 70,00 zł na drugim komputerze.
  const loot = { decidedAt: '2026-12-02T08:00:00.000Z', shields: 10000, nextMonth: 0, goals: {}, envelopes: { [FOOD]: 5000 } }
  const planA = { id: PLAN, month: '2026-11', salary: 500000, envelopes: { [FOOD]: 80000 }, loot }
  const planB = { ...planA, loot: { ...loot, envelopes: { [FOOD]: 7000 } } }
  // Kontener: „nie” dla nowej ceny 49,99 zł.
  const boxA = { id: BOX, name: 'Internet', amount: 4500, priceIgnored: null }
  const boxB = { ...boxA, priceIgnored: 4999 }
  // Dawna operacja (przed 1.3.0): przychód spłacający należność domową 120,00 zł.
  const txA = { id: TX, kind: 'income', amount: 300000, repaid: 0 }
  const txB = { ...txA, repaid: 12000 }

  // Ukryte kwoty: żadna z tych liczb nie może być widoczna.
  expect(shown(planA, planB)).toEqual([{ path: `loot.envelopes.${FOOD}`, text: '••• zł' }])
  expect(shown(boxA, boxB)).toEqual([{ path: 'priceIgnored', text: '••• zł' }])
  expect(shown(txA, txB)).toEqual([{ path: 'repaid', text: '••• zł' }])
  // Bez ukrycia – w złotych, jak „bufor płynności” obok w tej samej karcie.
  expect(formatValue(7000, 80, { path: ['loot', 'envelopes', FOOD] })).toBe(formatValue(7000, 80, { path: ['loot', 'shields'] }))
  expect(isAmountPath(['loot', 'envelopes', FOOD])).toBe(true)
  expect(isAmountPath(['priceIgnored'])).toBe(true)
  expect(isAmountPath(['repaid'])).toBe(true)
})
