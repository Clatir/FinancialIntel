import { describe, expect, it } from 'vitest'
import type { ConflictEntry, ConflictSide } from '@shared/api'
import { copyDiscardable, copyKeptText, copyWithoutOriginal } from '@shared/conflicts'

/**
 * Which conflict card offers „Usuń kopię (wpis zostaje usunięty)” (review R1 of G2-4, D112 Q1): a copy whose original is
 * gone (removed – not unreadable), readable, never the settings.
 */
const REL = 'transactions/2026/2026-03-16_01M6GDM914YEJ2RP70WV1T1NF8.json'
const record = { id: '01M6GDM914YEJ2RP70WV1T1NF8', amount: -1111 }
const side = (over: Partial<ConflictSide> = {}): ConflictSide => ({ relPath: REL, record, error: null, updatedAt: null, mtimeMs: 1, ...over })
const missing = side({ record: null, error: 'Brak pliku oryginalnego', mtimeMs: 0, missing: true })
const entry = (over: Partial<ConflictEntry> = {}): ConflictEntry => ({
  id: REL.replace('.json', '-telefon-20261021T101500Z.json'),
  kind: 'transactions',
  type: 'copy',
  source: 'usunięte na komputerze, zmienione na telefonie',
  canonical: missing,
  copy: side({ relPath: REL.replace('.json', '-telefon-20261021T101500Z.json') }),
  ...over
})

describe('R1 G2-4: „Usuń kopię” tylko dla kopii bez oryginału', () => {
  it('kopia bez pliku oryginalnego, czytelna – tak', () => {
    expect(copyDiscardable(entry())).toBe(true)
  })

  it('oryginał jest (czytelny albo uszkodzony – B45) – nie', () => {
    expect(copyDiscardable(entry({ canonical: side() }))).toBe(false)
    expect(copyDiscardable(entry({ canonical: side({ record: null, error: 'uszkodzony JSON' }) }))).toBe(false)
  })

  it('kopia nieczytelna, ustawienia, ten sam wpis w dwóch plikach – nie', () => {
    expect(copyDiscardable(entry({ copy: side({ record: null, error: 'uszkodzony JSON' }) }))).toBe(false)
    expect(copyDiscardable(entry({ kind: 'fi' }))).toBe(false)
    expect(copyDiscardable(entry({ type: 'duplicate' }))).toBe(false)
  })

  it('R2: kopia w nowszym formacie (czytelna, tylko do odczytu – B45) – nie', () => {
    expect(copyDiscardable(entry({ copy: side({ relPath: REL.replace('.json', '-telefon-20261021T101500Z.json'), readOnly: true }) }))).toBe(false)
  })

  it('R2: karta pokazuje przycisk przy każdej kopii bez oryginału – nieaktywny ze słowem, gdy kopii nie da się usunąć', () => {
    const newer = entry({ copy: side({ readOnly: true }) })
    const broken = entry({ copy: side({ record: null, error: 'uszkodzony JSON' }) })
    expect([newer, broken, entry()].map(copyWithoutOriginal)).toEqual([true, true, true])
    expect(copyKeptText(newer)).toBe('Kopię zapisała nowsza wersja aplikacji – zaktualizuj aplikację, żeby o niej zdecydować.')
    expect(copyKeptText(broken)).toBe('Kopii nie da się odczytać – nie zostanie usunięta.')
    expect(copyKeptText(entry())).toBe('')
    expect([entry({ canonical: side() }), entry({ kind: 'fi' }), entry({ type: 'duplicate' })].map(copyWithoutOriginal)).toEqual([false, false, false])
  })
})
