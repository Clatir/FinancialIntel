// W1 of the look 6a (1.25.0, D114–D116, T740–T747): the tokens of the light and the dark mode in one table
// (`@shared/theme`) mirrored by `styles/index.css`, the mode chosen on this computer („Systemowy / Jasny / Ciemny”),
// Inter 400 / 600 only (no JetBrains Mono), no colour written by hand outside the theme's modules, short animations.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEFAULT_MACHINE_PREFS, machinePrefsFrom, patchMachinePrefs } from '@shared/machine'
import { HIGH_CONTRAST_TOKENS, THEME_PREFS, THEME_TOKENS, cssVarOf, isThemePref, resolveTheme, type Theme, type ThemeTokens } from '@shared/theme'

const root = join(__dirname, '../..')
const read = (rel: string) => readFileSync(join(root, rel), 'utf8')
const css = read('src/renderer/styles/index.css')

/** The custom properties `--color-*` of the block opened by `selector` (its first `{` to its first `}`). */
function block(source: string, selector: string): Record<string, string> {
  const at = source.indexOf(`${selector} {`)
  if (at < 0) return {}
  const body = source.slice(at, source.indexOf('}', at))
  return Object.fromEntries([...body.matchAll(/(--color-[a-z-]+):\s*([^;]+);/gi)].map((m) => [m[1]!, m[2]!.trim().toLowerCase()]))
}

/** The table as CSS: `--color-line-strong: #…` for each token. */
const asCss = (t: Partial<ThemeTokens>) => Object.fromEntries(Object.entries(t).map(([k, v]) => [cssVarOf(k as keyof ThemeTokens), v.toLowerCase()]))

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

const THEMES: readonly Theme[] = ['light', 'dark']
/** Every surface a text sits on: the window, the panels, the raised and the hovered (= the selected row), the tint. */
const SURFACES = ['bg', 'panel', 'raised', 'hover', 'selected', 'side', 'tint'] as const
/** Every colour a text is written in. */
const TEXTS = ['fg', 'fgStrong', 'muted', 'dim', 'accent', 'up', 'down', 'warn'] as const

describe('tryb: systemowy, jasny, ciemny (D114)', () => {
  it('„Systemowy” idzie za systemem; „Jasny” i „Ciemny” – zawsze ten sam', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
    expect(THEME_PREFS).toEqual(['system', 'light', 'dark'])
    expect(['system', 'light', 'dark'].every(isThemePref)).toBe(true)
    expect([null, '', 'sepia', 1, {}].some(isThemePref)).toBe(false)
  })

  it('wybór pamiętany w config.json tego komputera – domyślnie „Systemowy”; nieznana wartość z pliku – domyślna', () => {
    expect(DEFAULT_MACHINE_PREFS.theme).toBe('system')
    expect(machinePrefsFrom({}).theme).toBe('system')
    expect(machinePrefsFrom({ theme: 'dark' }).theme).toBe('dark')
    expect(machinePrefsFrom({ theme: 'sepia' }).theme).toBe('system')
    // One field changed – the others kept, the mode too.
    const p = patchMachinePrefs(machinePrefsFrom({ theme: 'light', zoom: 1.2 }), { hideAmounts: true })
    expect(p).toMatchObject({ theme: 'light', zoom: 1.2, hideAmounts: true })
    expect(patchMachinePrefs(p, { theme: 'dark' }).theme).toBe('dark')
  })
})

describe('tokeny 6a (D116): jedna tabela, ten sam zestaw w CSS', () => {
  it('jasny – w @theme, ciemny – pod :root[data-theme=dark]; wartości z instrukcji 6a', () => {
    expect(block(css, '@theme static')).toEqual(asCss(THEME_TOKENS.light))
    expect(block(css, ":root[data-theme='dark']")).toEqual(asCss(THEME_TOKENS.dark))
    // The table of the instructions (tokens of 6a).
    expect(THEME_TOKENS.light).toMatchObject({ bg: '#F7F5EF', panel: '#FFFFFF', side: '#F1EEE6', selected: '#F1EEE6', line: '#E4DFD3', fg: '#1E2A22', muted: '#5C655E', accent: '#1F6B4A', tint: '#E3EFE7', down: '#B4441E', onAccent: '#FFFFFF' })
    expect(THEME_TOKENS.dark).toMatchObject({ bg: '#121614', panel: '#1A1F1C', side: '#161B18', selected: '#232A25', line: '#2B322D', fg: '#E4E8E3', muted: '#9DA79F', accent: '#6CC497', tint: '#1E3428', down: '#F08A6C', onAccent: '#121614' })
    // The classes stay (T741): the surfaces of 6a under the old names, the inflows in the accent.
    for (const t of THEMES) {
      const k = THEME_TOKENS[t]
      expect([k.raised, k.hover, k.fgStrong, k.up, k.accentSoft]).toEqual([k.panel, k.selected, k.fg, k.accent, k.tint])
    }
  })

  it('wyższy kontrast według trybu – w obu jaśniejsze (ciemniejsze) przygaszone napisy', () => {
    expect(block(css, ":root[data-contrast='high']")).toEqual(asCss(HIGH_CONTRAST_TOKENS.light))
    expect(block(css, ":root[data-theme='dark'][data-contrast='high']")).toEqual(asCss(HIGH_CONTRAST_TOKENS.dark))
  })

  it('kontrast tekstu co najmniej 4,5 : 1 na każdej powierzchni, w obu trybach; tekst na akcencie też', () => {
    for (const t of THEMES) {
      const k = THEME_TOKENS[t]
      for (const text of TEXTS) for (const s of SURFACES) expect(contrast(k[text], k[s]), `${t}: ${text} na ${s}`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(k.onAccent, k.accent), `${t}: on-accent na accent`).toBeGreaterThanOrEqual(4.5)
      // The order stays: the dimmed under the muted under the plain.
      expect(contrast(k.dim, k.bg)).toBeLessThan(contrast(k.muted, k.bg))
      expect(contrast(k.muted, k.bg)).toBeLessThan(contrast(k.fg, k.bg))
      // The higher contrast never dims them back, and keeps the order.
      const h = { ...k, ...HIGH_CONTRAST_TOKENS[t] }
      for (const text of ['muted', 'dim'] as const) {
        expect(contrast(h[text], k.bg), `${t}: ${text} wyższy kontrast`).toBeGreaterThan(contrast(k[text], k.bg))
        for (const s of SURFACES) expect(contrast(h[text], k[s])).toBeGreaterThanOrEqual(4.5)
      }
      expect(contrast(h.dim, k.bg)).toBeLessThan(contrast(h.muted, k.bg))
    }
  })

  it('telefon bez własnych kolorów przygaszonego tekstu – tokeny są już czytelne (X-6); strzałka listy w kolorze opisu trybu', () => {
    const phone = read('src/mobile/phone.css')
    expect(phone).not.toMatch(/--color-[a-z-]+\s*:/)
    const arrows = [...phone.matchAll(/stroke='%23([0-9A-F]{6})'/gi)].map((m) => `#${m[1]!.toUpperCase()}`)
    expect(arrows).toEqual([THEME_TOKENS.light.muted, THEME_TOKENS.dark.muted])
  })

  it('bez cieni i gradientów; fokus 2 px akcentem z odstępem 2 px; promienie 8 px (przyciski, pola)', () => {
    // No shadow at all: the panels are cards with a line (W2) – the columns' separator lines are gone.
    expect(css).not.toMatch(/box-shadow/)
    expect(css).not.toMatch(/gradient/)
    expect(css).toMatch(/:focus-visible \{\s*outline: 2px solid var\(--color-accent\);\s*outline-offset: 2px;/)
    for (const cls of ['.input', '.btn']) expect(css.slice(css.indexOf(`${cls} {`), css.indexOf('}', css.indexOf(`${cls} {`)))).toMatch(/border-radius: 8px/)
    expect(css.slice(css.indexOf('.btn-accent {'))).toMatch(/^\.btn-accent \{[^}]*color: var\(--color-on-accent\)/)
  })

  it('stopnie pisma i wymiary 6a (W2): treść 14 px, kontrolki 32 px, etykiety bez wersalików, kbd 4 px, odstęp paneli 24 px', () => {
    expect(css).toMatch(/body \{[^}]*font-size: 14px/)
    for (const cls of ['.input', '.btn']) expect(css.slice(css.indexOf(`${cls} {`), css.indexOf('}', css.indexOf(`${cls} {`)))).toMatch(/height: 32px/)
    const label = css.slice(css.indexOf('.label {'), css.indexOf('}', css.indexOf('.label {')))
    expect(label).not.toMatch(/uppercase|letter-spacing/)
    expect(label).toMatch(/font-size: 12px/)
    expect(css.slice(css.indexOf('.kbd {'), css.indexOf('}', css.indexOf('.kbd {')))).toMatch(/border-radius: 4px/)
    expect(css).toMatch(/\[data-columns\] \{[^}]*column-gap: 24px;[^}]*padding-inline: 32px/)
    expect(css).toMatch(/\[data-panel\]:not\(\[hidden\]\) ~ \[data-panel\]:not\(\[hidden\]\) \{\s*margin-top: 24px/)
  })

  it('animacje najwyżej 160 ms; „ograniczony ruch” je wyłącza', () => {
    const durations = [...css.matchAll(/--animate-[a-z-]+:\s*[a-z-]+ (\d+)ms/g)].map((m) => Number(m[1]))
    expect(durations.length).toBeGreaterThan(0)
    for (const d of durations) expect(d).toBeLessThanOrEqual(160)
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/)
  })
})

describe('Inter 400 i 600, liczby w Interze (D115)', () => {
  const FONTS = ['@fontsource/inter/latin-400.css', '@fontsource/inter/latin-ext-400.css', '@fontsource/inter/latin-600.css', '@fontsource/inter/latin-ext-600.css']
  it('komputer i telefon ładują tylko Inter 400 i 600 (łaciński i rozszerzony), bez JetBrains Mono', () => {
    for (const file of ['src/renderer/main.tsx', 'src/mobile/app/PhoneApp.tsx']) {
      const imports = [...read(file).matchAll(/^import '(@fontsource\/[^']+)'/gm)].map((m) => m[1])
      expect(imports, file).toEqual(FONTS)
    }
    expect(JSON.parse(read('package.json')).devDependencies).not.toHaveProperty('@fontsource/jetbrains-mono')
  })

  it('liczby: Inter z cyframi tabelarycznymi; --font-mono to też Inter', () => {
    expect(css).toMatch(/--font-mono: 'Inter'/)
    expect(css.slice(css.indexOf('.num {'), css.indexOf('}', css.indexOf('.num {')))).toMatch(/font-variant-numeric: tabular-nums/)
  })

  it('w kodzie okna i telefonu ani JetBrains Mono, ani wagi 500 (font-medium)', () => {
    for (const file of sources(['src/renderer', 'src/mobile'], /\.(tsx?|css|html)$/)) {
      const text = read(file)
      expect(text, file).not.toMatch(/JetBrains/i)
      expect(text, file).not.toMatch(/\bfont-medium\b|font-weight:\s*500/)
    }
  })
})

describe('kolory tylko z tokenów (W1)', () => {
  it('okno i telefon bez kolorów wpisanych na sztywno – poza modułem kolorów motywu', () => {
    const allowed = new Set(['src/renderer/lib/theme.ts'])
    for (const file of sources(['src/renderer', 'src/mobile'], /\.tsx?$/)) {
      if (allowed.has(file)) continue
      // Comments may name a colour; the code may not.
      const code = read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
      expect(code.match(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b(?![-\w])|rgba?\(|\b(bg|text|border)-(white|black)\b(?!\/)/gi), file).toBeNull()
    }
  })

  it('telefon: kolor paska i schemat według systemu – tło z tokenów', () => {
    const html = read('src/mobile/index.html')
    expect(html).toMatch(/<meta name="color-scheme" content="light dark" \/>/)
    expect(html).toContain(`<meta name="theme-color" media="(prefers-color-scheme: light)" content="${THEME_TOKENS.light.bg}" />`)
    expect(html).toContain(`<meta name="theme-color" media="(prefers-color-scheme: dark)" content="${THEME_TOKENS.dark.bg}" />`)
    // iOS draws the app in the system's mode (no fixed „Dark”), the web view's ground – the system's (no fixed colour).
    expect(read('ios/App/App/Info.plist')).not.toMatch(/UIUserInterfaceStyle/)
    expect(JSON.parse(read('capacitor.config.json'))).not.toHaveProperty('backgroundColor')
    expect(JSON.parse(read('capacitor.config.json')).ios).not.toHaveProperty('backgroundColor')
  })
})

/** Every file under the folders whose name matches. */
function sources(dirs: readonly string[], match: RegExp): string[] {
  const out: string[] = []
  const walk = (rel: string) => {
    for (const name of readdirSync(join(root, rel))) {
      const r = `${rel}/${name}`
      if (statSync(join(root, r)).isDirectory()) walk(r)
      else if (match.test(name)) out.push(r)
    }
  }
  for (const d of dirs) walk(d)
  return out
}

describe('pola wyboru w akcencie 6a (D149)', () => {
  it('jedna reguła `accent-color` z tokenu akcentu – także telefon (ten sam arkusz)', () => {
    expect(css).toMatch(/:root \{[^}]*accent-color: var\(--color-accent\);/)
    expect(css.match(/accent-color:/g)).toHaveLength(1)
    expect(read('src/mobile/styles.css')).toContain("@import '../renderer/styles/index.css'")
    expect(read('src/mobile/phone.css')).not.toContain('accent-color:')
  })
})
