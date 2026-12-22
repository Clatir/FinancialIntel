// Code the phone runs, readable by WebKit of iOS 16.0 (T569, after RegulatedDay T5213): `scripts/check-code.mjs` finds a regular
// expression with a lookbehind (iOS 16.4) or the flag `v` (iOS 17) – in the sources and in the built web app of the phone
// (`out/mobile`, the libraries too). One such literal makes the whole module a SyntaxError: the phone's app is a white screen.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { checkCaseClash, checkPhoneBundle, checkPhoneSyntax, checkTree } from '../../scripts/check-code.mjs'

const SCRIPT = join(process.cwd(), 'scripts', 'check-code.mjs')
let root = ''
let n = 0
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'fi-check-code-'))
})
afterAll(() => rmSync(root, { recursive: true, force: true }))

/** A tree of files (path → text) under a new folder. */
function tree(files: Record<string, string>): string {
  const dir = join(root, `t${n++}`)
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
  return dir
}

describe('checkPhoneSyntax (sources)', () => {
  it('a lookbehind – in a literal and in the text of RegExp', () => {
    expect(checkPhoneSyntax('const PATH = /(?<![a-z])C:/u')).toHaveLength(1)
    expect(checkPhoneSyntax("const x = new RegExp('(?<=a)b')")).toHaveLength(1)
  })

  it('the flag v – alone, with other flags, after what may start an expression, in RegExp', () => {
    expect(checkPhoneSyntax('const SET = /[\\p{L}--[a-z]]/v')).toHaveLength(1)
    expect(checkPhoneSyntax('if (/[a-z]/gv.test(s)) x()')).toHaveLength(1)
    expect(checkPhoneSyntax('const f = (s) => /[a-z]/v.test(s)')).toHaveLength(1)
    expect(checkPhoneSyntax('const t = typeof /[a-z]/v')).toHaveLength(1)
    expect(checkPhoneSyntax("new RegExp(src, 'gv')")).toHaveLength(1)
    expect(checkPhoneSyntax("const u = 'https://x.pl'; const re = /[a-z]/v")).toHaveLength(1)
  })

  it('no false alarm: a named group, a division, a slash in a text, a closing tag of JSX, comments', () => {
    expect(checkPhoneSyntax("const A = /(?<name>x)\\k<name>/u; const B = /a\\/v/g; const n = a / b / v; const u = 'x/y/v'")).toEqual([])
    expect(checkPhoneSyntax('{x ? <A onClick={() => f()} /> : <div className="p">Czytam</div>}')).toEqual([])
    expect(checkPhoneSyntax('// see: /usr/v\n/* a: /b/v */ const x = 1')).toEqual([])
    // A division after a parenthesis (T608): `) / v … / v` is no literal; after `if (…)` it is one.
    expect(checkPhoneSyntax('const h = Math.ceil((a-b)*v)/v+Math.round(c*v)/v')).toEqual([])
    expect(checkPhoneSyntax('if (ok) /[a-z]/v.test(s)')).toHaveLength(1)
  })
})

describe('checkPhoneBundle (the built web app, minified)', () => {
  it('a lookbehind or the flag v of a library', () => {
    expect(checkPhoneBundle('var a=1,b=/(?<=\\d)x/g;')).toHaveLength(1)
    expect(checkPhoneBundle('function q(e){return/[\\p{L}--[a-z]]/v.test(e)}')).toHaveLength(1)
    expect(checkPhoneBundle('const r=e=>/[a-z]/v.test(e);')).toHaveLength(1)
    expect(checkPhoneBundle('while(i--)if(a)/[a-z]/v.test(b)&&c()')).toHaveLength(1)
    // Minified division by a short name is not a regex (a false alarm on the charts in the phone's bundle, 1.23.0).
    expect(checkPhoneBundle('x=(e-t)*v)/v,S=Math.max(a,b)/2;')).toHaveLength(0)
  })

  it('comments are not cut away: a text with "//" or "/*" in minified code hides nothing after it', () => {
    expect(checkPhoneBundle('var u="a//b",r=/[a-z]/v;')).toHaveLength(1)
    expect(checkPhoneBundle('var g="**/*.json",r=/[a-z]/v;var c="*/";')).toHaveLength(1)
  })

  it('no false alarm in ordinary minified code', () => {
    expect(checkPhoneBundle('var a=(b+c)/d/e,f=/(?<n>x)/u,g=/a/gimsuy;')).toEqual([])
    // lightweight-charts minified (1.24.0, T608): a division by a variable named `v` after a parenthesis.
    expect(checkPhoneBundle('M=k===this.nM.length-1?Math.ceil((x-b)*v)/v:Math.round(j.F_()*y*v)/v,N=Math.max(M,2)')).toEqual([])
  })

  it('a text of base64 data is not code (the recognition’s WebAssembly in its script, 1.26.0 – T789)', () => {
    const wasm = `"AGFzbQ${'A'.repeat(1000)}+/38/v"`
    expect(checkPhoneBundle(`wa??=Ga(${wasm});`)).toEqual([])
    // The code around the data is still checked, and a short text is not taken for data.
    expect(checkPhoneBundle(`wa??=Ga(${wasm});var r=/[a-z]/v;`)).toHaveLength(1)
    expect(checkPhoneBundle('var a="x+/38/v";')).toHaveLength(1)
  })
})

describe('checkTree', () => {
  it('names the file of the sources and of the built web app', () => {
    const dir = tree({
      'src/shared/a.ts': 'export const A = /(?<=x)y/',
      'src/renderer/b.tsx': 'export const B = 1',
      'out/mobile/assets/index-1.js': 'var r=/[a-z]/v;'
    })
    const { problems } = checkTree(dir)
    expect(problems).toHaveLength(2)
    expect(problems[0]).toMatch(/^src\/shared\/a\.ts: .*lookbehind/)
    expect(problems[1]).toMatch(/^out\/mobile\/assets\/index-1\.js: .*flag(ą|a) v/)
  })

  it('a clean tree passes; without the built web app only `--mobile` (CI after the build) fails', () => {
    const dir = tree({ 'src/mobile/c.ts': 'export const C = /a/g' })
    expect(checkTree(dir).problems).toEqual([])
    expect(checkTree(dir, { requireMobile: true }).problems).toEqual([expect.stringContaining('out/mobile')])
  })
})

// adapted from RD scripts/check-code.mjs @ d6cecc37 (T5533 there: `TileFit.tsx` beside `tileFit.ts` broke the Windows and iPhone builds)
describe('checkCaseClash – nazwy różne tylko wielkością liter', () => {
  it('one folder, the same name ignoring case and extension: a problem naming both; another name or folder – none', () => {
    expect(checkCaseClash(['src/a/TileFit.tsx', 'src/a/tileFit.ts'])).toEqual([expect.stringMatching(/^src\/a\/TileFit\.tsx i src\/a\/tileFit\.ts różnią się tylko wielkością liter/)])
    expect(checkCaseClash(['src/a/TileFit.tsx', 'src/a/tileFitRules.ts', 'src/b/tileFit.ts'])).toEqual([])
    // A folder of another case is the same folder there too.
    expect(checkCaseClash(['tests/Unit/x.test.ts', 'tests/unit/X.test.ts'])).toHaveLength(1)
    expect(checkCaseClash(['src/a/env.d.ts', 'src/a/env.ts', 'src/a/same.ts', 'src/a/same.ts'])).toEqual([])
  })

  /** Two files whose names differ only in case can live side by side here (Linux) – not on NTFS (the Windows job of the tests). */
  const caseSensitive = (() => {
    const dir = mkdtempSync(join(tmpdir(), 'fi-case-'))
    writeFileSync(join(dir, 'a'), '')
    const sensitive = !existsSync(join(dir, 'A'))
    rmSync(dir, { recursive: true, force: true })
    return sensitive
  })()

  it.skipIf(!caseSensitive)('checkTree: src, tests and scripts (also .cjs) – a clash in each is found', () => {
    const dir = tree({
      'src/renderer/TileFit.tsx': 'export const T = 1',
      'src/renderer/tileFit.ts': 'export const t = 1',
      'tests/unit/Rules.test.ts': '',
      'tests/unit/rules.test.ts': '',
      'scripts/Build.cjs': '',
      'scripts/build.mjs': '',
      'src/mobile/phone.css': '',
      'src/mobile/Phone.ts': ''
    })
    const { problems } = checkTree(dir)
    expect(problems).toHaveLength(3)
    expect(problems.join('\n')).toMatch(/src\/renderer\/TileFit\.tsx i src\/renderer\/tileFit\.ts/)
    expect(problems.join('\n')).toMatch(/tests\/unit\/Rules\.test\.ts i tests\/unit\/rules\.test\.ts/)
    expect(problems.join('\n')).toMatch(/scripts\/Build\.cjs i scripts\/build\.mjs/)
  })
})

describe('scripts/check-code.mjs', () => {
  it('--self-test: each check catches its case', () => {
    const r = spawnSync(process.execPath, [SCRIPT, '--self-test'], { encoding: 'utf8' })
    expect(r.status, `${r.stdout}${r.stderr}`).toBe(0)
    expect(r.stdout).toContain('check-code --self-test: ok')
  })

  it('the sources of this repository pass', () => {
    const r = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' })
    expect(r.status, `${r.stdout}${r.stderr}`).toBe(0)
  })

  it('a tree with a lookbehind fails with the file named (--root)', () => {
    const dir = tree({ 'src/mobile/d.ts': "export const D = new RegExp('(?<!a)b')" })
    const r = spawnSync(process.execPath, [SCRIPT, '--root', dir], { encoding: 'utf8' })
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('src/mobile/d.ts')
  })
})
