import { describe, expect, it } from 'vitest'
import type { ConflictEntry, ConflictSide } from '@shared/api'
import { copyDiscardable, copyKeptText, keepOriginalRefusal } from '@shared/conflicts'

/**
 * „Zachowaj tę wersję” of the original sends its copy to the bin (drift report 21.12.2026, item 6 – ICTTJ
 * assertResolvable): never a copy a newer version of the app wrote, read in its newer format or not readable by this one
 * at all; a broken copy may go. The card and the main process say the same words.
 */
const REL = 'transactions/2026/2026-03-16_01M6GDM914YEJ2RP70WV1T1NF8.json'
const COPY = REL.replace('.json', '-LAPTOP.json')
const record = { id: '01M6GDM914YEJ2RP70WV1T1NF8', amount: -1111 }
const side = (over: Partial<ConflictSide> = {}): ConflictSide => ({ relPath: REL, record, error: null, updatedAt: null, mtimeMs: 1, ...over })
const entry = (copy: Partial<ConflictSide>, canonical: Partial<ConflictSide> = {}): ConflictEntry => ({
  id: COPY,
  kind: 'transactions',
  type: 'copy',
  source: 'OneDrive (konflikt)',
  canonical: side(canonical),
  copy: side({ relPath: COPY, ...copy })
})
const NEWER = 'Kopię zapisała nowsza wersja aplikacji – zaktualizuj aplikację, żeby o niej zdecydować.'

describe('poz. 6: „Zachowaj” oryginału przy kopii nowszej wersji aplikacji', () => {
  it('kopia czytelna albo uszkodzona – oryginał można zachować', () => {
    expect(keepOriginalRefusal(entry({}))).toBe('')
    expect(keepOriginalRefusal(entry({ record: null, error: 'Uszkodzony JSON' }))).toBe('')
  })

  it('kopia nowszej wersji – czytelna w nowszym formacie albo wcale – odmowa tym samym słowem co „Usuń kopię”', () => {
    expect(keepOriginalRefusal(entry({ readOnly: true }))).toBe(NEWER)
    expect(keepOriginalRefusal(entry({ record: null, readOnly: true, error: 'nowszy format' }))).toBe(NEWER)
  })

  it('oryginał nowszej wersji nie wstrzymuje zachowania go (kopia czytelna idzie do historii)', () => {
    expect(keepOriginalRefusal(entry({}, { readOnly: true }))).toBe('')
  })

  it('słowo „Usuń kopię”: nowsza wersja przed „nie da się odczytać” – także bez rekordu; reguła usunięcia bez zmian', () => {
    const missing = { record: null, error: 'Brak pliku oryginalnego', mtimeMs: 0, missing: true }
    expect(copyKeptText(entry({ record: null, readOnly: true }, missing))).toBe(NEWER)
    expect(copyKeptText(entry({ record: null }, missing))).toBe('Kopii nie da się odczytać – nie zostanie usunięta.')
    expect(copyDiscardable(entry({ record: null, readOnly: true }, missing))).toBe(false)
    expect(copyDiscardable(entry({}, missing))).toBe(true)
  })
})
