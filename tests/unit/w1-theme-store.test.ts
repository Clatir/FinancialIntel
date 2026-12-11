// W1 of the look 6a (1.25.0, D114, T742–T745): the window's mode – `data-theme` on <html> from this computer's choice and
// the system's (a change of either applied at once), the charts' colours from the tokens and the wealth chart restyled by
// `applyOptions` (never drawn anew) when the mode changes.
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
const { restyleWealthChart, wealthChartOptions } = await import('../../src/renderer/features/intel/charts')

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

describe('kolory wykresów z tokenów (T744)', () => {
  it('każdy tryb ma swój zestaw – tło panelu, napisy przygaszone, linia główna w kolorze tekstu, CHoCH w akcencie, drawdown z koloru minusa', () => {
    for (const t of ['light', 'dark'] as const) {
      const c = chartColors(t)
      const k = THEME_TOKENS[t]
      expect(c).toBe(CHART_COLORS[t])
      expect(c).toMatchObject({ background: k.panel, text: k.muted, line: k.fg, second: k.muted, choch: k.accent, bos: k.muted, border: k.line })
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(k.down.slice(i, i + 2), 16))
      expect(c.drawdown).toBe(`rgba(${r}, ${g}, ${b}, 0.55)`)
    }
    expect(chartColors('light').background).not.toBe(chartColors('dark').background)
  })

  it('zmiana trybu przemalowuje krzywą majątku przez applyOptions – wykres, serie, linie cen i znaczniki – bez rysowania od nowa', () => {
    const calls: Array<[string, unknown]> = []
    const part = (name: string) => ({ applyOptions: (o: unknown) => calls.push([name, o]) })
    const marks = [
      { date: '2026-10-04', direction: 'up' as const, kind: 'choch' as const, level: 100_00 },
      { date: '2026-10-11', direction: 'down' as const, kind: 'bos' as const, level: 90_00 }
    ]
    const handles = {
      chart: part('chart'),
      line: part('line'),
      second: part('second'),
      drawdown: part('drawdown'),
      priceLines: [part('price')],
      markers: { setMarkers: (m: unknown) => calls.push(['markers', m]) },
      marks
    }
    const dark = chartColors('dark')
    restyleWealthChart(handles, dark)
    const of = (name: string) => calls.filter(([n]) => n === name).map(([, o]) => o)
    expect(of('chart')).toEqual([wealthChartOptions(dark)])
    expect(wealthChartOptions(dark)).toMatchObject({ layout: { background: { color: THEME_TOKENS.dark.panel }, textColor: THEME_TOKENS.dark.muted }, grid: { vertLines: { color: dark.grid } } })
    expect(of('line')).toEqual([{ color: dark.line }])
    expect(of('second')).toEqual([{ color: dark.second }])
    expect(of('drawdown')).toEqual([{ color: dark.drawdown }])
    expect(of('price')).toEqual([{ color: dark.priceLine }])
    expect((of('markers')[0] as Array<{ color: string }>).map((m) => m.color)).toEqual([dark.choch, dark.bos])
    // Without the second line (no net worth) – the rest all the same.
    calls.length = 0
    restyleWealthChart({ ...handles, second: null }, chartColors('light'))
    expect(of('second')).toEqual([])
    expect(of('line')).toEqual([{ color: THEME_TOKENS.light.fg }])
  })
})
