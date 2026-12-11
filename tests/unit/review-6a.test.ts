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

// T775: a styled ::-webkit-scrollbar takes 8 px of every scrolling screen's width in WebKit (the phone), so only the
// computer styles it; the phone keeps the system's overlay indicator.
describe('scrollbar 6a (T775)', () => {
  it('every ::-webkit-scrollbar rule is scoped to the computer', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const css = readFileSync(join(__dirname, '../../src/renderer/styles/index.css'), 'utf8')
    const rules = [...css.matchAll(/^[^\n{}]*::-webkit-scrollbar[^\n{]*/gm)].map((m) => m[0].trim())
    expect(rules.length).toBeGreaterThan(0)
    for (const r of rules) expect(r.startsWith('html:not([data-phone]) ')).toBe(true)
  })
})
