import { describe, expect, it } from 'vitest'
import { AMOUNT_TONE_CLASS } from '../../src/renderer/lib/amountTone'
import { fieldLabel } from '../../src/shared/merge'

describe('przegląd po 6a', () => {
  it('korekta (ton accent) nie ma koloru wpływu – akcent to wpływ (T759)', () => {
    expect(AMOUNT_TONE_CLASS.accent).toBe('text-warn')
    expect(AMOUNT_TONE_CLASS.up).toBe('text-up')
  })

  it('pola „Plan czy impuls” i notatka do niego mają różne nazwy w zmianach i konfliktach', () => {
    expect(fieldLabel(['impulse'])).not.toBe(fieldLabel(['logNote']))
  })
})
