/**
 * The look 6a (D116) in one table: the light and the dark mode (D114) under the names the classes of the window have had
 * since 0.1.0 (`bg-panel`, `text-muted`…; T741) plus 6a's own (`tint`, `side`, `selected`, `on-accent`). The window's
 * styles (`renderer/styles/index.css`) carry the same values – a test compares them; the main process takes the windows'
 * ground from here, the charts their colours (`renderer/lib/theme.ts`).
 */

/** This computer's choice (Ustawienia → Wygląd i prywatność); the phone always follows the system. */
export const THEME_PREFS = ['system', 'light', 'dark'] as const
export type ThemePref = (typeof THEME_PREFS)[number]
export type Theme = 'light' | 'dark'

export const THEME_PREF_LABEL: Record<ThemePref, string> = { system: 'Systemowy', light: 'Jasny', dark: 'Ciemny' }

export const isThemePref = (v: unknown): v is ThemePref => typeof v === 'string' && (THEME_PREFS as readonly string[]).includes(v)

/** The mode drawn: „Systemowy” – the system's, the other two – themselves. */
export const resolveTheme = (pref: ThemePref, systemDark: boolean): Theme => (pref === 'system' ? (systemDark ? 'dark' : 'light') : pref)

export interface ThemeTokens {
  /** The window's ground. */
  bg: string
  /** The panels, tables and fields (6a „surface”). */
  panel: string
  /** A raised surface – a button, a toast (= the surface). */
  raised: string
  /** The row under the pointer (= the selected row). */
  hover: string
  /** The lines of 1 px, the tracks of the bars. */
  line: string
  /** A field's and a button's edge – a step stronger than the line. */
  lineStrong: string
  fg: string
  /** The strong text (= the text: 6a has one). */
  fgStrong: string
  /** The descriptions and labels (6a „text-2”). */
  muted: string
  /** The dimmed text – still at least 4.5 : 1 on every surface (it is read). */
  dim: string
  accent: string
  /** The accent's soft ground (= the tint). */
  accentSoft: string
  /** The inflows – in the accent (6a). */
  up: string
  /** Over the plan, under zero (6a „negative”). */
  down: string
  /** A warning – an ochre of its own (6a has none), at least 4.5 : 1. */
  warn: string
  /** The marked band („Na dziś zostało”), the banner „do uzupełnienia”. */
  tint: string
  /** The side menu. */
  side: string
  /** The selected row. */
  selected: string
  /** A text on the accent (the main button, a badge). */
  onAccent: string
}

export const THEME_TOKENS: Readonly<Record<Theme, Readonly<ThemeTokens>>> = {
  light: {
    bg: '#F7F5EF',
    panel: '#FFFFFF',
    raised: '#FFFFFF',
    hover: '#F1EEE6',
    line: '#E4DFD3',
    lineStrong: '#D3CCBD',
    fg: '#1E2A22',
    fgStrong: '#1E2A22',
    muted: '#5C655E',
    dim: '#646B65',
    accent: '#1F6B4A',
    accentSoft: '#E3EFE7',
    up: '#1F6B4A',
    down: '#B4441E',
    warn: '#8A6100',
    tint: '#E3EFE7',
    side: '#F1EEE6',
    selected: '#F1EEE6',
    onAccent: '#FFFFFF'
  },
  dark: {
    bg: '#121614',
    panel: '#1A1F1C',
    raised: '#1A1F1C',
    hover: '#232A25',
    line: '#2B322D',
    lineStrong: '#3A433C',
    fg: '#E4E8E3',
    fgStrong: '#E4E8E3',
    muted: '#9DA79F',
    dim: '#8F9991',
    accent: '#6CC497',
    accentSoft: '#1E3428',
    up: '#6CC497',
    down: '#F08A6C',
    warn: '#D6A85C',
    tint: '#1E3428',
    side: '#161B18',
    selected: '#232A25',
    onAccent: '#121614'
  }
}

/** „Wyższy kontrast” (F30) in each mode: the muted and the dimmed texts nearer the plain one. */
export const HIGH_CONTRAST_TOKENS: Readonly<Record<Theme, Readonly<Pick<ThemeTokens, 'muted' | 'dim'>>>> = {
  light: { muted: '#404942', dim: '#4A524C' },
  dark: { muted: '#BDC6BF', dim: '#ADB7AF' }
}

/** The CSS custom property of a token: `lineStrong` → `--color-line-strong`. */
export const cssVarOf = (key: keyof ThemeTokens): string => `--color-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`
