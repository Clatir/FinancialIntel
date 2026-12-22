// bug EKR-1: tytuł rekordu importu (historia, Kosz, zmiany z drugiego komputera) bierze dzień z UTC – import tuż po północy ma dzień poprzedni
import { expect, it, vi } from 'vitest'

// The app runs on a computer in Poland: `plDateTime` / `localDay` write the computer's time (AP-23).
process.env.TZ = 'Europe/Warsaw'
// The renderer's helpers import the stores, which talk to the main process through window.fi.
vi.stubGlobal('window', { fi: {} })
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })
const { recordTitle, deletedSearchText } = await import('../../../src/renderer/lib/recordTitle')
const { plDateTime, localDay } = await import('../../../src/shared/format')

// An import on 1.01.2027 at 00:30 in Warsaw: the batch's `at` is `new Date().toISOString()` (import/state.ts).
const AT = '2026-12-31T23:30:00.000Z'
const batch = { at: AT, fileName: 'mbank.csv' }

it('EKR-1 (warunek): zegar testu to czas warszawski – ekran Importu pisze 01.01.2027', () => {
  expect(plDateTime(AT)).toBe('01.01.2027, 00:30')
  expect(localDay(AT)).toBe('2027-01-01')
})

it.fails('EKR-1: tytuł importu i szukanie usuniętych podają dzień importu w czasie komputera, jak ekran Importu', () => {
  expect(recordTitle('imports', batch)).toBe('Import z banku 01.01.2027: mbank.csv')
  expect(deletedSearchText('imports', batch, '2027-01-05T10:00:00.000Z', 'PC')).toContain('2027-01-01')
})
