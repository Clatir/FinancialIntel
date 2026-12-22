#!/usr/bin/env node
// adapted from RegulatedDay scripts/check-code.mjs @ eb54cd3 (checkPhoneSyntax and --self-test)
// adapted from RD scripts/check-code.mjs @ d6cecc37 (checkCaseClash)
/**
 * Checks of the code that a type checker cannot do (T569):
 * - the code the phone runs too (`vite.mobile.config.mts`: `safari16` – the phone bundles `src/renderer`, `src/shared` and
 *   parts of `src/main`, so all of `src`) has no regular expression WebKit of iOS 16.0 cannot read – a lookbehind (16.4) or
 *   the flag `v` (17): the bundler (Oxc since Vite 8) does not rewrite them, the whole module throws a SyntaxError and the phone's app is a white
 *   screen (`checkPhoneSyntax`);
 * - the same in the built web app of the phone (`out/mobile`, after `npm run build:mobile`), the libraries too
 *   (`checkPhoneBundle` – minified code, so comments are not cut: a text with `//` or `/*` would hide what follows it);
 * - no two files of `src`, `tests` or `scripts` in one folder have names that differ only in letter case, extension aside
 *   (`TileFit.tsx` and `tileFit.ts`): Windows and macOS do not tell them apart, so an import without extension finds the
 *   other file there – Linux builds, the Windows and iPhone builds fail (`checkCaseClash`).
 * node scripts/check-code.mjs [--mobile] [--root <folder>]  – `--mobile`: the built web app must be there (CI after the build)
 * node scripts/check-code.mjs --self-test                    – each check catches its case
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const SOURCES = ['.ts', '.tsx', '.mts', '.mjs', '.js']

function files(dir, ext) {
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .sort()
    .flatMap((n) => {
      const p = join(dir, n)
      return statSync(p).isDirectory() ? files(p, ext) : ext.some((e) => n.endsWith(e)) ? [p] : []
    })
}

/**
 * A regular expression with the flag `v`: a literal `/…/v` after what may start an expression (not a closing tag of JSX –
 * `</div>`), or `RegExp(…, '…v…')` – its flags the last argument, on one line. A text that looks like one after what may start
 * an expression (`<p>a: /b/v</p>`, `':/x/v'`) is caught too (the heuristic does not tell texts) – cut it (`/b/{'v'}`, `'/x/' + 'v'`).
 */
const FLAG_V =
  /(?:^|[=(,:!&|?{;[)+<]|=>|\b(?:return|typeof|case))\s*\/(?![*/>])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[dgimsuy]*v[dgimsuy]*(?![\w$>])|RegExp\([^;\n]*,\s*(['"`])[dgimsuy]*v[dgimsuy]*\1\s*\)/m

/** The `(` of the `)` at `at` (minified code: a text with a parenthesis may mislead it – a heuristic, as the rest). */
function openingOf(text, at) {
  let depth = 0
  for (let i = at; i >= 0; i--) {
    if (text[i] === ')') depth++
    else if (text[i] === '(' && --depth === 0) return i
  }
  return -1
}

/**
 * `FLAG_V` anywhere, but not a division: after `)` a slash starts an expression only when the parentheses are of `if`,
 * `while`, `for` or `with` (`if(a)/x/v.test(b)`); else it divides – `Math.ceil((x-b)*v)/v:Math.round(y*v)/v` of a minified
 * library is no literal (T608).
 */
function hasFlagV(text) {
  const re = new RegExp(FLAG_V.source, 'gm')
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m[0][0] !== ')') return true
    const open = openingOf(text, m.index)
    if (open >= 0 && /\b(?:if|while|for|with)\s*$/.test(text.slice(Math.max(0, open - 12), open))) return true
    re.lastIndex = m.index + 1
  }
  return false
}

/** A lookbehind – in a literal or in the text given to RegExp (comments too: the simplest rule). */
const LOOKBEHIND = /\(\?<[=!]/

const LOOKBEHIND_TEXT = 'wyrażenie regularne z lookbehind – iOS 16.0–16.3 go nie zna (telefon: SyntaxError, biały ekran)'
const FLAG_V_TEXT = 'wyrażenie regularne z flagą v – iOS przed 17 jej nie zna (telefon: SyntaxError, biały ekran)'

/** The code without its comments (`//` after a colon is an address – `https://`, kept). */
const uncommented = (text) => text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:\\])\/\/.*$/gm, '$1')

/** Sources the phone runs: no lookbehind and no flag `v` (comments of the flag do not count). */
export function checkPhoneSyntax(text) {
  const problems = []
  if (LOOKBEHIND.test(text)) problems.push(LOOKBEHIND_TEXT)
  if (hasFlagV(uncommented(text))) problems.push(`${FLAG_V_TEXT}; jeśli to tekst, nie wyrażenie – rozdziel go (\`/b/{'v'}\`, \`'/x/' + 'v'\`)`)
  return problems
}

/**
 * A long text of base64 only – data in the code, not code: WebAssembly built into a script (the recognition's core,
 * `out/mobile/ocr/tesseract-core-*.wasm.js` – T789). Its `+/38/v` would look like a literal with the flag `v`.
 */
const BASE64_TEXT = /(["'`])[A-Za-z0-9+/=]{1000,}\1/g

/**
 * The built web app (minified by Oxc – its comments are gone but legal notes, so nothing is cut) and the scripts the
 * build copies as they are (`ocr/`); texts of base64 data are skipped.
 */
export function checkPhoneBundle(code) {
  const text = code.replace(BASE64_TEXT, '""')
  const problems = []
  if (LOOKBEHIND.test(text)) problems.push(`${LOOKBEHIND_TEXT} – w zbudowanym kodzie (także biblioteki)`)
  if (hasFlagV(text)) problems.push(`${FLAG_V_TEXT} – w zbudowanym kodzie (także biblioteki)`)
  return problems
}

/** Paths (relative, with `/`) whose folder and name without extension are the same ignoring letter case. */
export function checkCaseClash(paths) {
  const seen = new Map()
  const problems = []
  for (const p of paths) {
    const key = p.replace(/\.[^./]+$/, '').toLowerCase()
    const other = seen.get(key)
    if (other !== undefined && other !== p)
      problems.push(`${other} i ${p} różnią się tylko wielkością liter – na Windows i macOS import bez rozszerzenia trafia w zły plik`)
    else seen.set(key, p)
  }
  return problems
}

/** `src/` and, when built, `out/mobile/` of a tree; the names of `src/`, `tests/` and `scripts/` (`checkCaseClash`). */
export function checkTree(root, opts = {}) {
  const rel = (p) => relative(root, p).replace(/\\/g, '/')
  const problems = []
  const notes = []
  for (const f of files(join(root, 'src'), SOURCES)) problems.push(...checkPhoneSyntax(readFileSync(f, 'utf8')).map((p) => `${rel(f)}: ${p}`))
  const sources = ['src', 'tests', 'scripts'].flatMap((d) => files(join(root, d), [...SOURCES, '.cjs'])).map(rel)
  problems.push(...checkCaseClash(sources))
  const bundle = files(join(root, 'out', 'mobile'), ['.js'])
  for (const f of bundle) problems.push(...checkPhoneBundle(readFileSync(f, 'utf8')).map((p) => `${rel(f)}: ${p}`))
  if (!bundle.length) {
    if (opts.requireMobile) problems.push('out/mobile: brak zbudowanej aplikacji telefonu (*.js) – uruchom po npm run build:mobile')
    else notes.push('out/mobile nie istnieje (przed npm run build:mobile) – sprawdzenie zbudowanej aplikacji telefonu pominięte')
  }
  return { problems, notes }
}

function run(argv) {
  const at = argv.indexOf('--root')
  const root = at >= 0 && argv[at + 1] ? resolve(argv[at + 1]) : fileURLToPath(new URL('..', import.meta.url))
  const { problems, notes } = checkTree(root, { requireMobile: argv.includes('--mobile') })
  for (const n of notes) console.log(n)
  if (problems.length) {
    console.error(problems.join('\n'))
    process.exit(1)
  }
  console.log('check-code: ok')
}

/** Each check catches what it is for, and stays quiet where it must. */
function selfTest() {
  const cases = [
    [checkPhoneSyntax('const PATH = /(?<![a-z])C:/u').length === 1, 'telefon: lookbehind (?<!'],
    [checkPhoneSyntax("const x = new RegExp('(?<=a)b')").length === 1, 'telefon: lookbehind (?<= w RegExp'],
    [checkPhoneSyntax('const SET = /[\\p{L}--[a-z]]/v').length === 1, 'telefon: flaga v'],
    [checkPhoneSyntax('if (/[a-z]/gv.test(s)) x()').length === 1, 'telefon: flaga v z g'],
    [checkPhoneSyntax("new RegExp(src, 'gv')").length === 1, 'telefon: flaga v w RegExp'],
    [checkPhoneSyntax("const A = /(?<name>x)\\k<name>/u; const B = /a\\/v/g; const n = a / b / v; const u = 'x/y/v'").length === 0, 'telefon: ok (grupa nazwana, dzielenie, ukośnik w tekście)'],
    [checkPhoneSyntax('{x ? <A onClick={() => f()} /> : <div className="p">Czytam</div>}').length === 0, 'telefon: ok (JSX – znacznik zamykający)'],
    [checkPhoneSyntax('const f = (s) => /[a-z]/v.test(s)').length === 1, 'telefon: flaga v po =>'],
    [checkPhoneSyntax('if (ok) /[a-z]/v.test(s)').length === 1, 'telefon: flaga v po )'],
    [checkPhoneSyntax("const s = 'x' + /[a-z]/v.source").length === 1, 'telefon: flaga v po +'],
    [checkPhoneSyntax('if (n < /[a-z]/v.lastIndex) x()').length === 1, 'telefon: flaga v po <'],
    [checkPhoneSyntax('const t = typeof /[a-z]/v').length === 1, 'telefon: flaga v po typeof'],
    [checkPhoneSyntax('switch (s) { case /[a-z]/v.source: x() }').length === 1, 'telefon: flaga v po case'],
    [checkPhoneSyntax("const re = new RegExp(`(${a})|(b)`, 'v')").length === 1, 'telefon: flaga v w RegExp z nawiasami w pierwszym argumencie'],
    [checkPhoneSyntax("const u = 'https://x.pl'; const re = /[a-z]/v").length === 1, 'telefon: flaga v za adresem (:// to nie komentarz)'],
    [checkPhoneSyntax('// see: /usr/v\n/* a: /b/v */ const x = 1').length === 0, 'telefon: ok (komentarze)'],
    [checkCaseClash(['src/a/TileFit.tsx', 'src/a/tileFit.ts']).length === 1, 'pliki: nazwy różne tylko wielkością liter'],
    [checkCaseClash(['src/a/TileFit.tsx', 'src/a/tileFitRules.ts', 'src/b/tileFit.ts']).length === 0, 'pliki: ok (inna nazwa, inny folder)'],
    [checkPhoneBundle('var a=1,b=/(?<=\\d)x/g;').length === 1, 'zbudowany: lookbehind'],
    [checkPhoneBundle('function q(e){return/[a-z]/v.test(e)}').length === 1, 'zbudowany: flaga v po return'],
    [checkPhoneBundle('var u="a//b",r=/[a-z]/v;').length === 1, 'zbudowany: flaga v za tekstem z //'],
    [checkPhoneBundle('var g="**/*.json",r=/[a-z]/v;var c="*/";').length === 1, 'zbudowany: flaga v za tekstem z /*'],
    [checkPhoneBundle('var a=(b+c)/d/e,f=/(?<n>x)/u,g=/a/gimsuy;').length === 0, 'zbudowany: ok (dzielenie, grupa nazwana, inne flagi)'],
    [checkPhoneBundle('M=k?Math.ceil((x-b)*v)/v:Math.round(j.F_()*y*v)/v,N=1').length === 0, 'zbudowany: ok (dzielenie przez v za nawiasem)'],
    [checkPhoneBundle('while(i--)if(a)/[a-z]/v.test(b)&&c()').length === 1, 'zbudowany: flaga v za if(…)'],
    [checkPhoneBundle(`wa=Ga("AGFzbQ${'A'.repeat(1000)}+/38/v");`).length === 0, 'zbudowany: ok (dane base64 w tekście)'],
    [checkPhoneBundle(`wa=Ga("AGFzbQ${'A'.repeat(1000)}");var r=/[a-z]/v;`).length === 1, 'zbudowany: flaga v za danymi base64']
  ]
  const failed = cases.filter(([ok]) => !ok).map(([, name]) => name)
  if (failed.length) {
    console.error(`check-code --self-test: nie wykrywa: ${failed.join(', ')}`)
    process.exit(1)
  }
  console.log('check-code --self-test: ok')
}

// Run only as a script – the tests import the checks.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv.includes('--self-test')) selfTest()
  else run(process.argv.slice(2))
}
