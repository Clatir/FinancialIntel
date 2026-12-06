// The phone's dimmed texts (G5-4, X-6, D112 Q12, T695): the colours of `text-dim` and `text-muted` on the phone – its own
// (`html[data-phone]` in `phone.css`) and with „Wyższy kontrast” – at least 4.5 : 1 on every surface a text sits on.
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
const theme = tokens(app, '@theme')
const high = tokens(app, ":root[data-contrast='high']")
const own = tokens(phone, 'html[data-phone]')
const SURFACES = ['bg', 'panel', 'raised', 'hover'] as const

describe('X-6: kontrast przygaszonego tekstu na telefonie', () => {
  it('telefon ma własne kolory przygaszonego tekstu – co najmniej 4,5 : 1 na tle, panelu, podniesionym i podświetlonym', () => {
    const look = { ...theme, ...own }
    expect(own.dim).toBeDefined()
    for (const text of ['dim', 'muted'] as const) for (const s of SURFACES) expect(contrast(look[text]!, look[s]!), `${text} na ${s}`).toBeGreaterThanOrEqual(4.5)
    // The order of the texts stays: the dimmed under the muted under the plain.
    expect(luminance(look.dim!)).toBeLessThan(luminance(look.muted!))
    expect(luminance(look.muted!)).toBeLessThan(luminance(look.fg!))
  })

  it('„Wyższy kontrast” na telefonie nie przygasza ich z powrotem', () => {
    const look = { ...theme, ...own, ...high }
    for (const text of ['dim', 'muted'] as const) for (const s of SURFACES) expect(contrast(look[text]!, look[s]!), `${text} na ${s}`).toBeGreaterThanOrEqual(4.5)
  })

  it('komputer bez zmian: kolory ICTTJ w @theme', () => {
    expect(theme.dim).toBe('#4f5862')
    expect(theme.muted).toBe('#7a838e')
  })
})
