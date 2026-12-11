// W1 of the look 6a (1.25.0, D114, T742–T745): the window's mode – `data-theme` on <html> from this computer's choice and
// the system's (a change of either applied at once), the charts' colours from the tokens (D118: the SVG charts read them by
// `useChartColors()` – a change of the mode draws them again with the new values, nothing to restyle).
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_MACHINE_PREFS, patchMachinePrefs, type MachinePrefs } from '@shared/machine'
import { THEME_TOKENS } from '@shared/theme'

const api = {
  getConfig: vi.fn(async () => ({ prefs: DEFAULT_MACHINE_PREFS })),
  setMachinePrefs: vi.fn(async (patch: Partial<MachinePrefs>) => patchMachinePrefs(DEFAULT_MACHINE_PREFS, patch)),
  zoomBy: vi.fn(async () => DEFAULT_MACHINE_PREFS),
  onMachinePrefs: vi.fn(() => () => undefined)
}

/** The system's `prefers-color-scheme: dark`, switched by the test as Windows would. */
const system = {
  matches: false,
  listeners: new Set<() => void>(),
  set(dark: boolean) {
    this.matches = dark
    for (const l of this.listeners) l()
  }
}
const media = {
  media: '(prefers-color-scheme: dark)',
  get matches() {
    return system.matches
  },
  addEventListener: (_: string, l: () => void) => system.listeners.add(l),
  removeEventListener: (_: string, l: () => void) => system.listeners.delete(l)
}
const dataset: Record<string, string> = {}
const win = Object.assign(new EventTarget(), { fi: api, matchMedia: vi.fn(() => media) })
vi.stubGlobal('window', win)
vi.stubGlobal('document', { documentElement: { dataset } })
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined })

const machine = await import('../../src/renderer/store/machine')
const { useThemeStore } = await import('../../src/renderer/store/theme')
const { CHART_COLORS, chartColors } = await import('../../src/renderer/lib/theme')

const theme = () => useThemeStore.getState().theme
const flush = () => new Promise((r) => setTimeout(r, 0))

machine.installLook()

beforeEach(async () => {
  machine.useMachine.setState({ prefs: DEFAULT_MACHINE_PREFS })
  system.set(false)
  await flush()
})

describe('tryb okna (D114): data-theme z wyboru komputera i systemu', () => {
  it('przed pierwszym rysowaniem: „Systemowy” według systemu – atrybut ustawiony od razu', () => {
    expect(dataset.theme).toBe('light')
    expect(theme()).toBe('light')
  })

  it('„Systemowy”: zmiana trybu w Windows zmienia okno od razu', () => {
    system.set(true)
    expect(dataset.theme).toBe('dark')
    expect(theme()).toBe('dark')
    system.set(false)
    expect(dataset.theme).toBe('light')
  })

  it('„Jasny” / „Ciemny”: wybór z Ustawień od razu na ekranie i do config.json; system wtedy nic nie zmienia', async () => {
    system.set(true)
    void machine.setMachinePrefs({ theme: 'light' })
    expect(dataset.theme).toBe('light')
    expect(api.setMachinePrefs).toHaveBeenLastCalledWith({ theme: 'light' })
    await flush()
    system.set(false)
    system.set(true)
    expect(dataset.theme).toBe('light')
    void machine.setMachinePrefs({ theme: 'dark' })
    expect(dataset.theme).toBe('dark')
    system.set(false)
    expect(dataset.theme).toBe('dark')
    await flush()
    // Back to the system's.
    void machine.setMachinePrefs({ theme: 'system' })
    expect(dataset.theme).toBe('light')
    await flush()
  })

  it('ustawienia z innego okna albo z config.json (echo procesu głównego) – też tryb', () => {
    machine.useMachine.setState({ prefs: patchMachinePrefs(DEFAULT_MACHINE_PREFS, { theme: 'dark' }) })
    expect(dataset.theme).toBe('dark')
  })
})

describe('kolory wykresów z tokenów (T744, D118)', () => {
  it('każdy tryb ma swój zestaw: seria = akcent, wypełnienie α 0,08, tło porównawcze = tekst przygaszony, pole spadku = minus α 0,13, linia szczytu α 0,45', () => {
    for (const t of ['light', 'dark'] as const) {
      const c = chartColors(t)
      const k = THEME_TOKENS[t]
      expect(c).toBe(CHART_COLORS[t])
      const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')
      expect(c).toMatchObject({ background: k.panel, text: k.muted, grid: k.line, series: k.accent, context: k.muted, crosshair: k.dim })
      expect(c.fill).toBe(`rgba(${rgb(k.accent)}, 0.08)`)
      expect(c.drawdownField).toBe(`rgba(${rgb(k.down)}, 0.13)`)
      expect(c.peakLine).toBe(`rgba(${rgb(k.down)}, 0.45)`)
    }
    expect(chartColors('light').background).not.toBe(chartColors('dark').background)
  })

  it('W2: pasmo scenariuszy = akcent α 0,10, kreski lat = linia mocna, pusta komórka mapy = wiersz wybrany, osłona napisów = panel', () => {
    for (const t of ['light', 'dark'] as const) {
      const c = chartColors(t)
      const k = THEME_TOKENS[t]
      const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')
      expect(c.wash).toBe(`rgba(${rgb(k.accent)}, 0.1)`)
      expect(c).toMatchObject({ tick: k.lineStrong, empty: k.selected, halo: k.panel })
    }
  })

  it('rampa 5 kroków: jasny od #EEF4EF do akcentu #1F6B4A, ciemny od #1F2622 do akcentu #6CC497', () => {
    expect(chartColors('light').ramp).toEqual(['#EEF4EF', '#CFE3D6', '#9DC7AE', '#5E9E7D', '#1F6B4A'])
    expect(chartColors('dark').ramp).toEqual(['#1F2622', '#244231', '#2F6346', '#46905F', '#6CC497'])
    for (const t of ['light', 'dark'] as const) expect(chartColors(t).ramp.at(-1)).toBe(THEME_TOKENS[t].accent)
  })
})
