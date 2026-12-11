/**
 * The colours drawn by script (W1 of 6a, T744): the charts – lightweight-charts takes its colours as values, an SVG drawn by
 * React as attributes – from the tokens of the mode (`@shared/theme`), never written by hand in a screen. One object per
 * mode (the same reference every time: a dependency of an effect, a value of a selector). The PDF's paper is its own.
 */
import { THEME_TOKENS, type Theme } from '@shared/theme'

export { THEME_TOKENS, type Theme }

/** `#RRGGBB` with an alpha – lightweight-charts and SVG take it as `rgba(…)`. */
export function alpha(hex: string, a: number): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return `rgba(${r}, ${g}, ${b}, ${a})`
}

/** Two colours mixed in sRGB (`t` of the second), as `#RRGGBB`. */
export function mix(a: string, b: string, t: number): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16)
  return `#${[1, 3, 5].map((i) => Math.round(ch(a, i) * (1 - t) + ch(b, i) * t).toString(16).padStart(2, '0')).join('').toUpperCase()}`
}

export interface ChartColors {
  /** The chart's ground (the panel's). */
  background: string
  /** The axes' words. */
  text: string
  /** The grid – faint (the selected row's surface). */
  grid: string
  /** The axes' and the panes' borders. */
  border: string
  borderHover: string
  crosshair: string
  crosshairLabel: string
  /** The main line (the wealth, the base scenario). */
  line: string
  /** The second line (dashed) and a cautious scenario. */
  second: string
  /** Between the two (the optimistic scenario – dotted). */
  between: string
  bos: string
  choch: string
  /** The levels of the last breaks (dotted). */
  priceLine: string
  /** The drawdown's bars. */
  drawdown: string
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
    grid: k.selected,
    border: k.line,
    borderHover: k.lineStrong,
    crosshair: k.dim,
    crosshairLabel: k.muted,
    line: k.fg,
    second: k.muted,
    between: mix(k.fg, k.muted, 0.5),
    bos: k.muted,
    choch: k.accent,
    priceLine: k.lineStrong,
    drawdown: alpha(k.down, 0.55),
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
