// The phone's double tap (iE): the second tap on the same control within the guard's time is dropped; another control, or
// the same one after the time, runs.
import { beforeEach, describe, expect, it } from 'vitest'
import { resetTapGuard, tapOnce, TAP_GUARD_MS } from '../../src/renderer/lib/tapGuard'

beforeEach(resetTapGuard)

describe('tapOnce', () => {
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
