import { describe, expect, it } from 'vitest'
import { createTapGuard } from '@renderer/lib/tapGuard'

describe('tapGuard – a money action once whatever the taps (iD)', () => {
  it('drops the second tap within the window, lets the next one through after it', () => {
    let clock = 1000
    const once = createTapGuard(900, () => clock)
    let n = 0
    expect(once(() => n++)).toBe(true)
    clock += 20
    expect(once(() => n++)).toBe(false)
    clock += 800
    expect(once(() => n++)).toBe(false)
    expect(n).toBe(1)
    clock += 200
    expect(once(() => n++)).toBe(true)
    expect(n).toBe(2)
  })

  it('a guard of its own for each button', () => {
    const now = () => 5
    const a = createTapGuard(900, now)
    const b = createTapGuard(900, now)
    let n = 0
    a(() => n++)
    b(() => n++)
    expect(n).toBe(2)
  })
})
