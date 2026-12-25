// The second click of a double click on what came under the pointer (1.29.0, second review – T1090): dropped by one guard of the
// window, whichever button it would press; the same button clicked quickly, a click after a pause and a key's click go on.
import { describe, expect, it, vi } from 'vitest'
import { installClickEcho } from '../../src/renderer/lib/clickEcho'

/** A page of elements told apart by the control they are in. */
const control = (label?: object) => {
  const el: { closest: (s: string) => unknown } = { closest: (s) => (s === 'label' ? null : el) }
  return label ? { closest: (s: string) => (s === 'label' ? { control: label } : null) } : el
}
interface Press {
  at?: number
  x?: number
  y?: number
  detail?: number
  button?: number
  isTrusted?: boolean
}

function page(pointerType: 'mouse' | 'touch') {
  const listeners = new Map<string, (e: Event) => void>()
  const off = installClickEcho({ addEventListener: (t: string, fn: (e: Event) => void) => listeners.set(t, fn), removeEventListener: (t: string) => listeners.delete(t) } as unknown as EventTarget)
  /** One event; true – it reaches the page. */
  const send = (type: string, target: unknown, o: Press) => {
    const stop = vi.fn()
    const e = { type, target, pointerType, detail: 1, button: 0, isTrusted: true, timeStamp: o.at ?? 0, clientX: o.x ?? 100, clientY: o.y ?? 100, preventDefault: vi.fn(), stopImmediatePropagation: stop, ...o }
    listeners.get(type)?.(e as unknown as Event)
    return !stop.mock.calls.length
  }
  /** The hand's click: the press, then the click. */
  const click = (target: unknown, o: Press = {}) => {
    send('pointerdown', target, o)
    const pressed = send('mousedown', target, o)
    expect(send('click', target, o)).toBe(pressed)
    return pressed
  }
  return { click, send, off }
}

describe('drugi klik dwukliku w to, co weszło pod kursor', () => {
  it('mysz: inny element – pominięty, także przy trzecim kliknięciu; ten sam przycisk i nowe kliknięcie działają', () => {
    const [bin, cancel] = [control(), control()]
    const { click } = page('mouse')
    expect(click(bin)).toBe(true)
    expect(click(cancel, { detail: 2 })).toBe(false)
    expect(click(cancel, { detail: 3 })).toBe(false)
    // A click of its own, however soon: the system says it is no second one.
    expect(click(cancel, { detail: 1 })).toBe(true)
    // „+” pressed again and again.
    for (const detail of [1, 2, 3, 4]) expect(click(bin, { detail })).toBe(true)
  })

  it('palec: drugie dotknięcie w tym samym miejscu przed upływem pół sekundy; dalej, później i w ten sam przycisk – działa', () => {
    const [edit, tile, other] = [control(), control(), control()]
    const { click, send } = page('touch')
    expect(click(edit, { at: 1000 })).toBe(true)
    expect(click(tile, { at: 1300, x: 106, y: 95 })).toBe(false)
    // Tapped on without a look: only a pause ends it.
    expect(click(tile, { at: 1700 })).toBe(false)
    expect(click(tile, { at: 2300 })).toBe(true)
    expect(click(other, { at: 2400, y: 160 })).toBe(true)
    expect(click(other, { at: 2450, y: 160 })).toBe(true)
    expect(click(edit, { at: 3000, y: 160 })).toBe(true)
    // „Inna kwota…”, an amount typed at once, „Zapisz” in the same place.
    send('input', control(), { at: 3200 })
    expect(click(tile, { at: 3300, y: 160 })).toBe(true)
  })

  it('podpis pola to samo co jego pole; klawisz, prawy przycisk i kliknięcie z kodu nie są drugim kliknięciem', () => {
    const [box, next] = [control(), control()]
    const { click, send, off } = page('mouse')
    expect(click(control(box))).toBe(true)
    expect(click(box, { detail: 2 })).toBe(true)
    expect(click(next, { detail: 2 })).toBe(false)
    // After a dropped one: a key's click and the code's own.
    expect(send('click', next, { detail: 0 })).toBe(true)
    expect(send('click', next, { detail: 1, isTrusted: false })).toBe(true)
    expect(send('mousedown', next, { detail: 2, button: 2 })).toBe(true)
    off()
    expect(send('click', next, { detail: 2 })).toBe(true)
  })

  it('pole wyboru: jego własne „input” to nie pisanie – drugi klik w pole, które wjechało pod kursor, pominięty', () => {
    const [box, next] = [control(), control()]
    const { click, send } = page('mouse')
    for (const type of ['checkbox', 'radio']) {
      expect(click(box)).toBe(true)
      send('input', { ...box, type }, {})
      expect(click(next, { detail: 2 })).toBe(false)
    }
  })

  it('krawędź panelu (bez własnego mousedown) po pominiętym kliknięciu: jej dwuklik dalej działa', () => {
    const [bin, cancel, edge] = [control(), control(), control()]
    const { click, send } = page('mouse')
    click(bin)
    expect(click(cancel, { detail: 2 })).toBe(false)
    for (const detail of [1, 2]) {
      send('pointerdown', edge, { x: 400 })
      expect(send('click', edge, { x: 400, detail })).toBe(true)
    }
    expect(send('dblclick', edge, { x: 400, detail: 2 })).toBe(true)
  })
})
