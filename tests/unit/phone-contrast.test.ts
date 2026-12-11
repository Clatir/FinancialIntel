// The phone's dimmed texts (G5-4, X-6, D112 Q12, T695): the colours of `text-dim` and `text-muted` on the phone – since 6a
// (W1, T741) the computer's tokens of both modes, no own – and with „Wyższy kontrast” at least 4.5 : 1 on every surface.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '../..')
const read = (rel: string) => readFileSync(join(root, rel), 'utf8')

/** The custom properties `--color-*` of the first block opened by `selector`. */
function tokens(css: string, selector: string): Record<string, string> {
  const at = css.indexOf(`${selector} {`)
  if (at < 0) return {}
  const body = css.slice(at, css.indexOf('}', at))
  return Object.fromEntries([...body.matchAll(/--color-([a-z-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1]!, m[2]!.toLowerCase()]))
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

const app = read('src/renderer/styles/index.css')
const phone = read('src/mobile/phone.css')
/** The two modes of 6a (W1, T741): the light one in `@theme static`, the dark one over it; „Wyższy kontrast” in each. */
const MODES = {
  light: { look: tokens(app, '@theme static'), high: tokens(app, ":root[data-contrast='high']") },
  dark: { look: { ...tokens(app, '@theme static'), ...tokens(app, ":root[data-theme='dark']") }, high: tokens(app, ":root[data-theme='dark'][data-contrast='high']") }
}
const SURFACES = ['bg', 'panel', 'raised', 'hover'] as const

describe('X-6: kontrast przygaszonego tekstu na telefonie', () => {
  it('telefon na tokenach komputera (od 6a bez własnych kolorów) – co najmniej 4,5 : 1 na tle, panelu, podniesionym i podświetlonym, w obu trybach', () => {
    // No colour of the phone's own over the tokens (T741): the computer's are readable in daylight.
    expect(tokens(phone, 'html[data-phone]')).toEqual({})
    for (const [mode, { look }] of Object.entries(MODES)) {
      expect(look.dim, mode).toBeDefined()
      for (const text of ['dim', 'muted'] as const) for (const s of SURFACES) expect(contrast(look[text]!, look[s]!), `${mode}: ${text} na ${s}`).toBeGreaterThanOrEqual(4.5)
      // The order of the texts stays: the dimmed under the muted under the plain.
      expect(contrast(look.dim!, look.bg!)).toBeLessThan(contrast(look.muted!, look.bg!))
      expect(contrast(look.muted!, look.bg!)).toBeLessThan(contrast(look.fg!, look.bg!))
    }
  })

  it('„Wyższy kontrast” na telefonie nie przygasza ich z powrotem', () => {
    for (const [mode, { look, high }] of Object.entries(MODES)) {
      expect(high.dim, mode).toBeDefined()
      const h = { ...look, ...high }
      for (const text of ['dim', 'muted'] as const) for (const s of SURFACES) expect(contrast(h[text]!, h[s]!), `${mode}: ${text} na ${s}`).toBeGreaterThanOrEqual(contrast(look[text]!, look[s]!))
    }
  })
})
