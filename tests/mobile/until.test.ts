// The review R2 of G5 (1.24.5, T687): „Spróbuj ponownie” of a first copy OneDrive asked to wait is off till the wait's end and comes back
// on by itself (`useUntil` in `app/Connect.tsx` over `whenPassed`) – also when its timer fires before the page's clock reached the end.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { whenPassed } from '../../src/mobile/app/until'

afterEach(() => {
  vi.useRealTimers()
})

describe('przegląd R2 G5 pkt 5: przycisk wyłączony do czasu wraca sam', () => {
  it('zegar odpalił przed czasem (zegar strony za zegarem timerów) – uzbrojony ponownie na resztę, potem raz', () => {
    vi.useFakeTimers()
    const t0 = Date.now()
    let behind = 0
    const now = () => Date.now() - behind
    const passed = vi.fn()
    whenPassed(t0 + 5_000, passed, now)
    // The page's clock falls 2 s behind the timers' (iOS after a suspension, the clock set back).
    behind = 2_000
    vi.advanceTimersByTime(5_000)
    expect(passed).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1_999)
    expect(passed).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(passed).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(60_000)
    expect(passed).toHaveBeenCalledTimes(1)
  })

  it('zegar na czas – raz, na końcu', () => {
    vi.useFakeTimers()
    const passed = vi.fn()
    whenPassed(Date.now() + 5_000, passed)
    vi.advanceTimersByTime(4_999)
    expect(passed).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(passed).toHaveBeenCalledTimes(1)
  })

  it('czas już minął – nic nie uzbraja (ekran czyta go sam); anulowanie – nic', () => {
    vi.useFakeTimers()
    const passed = vi.fn()
    whenPassed(Date.now() - 1, passed)
    expect(vi.getTimerCount()).toBe(0)
    const cancel = whenPassed(Date.now() + 5_000, passed)
    cancel()
    vi.advanceTimersByTime(10_000)
    expect(passed).not.toHaveBeenCalled()
  })
})
