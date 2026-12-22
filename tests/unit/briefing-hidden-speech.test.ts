/**
 * T907, T908: a hidden amount read aloud takes the case of the word before it („ponad limit o kwota ukryta” was read),
 * and the glossary says in plain words what „spadek od szczytu” is.
 */
import { describe, expect, it } from 'vitest'
import { spokenText } from '@shared/calc/briefing'
import { glossaryOf } from '@shared/glossary'

const MASK = '•••'

describe('głos przy ukrytych kwotach', () => {
  it.each([
    ['Koperta Jedzenie ponad limit o ••• zł.', 'Koperta Jedzenie ponad limit o ukrytą kwotę.'],
    ['Stałe koszty potem niższe o ••• zł/mies.', 'Stałe koszty potem niższe o ukrytą kwotę/mies.'],
    ['Pensja częściowa: brakuje ••• zł – bufor płynności pusty.', 'Pensja częściowa: brakuje ukrytej kwoty – bufor płynności pusty.'],
    ['Na koncie mBank zabraknie ••• zł na płatność.', 'Na koncie mBank zabraknie ukrytej kwoty na płatność.'],
    ['Rachunek: od ••• zł do ••• zł.', 'Rachunek: od ukrytej kwoty do ukrytej kwoty.'],
    ['Prąd: ••• zł → ••• zł', 'Prąd: kwota ukryta na ukrytą kwotę'],
    ['Deficyt o ••• zł, razem ••• zł.', 'Deficyt o ukrytą kwotę, razem kwota ukryta.'],
    // A word that only ends like a preposition changes nothing.
    ['Konto ••• zł', 'Konto kwota ukryta']
  ])('%s', (text, said) => expect(spokenText(text, MASK)).toBe(said))
})

describe('słowniczek F1', () => {
  it('„Spadek od szczytu” zwykłymi słowami', () => expect(glossaryOf('Spadek od szczytu')).toContain('najwyższego'))
})
