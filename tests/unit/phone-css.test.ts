// 1.23.0 (T598): `phone.css` is a plain stylesheet no tool of the unit suite parses – a `}` lost in a merge once nested every
// touch rule of `html[data-phone]` into the quick entry's rule (they stopped working; the tailwind build failed, but only the
// E2E suite builds it). The file's braces balance and a style rule is never nested in another style rule.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const css = readFileSync(fileURLToPath(new URL('../../src/mobile/phone.css', import.meta.url)), 'utf8')

/** The first problem of the braces of `source` (comments and strings are skipped), or null. */
function braceProblem(source: string): string | null {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""')
  const stack: Array<{ at: boolean; head: string }> = []
  let prelude = ''
  for (const ch of text) {
    if (ch === '{') {
      const head = prelude.trim()
      const at = head.startsWith('@')
      if (!at && stack.some((s) => !s.at)) return `a rule nested in a rule: ${head.slice(0, 80)} (inside ${stack.filter((s) => !s.at).at(-1)?.head.slice(0, 80)})`
      stack.push({ at, head })
      prelude = ''
    } else if (ch === '}') {
      if (!stack.pop()) return 'a } with no { before it'
      prelude = ''
    } else if (ch === ';') prelude = ''
    else prelude += ch
  }
  return stack.length ? `a { never closed: ${stack.at(-1)?.head.slice(0, 80)}` : null
}

describe('phone.css – the braces', () => {
  it('is read, its braces balance and no rule is nested in another rule', () => {
    expect(css.length).toBeGreaterThan(1000)
    expect(braceProblem(css)).toBeNull()
  })

  it('the check sees a lost }', () => {
    expect(braceProblem('a { color: red;\nb { color: blue; }\n')).toMatch(/nested|never closed/)
    expect(braceProblem('a { color: red; }\n}\n')).toMatch(/no \{/)
    expect(braceProblem('@media (x) { a { color: red; } }\n/* } */ b { content: "}"; }\n')).toBeNull()
  })
})
