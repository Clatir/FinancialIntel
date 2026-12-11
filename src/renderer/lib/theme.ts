/**
 * The colours drawn by script (W1 of 6a, T744; chart variant A, D118): the charts' SVG attributes from the tokens of the
 * mode (`@shared/theme`), never written by hand in a screen. One object per mode (the same reference every time: a
 * dependency of an effect, a value of a selector). The PDF's paper is its own.
 */
import { THEME_TOKENS, type Theme } from '@shared/theme'

export { THEME_TOKENS, type Theme }

/** `#RRGGBB` with an alpha – an SVG attribute `rgba(…)`. */
export function alpha(hex: string, a: number): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return `rgba(${r}, ${g}, ${b}, ${a})`
}

/** Two colours mixed in sRGB (`t` of the second), as `#RRGGBB`. */
export function mix(a: string, b: string, t: number): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16)
  return `#${[1, 3, 5].map((i) => Math.round(ch(a, i) * (1 - t) + ch(b, i) * t).toString(16).padStart(2, '0')).join('').toUpperCase()}`
}

/** The 5 steps of the intensity ramp (the cells of „Kiedy wydajesz”), from the selected row's surface to the accent (D118). */
export const RAMP: Readonly<Record<Theme, readonly string[]>> = {
  light: ['#EEF4EF', '#CFE3D6', '#9DC7AE', '#5E9E7D', '#1F6B4A'],
  dark: ['#1F2622', '#244231', '#2F6346', '#46905F', '#6CC497']
}

export interface ChartColors {
  /** The chart's ground (the panel's): the ring round a point. */
  background: string
  /** The axes' words. */
  text: string
  /** The grid – 1 px, solid (the line's colour). */
  grid: string
  /** The line under the pointer. */
  crosshair: string
  /** The main series: the accent; its wash under the line (α 0,08). */
  series: string
  fill: string
  /** The background series (the other line, the other scenarios): the muted text's colour. */
  context: string
  /** The drop from the peak: the field between the line and the running peak (down α 0,13) and the peak's line (α 0,45). */
  drawdownField: string
  peakLine: string
  /** The 5 steps of the ramp, the faintest first. */
  ramp: readonly string[]
  /** The main line of the forecast (until W2: the text's colour). */
  line: string
  /** The second line (dashed) and a cautious scenario. */
  second: string
  /** Between the two (the optimistic scenario – dotted). */
  between: string
  /** The zero line of an axis with minus values. */
  zero: string
  /** The killzones: the cells' colour at the cost's intensity, an empty cell and its edge, the dearest's outline. */
  heat: string
  empty: string
  emptyEdge: string
  top: string
  /** The Sankey: the bands and the bars (neutral), the labels' halo. */
  band: string
  halo: string
  up: string
  down: string
  accent: string
  fg: string
  muted: string
}

function chartColorsOf(theme: Theme): ChartColors {
  const k = THEME_TOKENS[theme]
  return {
    background: k.panel,
    text: k.muted,
    grid: k.line,
    crosshair: k.dim,
    series: k.accent,
    fill: alpha(k.accent, 0.08),
    context: k.muted,
    drawdownField: alpha(k.down, 0.13),
    peakLine: alpha(k.down, 0.45),
    ramp: RAMP[theme],
    line: k.fg,
    second: k.muted,
    between: mix(k.fg, k.muted, 0.5),
    zero: k.dim,
    heat: k.accent,
    empty: k.bg,
    emptyEdge: k.line,
    top: k.fg,
    band: k.muted,
    halo: k.panel,
    up: k.up,
    down: k.down,
    accent: k.accent,
    fg: k.fg,
    muted: k.muted
  }
}

export const CHART_COLORS: Readonly<Record<Theme, Readonly<ChartColors>>> = { light: chartColorsOf('light'), dark: chartColorsOf('dark') }

export const chartColors = (theme: Theme): Readonly<ChartColors> => CHART_COLORS[theme]

/** The debriefing's PDF (light paper, D73) – the same in both modes. */
export const PAPER_SANKEY = { band: '#9aa3ad', bandOpacity: 0.35, bar: '#5f6873', text: '#1d232a', muted: '#5f6873', up: '#1f9e6c', down: '#d63c50', halo: '#ffffff' }

/** The system's dark mode now (`prefers-color-scheme`); no media queries (a test) – light. */
export function systemDark(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches
}
