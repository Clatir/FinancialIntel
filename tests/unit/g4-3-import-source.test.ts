import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// G4-3 (1.24.4, review I2-7, T676): the import's screen saves a keyword only with „Cofnij” – the word of the proposal
// and the bulk bar's „zapamiętaj jako słowo kluczowe” go through `addKeywordRule`, never `saveKeywordRule` itself (its
// toast had no „Cofnij”: a word clicked by mistake decided this file and the next imports until removed in the settings).
const src = (file: string) => readFileSync(new URL(`../../src/renderer/features/import/${file}`, import.meta.url), 'utf8')

describe('I2-7: słowo kluczowe z ekranu importu zawsze z „Cofnij” (T676)', () => {
  it('propozycja słowa i pasek zaznaczonych zapisują słowo tylko przez addKeywordRule', () => {
    for (const file of ['Learning.tsx', 'ImportPage.tsx']) {
      expect([file, /\bsaveKeywordRule\(/.test(src(file))]).toEqual([file, false])
      expect([file, /\baddKeywordRule\(/.test(src(file))]).toEqual([file, true])
    }
  })
})
