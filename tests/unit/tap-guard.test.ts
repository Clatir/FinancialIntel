// The phone's double tap (iD + iE): one module, two ways of use. `createTapGuard` – a guard per button (a money action
// once however the finger taps); `tapOnce` – keyed by control (a list of buttons sharing a hook). One time (900 ms).
import { beforeEach, describe, expect, it } from 'vitest'
import { createTapGuard, resetTapGuard, tapOnce, TAP_GUARD_MS } from '@renderer/lib/tapGuard'

beforeEach(resetTapGuard)

describe('tapGuard – a money action once whatever the taps (iD)', () => {
  it('the time is 900 ms', () => {
    expect(TAP_GUARD_MS).toBe(900)
  })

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

describe('tapOnce – keyed by control (iE)', () => {
  it('drops the second tap of the same key within the time – an account is added once', () => {
    let accounts = 0
    expect(tapOnce('account-add', () => accounts++, TAP_GUARD_MS, 1000)).toBe(true)
    expect(tapOnce('account-add', () => accounts++, TAP_GUARD_MS, 1000 + TAP_GUARD_MS - 1)).toBe(false)
    expect(accounts).toBe(1)
  })

  it('a switch tapped twice at once stays switched once; after the time it switches back', () => {
    let on = false
    const flip = () => (on = !on)
    tapOnce('account-archive:a', flip, TAP_GUARD_MS, 0)
    tapOnce('account-archive:a', flip, TAP_GUARD_MS, 120)
    expect(on).toBe(true)
    tapOnce('account-archive:a', flip, TAP_GUARD_MS, TAP_GUARD_MS + 10)
    expect(on).toBe(false)
  })

  it('another control is not held back', () => {
    const ran: string[] = []
    tapOnce('category-add', () => ran.push('a'), TAP_GUARD_MS, 0)
    tapOnce('member-add', () => ran.push('b'), TAP_GUARD_MS, 10)
    expect(ran).toEqual(['a', 'b'])
  })
})
