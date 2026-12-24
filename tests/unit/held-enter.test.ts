// An Enter held down (1.29.0, review of the group): a button that moves the focus on – the next shop of the import, „Importuj”,
// „Cofnij” – would be pressed by the keyboard's repeats. One guard of the window drops them; a text area still writes its lines.
import { describe, expect, it, vi } from 'vitest'
import { installHeldEnter } from '../../src/renderer/lib/heldEnter'

const key = (o: Record<string, unknown>, tagName = 'BUTTON') => {
  const e = new Event('keydown', { cancelable: true })
  return Object.defineProperties(e, { target: { value: { tagName } }, ...Object.fromEntries(Object.entries({ key: 'Enter', repeat: false, ...o }).map(([k, value]) => [k, { value }])) })
}

describe('przytrzymany Enter', () => {
  it('działa raz: powtórzenia nie dochodzą do przycisków ani do skrótów; inne klawisze i pole wieloliniowe bez zmian', () => {
    const page = new EventTarget()
    const heard = vi.fn()
    const off = installHeldEnter(page)
    page.addEventListener('keydown', heard)
    const press = (e: Event): [number, boolean] => {
      heard.mockClear()
      page.dispatchEvent(e)
      return [heard.mock.calls.length, e.defaultPrevented]
    }
    expect(press(key({}))).toEqual([1, false])
    expect(press(key({ repeat: true }))).toEqual([0, true])
    expect(press(key({ repeat: true, ctrlKey: true }))).toEqual([0, true])
    expect(press(key({ repeat: true }, 'INPUT'))).toEqual([0, true])
    expect(press(key({ repeat: true }, 'TEXTAREA'))).toEqual([1, false])
    expect(press(key({ key: 'ArrowDown', repeat: true }))).toEqual([1, false])
    off()
    expect(press(key({ repeat: true }))).toEqual([1, false])
  })
})
