// POW-2: „raz dziennie” of the failing-backups warning is the Warsaw day, not the UTC one.
import { expect, it } from 'vitest'
import { staleNoticeDay } from '../../src/main/datastore/backup'

it('POW-2: ostrzeżenie o kopiach – raz na dzień warszawski, także między północą a 01:00 (UTC to jeszcze dzień poprzedni)', () => {
  // 22.12, 23:30 UTC = 23.12, 00:30 in Warsaw: said on the 22nd – the 23rd is a new day.
  const night = new Date('2026-12-22T23:30:00Z')
  expect(staleNoticeDay('2026-12-22', night)).toBe('2026-12-23')
  // An hour later (UTC now the 23rd) it is still the same Warsaw day: not said again.
  expect(staleNoticeDay('2026-12-23', new Date('2026-12-23T00:30:00Z'))).toBeNull()
  expect(staleNoticeDay(null, night)).toBe('2026-12-23')
})
