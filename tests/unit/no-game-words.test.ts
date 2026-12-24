/**
 * B5 (1.25.0, D113, D117, T773): the user's texts say plain words – no metaphor of the game (Mostek, Osłony, Kadłub,
 * Ładownia, kontener, Radar, Dowództwo, okręt, Meldunki, Wywiad, odprawa, wachta, dokowanie…) and no ICT term (Daily
 * Bias, Bullish, Killzone, BOS, FVG, Order Block…). The scan reads the literals of the code ('…', "…", `…` and the
 * parts of a template outside `${}`) and the texts of JSX between `>` and `<`; the comments, the identifiers and the
 * ids (a string without a space that looks like a key or a path) are not texts. The game's engine (`calc/game.ts`,
 * switched off – D113) stays out of it.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(__dirname, '../..')

/** Where the user's texts live: all the screens of the computer and of the phone, these modules of `src/shared` and scripts. */
const TREES = ['src/renderer', 'src/mobile']
const SHARED_TEXT_MODULES = [
  'src/shared/glossary.ts',
  'src/shared/notify.ts',
  'src/shared/merge.ts',
  'src/shared/ictj.ts',
  'src/shared/calc/briefing.ts',
  'src/shared/calc/inbox.ts',
  'src/shared/calc/effect.ts',
  'src/shared/calc/intel.ts',
  'src/shared/calc/plan.ts',
  'src/shared/calc/returns.ts',
  'src/shared/calc/radar.ts',
  // The texts AltStore shows of the phone's app (the release's `altstore.json`).
  'scripts/altstore-source.mjs'
]
/** The game's engine and its store – switched off, never shown (D113). */
const EXCLUDED = ['src/shared/calc/game.ts', 'src/renderer/store/game.ts']

/**
 * Files W3 (Pulpit, Operacje, Plan miesiąca) and W4 (the other screens) rewrite in the same group – their words are
 * theirs to change. Left empty when the groups are merged; the session that merges them deletes the entries here.
 */
const PENDING_W3_W4: string[] = []

/**
 * Labels of the switched-off game's records (D113: its data stays in the folder, its engine in `calc/game.ts`): the merge
 * dialog names the fields of those records, and the briefing has an input for the week's mission that no screen fills.
 * The texts begin as listed; nothing else is allowed in these files.
 */
const GAME_RECORD_TEXTS: Record<string, string[]> = {
  'src/shared/merge.ts': ['Gra – poważne naruszenia do degradacji', 'Gra – dni misji', 'Misje', 'Rodzaj misji', 'Osiągnięcia', 'Naruszenia'],
  'src/shared/calc/briefing.ts': ['Misja tygodnia –']
}

interface Word {
  name: string
  re: RegExp
}
// Polish forms by stem; `u` for the letters, `i` for the capital at the start of a sentence. A boundary is „not a letter”.
const L = '[\\p{L}]'
const word = (name: string, body: string): Word => ({ name, re: new RegExp(`(?<!${L})(?:${body})(?!${L})`, 'iu') })
const stem = (name: string, body: string): Word => ({ name, re: new RegExp(`(?<!${L})(?:${body})`, 'iu') })

const BANNED: Word[] = [
  // Left after D117 (T907): the drop from the wealth's peak is „spadek od szczytu”.
  word('drawdown', 'drawdown(?:u|y|ów|em)?'),
  // The game's metaphors (D113).
  word('Mostek', 'most(?:ek|ku|ka|kiem|kowi)'),
  word('Osłony', 'osłon(?:a|y|ę|ą|om|ach|ami|ie)?'),
  word('Kadłub', 'kadłub(?:a|ie|em|owi)?'),
  word('Energia', 'energi(?:a|i|ę|ą|e)'),
  word('Ładownia', 'ładowni(?:a|i|ę|ą|e)'),
  word('kontener', 'kontener(?:y|ów|ach|om|em|a|owi|ze|ami)?'),
  word('Zbiornik', 'zbiornik(?:i|ów|ach|om|iem|a|u)?'),
  word('Radar', 'radar(?:ze|u|em|y|ów|owi|a)?'),
  stem('Mapa gwiezdna', 'gwiezdn'),
  word('Dowództwo', 'dowództw(?:o|a|u|em)'),
  word('okręt', 'okręt(?:u|y|em|ów|ach|om|ami)?'),
  word('kapitan', 'kapitan(?:a|owi|em|ie|ów)?'),
  word('Meldunek', 'meldun(?:ek|ku|kiem|ki|ków|kach|kom)'),
  word('Wywiad', 'wywiad(?:u|em|zie|y|ów)?'),
  word('odprawa', 'odpraw(?:a|y|ie|ę|ą|om|ach)'),
  word('debriefing', 'debriefing(?:u|iem|i)?'),
  word('wachta', 'wacht(?:a|y|ę|ą|ie|om|ach)'),
  stem('dokowanie', '(?:za|od|wy)?dokowa(?:ni|ć|n|ł|ły)|(?:za|od)?doku(?:j|je|jesz|jmy)'),
  word('asteroida', 'asteroid(?:a|y|ę|ą|zie|om|ach|ami)'),
  word('boja', 'boj(?:a|e|ę|ą|om|ach|ami)|boi'),
  // The hold's words left in Stałe koszty (D167): a new price is „wyższa / niższa cena”, over the line – „ponad limit”.
  stem('cięższy / lżejszy', 'cięższ|lżejsz'),
  word('ponad linię', 'ponad lini(?:ę|ą)'),
  word('łupy', 'łup(?:y|ów|ach|ami|om|em|u)?'),
  // „paliwo” alone is also the fuel category (Orlen); the game's income is „bilans paliwa”.
  word('Bilans paliwa', 'bilans(?:u|em)? paliw\\p{L}*'),
  stem('zanurzenie', 'zanurzeni'),
  stem('manewr', 'manewr'),
  word('Rozkazy', 'rozkaz(?:y|ów|ach|om|ami|u|em)?'),
  stem('naruszenie', 'naruszeni'),
  word('Misja', 'misj(?:a|e|i|ę|ą)'),
  stem('osiągnięcie', 'osiągnięci'),
  word('Plan kampanii', 'kampanii'),
  // Left after D113 in the hints of the entries (D167).
  word('oficer', 'oficer(?:a|owi|em|ze|ów|owie)?'),
  word('Rozpoznanie celu', 'rozpoznani(?:e|a|u|em) celu'),
  word('Alarm żółty/czerwony', 'alarm(?:u|em|y|ów|ie)? (?:żółt|czerwon)\\p{L}*'),
  // The ICT language (D117).
  word('Daily Bias', 'daily bias'),
  word('Bullish', 'bullish'),
  word('Bearish', 'bearish'),
  word('Killzone', 'killzones?'),
  word('BOS', 'bos'),
  word('CHoCH', 'choch'),
  word('FVG', 'fvg'),
  word('Order Block', 'order block'),
  word('Premium / Discount', 'premium|discount'),
  word('Equilibrium', 'equilibrium'),
  word('DOL', 'dol'),
  word('Draw on Liquidity', 'draw on liquidity'),
  word('Judas', 'judas(?: swing)?'),
  word('Turtle Soup', 'turtle soup'),
  word('Silver Bullet', 'silver bullet'),
  word('Liquidity sweep', 'liquidity sweep'),
  // „ICT Trade Journal” is the name of the sister app – it stays.
  word('ICT', 'ict(?! trade journal)'),
  word('Zwrot do masy', 'zwrot(?:u|y|ów)? do masy'),
  word('Nadwyżki w masie', 'nadwyżk(?:i|a|ę) w masie'),
  word('Dziennik zakupów', 'dziennik(?:a|iem|u)? zakup\\p{L}*'),
  word('Dziennik kapitański', 'dziennik(?:a|iem|u)? kapita\\p{L}*')
]

/** A string that is a key or a path, not a sentence: no space, ASCII, and not one plain word with a capital (a label). */
const isIdentifierLike = (s: string): boolean => !/\s/.test(s) && /^[\x21-\x7e]+$/.test(s) && !/^[A-Z][A-Za-z]*$/.test(s)

/** One piece of text with the line it starts on. */
export interface TextPiece {
  line: number
  text: string
}

/**
 * The user-facing texts of a source file: the literals (`'…'`, `"…"`, the static parts of a template) and, in `.tsx`, the
 * text of JSX between `>` and `<`. The comments are skipped. A small scanner, not a parser – enough for the code here.
 */
export function textsOf(source: string, tsx: boolean): TextPiece[] {
  const out: TextPiece[] = []
  const n = source.length
  let line = 1
  // The last significant code character (for telling a regex from a division).
  let prev = ''

  // A mode stack: code, or a template whose `${ … }` opens code again.
  type Mode = { kind: 'code'; braceDepth: number } | { kind: 'template'; startLine: number; buf: string }
  const stack: Mode[] = [{ kind: 'code', braceDepth: 0 }]
  let i = 0
  let jsxStart = -1
  const flushJsx = (endIdx: number, startLine: number) => {
    if (jsxStart < 0) return
    const t = source.slice(jsxStart, endIdx).replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|\s)\/\/[^\n]*/g, ' ')
    jsxStart = -1
    if (/\p{L}/u.test(t) && !/[{}=;]/.test(t)) out.push({ line: startLine, text: t })
  }
  let jsxLine = 1
  while (i < n) {
    const top = stack[stack.length - 1]!
    const c = source[i]!
    if (top.kind === 'template') {
      if (c === '\\') {
        top.buf += source[i + 1] ?? ''
        if (source[i + 1] === '\n') line++
        i += 2
      } else if (c === '`') {
        out.push({ line: top.startLine, text: top.buf })
        stack.pop()
        prev = '`'
        i++
      } else if (c === '$' && source[i + 1] === '{') {
        out.push({ line: top.startLine, text: top.buf })
        top.buf = ''
        top.startLine = line
        stack.push({ kind: 'code', braceDepth: 0 })
        prev = '{'
        i += 2
      } else {
        if (c === '\n') line++
        top.buf += c
        i++
      }
      continue
    }
    // Code.
    if (c === '\n') {
      line++
      i++
      continue
    }
    if (c === '/' && source[i + 1] === '/') {
      while (i < n && source[i] !== '\n') i++
      continue
    }
    if (c === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2)
      const stop = end < 0 ? n : end + 2
      for (let k = i; k < stop; k++) if (source[k] === '\n') line++
      i = stop
      continue
    }
    if (c === '"' || c === "'") {
      const startLine = line
      let k = i + 1
      let buf = ''
      let closed = false
      while (k < n) {
        const d = source[k]!
        if (d === '\\') {
          buf += source[k + 1] ?? ''
          k += 2
          continue
        }
        if (d === c) {
          closed = true
          break
        }
        if (d === '\n') break
        buf += d
        k++
      }
      // Unterminated (a lone apostrophe in a JSX text, say): not a string, move on by one character.
      if (!closed) {
        i++
        continue
      }
      out.push({ line: startLine, text: buf })
      i = k + 1
      prev = c
      continue
    }
    if (c === '`') {
      stack.push({ kind: 'template', startLine: line, buf: '' })
      i++
      continue
    }
    if (c === '{' && stack.length >= 1) {
      top.braceDepth++
      prev = '{'
      i++
      continue
    }
    if (c === '}') {
      if (top.braceDepth === 0 && stack.length > 1) {
        // The end of `${ … }` – back into the template.
        stack.pop()
        i++
        continue
      }
      top.braceDepth--
      prev = '}'
      i++
      continue
    }
    // A regular expression literal: after an operator or an opening sign, never after a name, number or closing sign.
    if (c === '/' && source[i + 1] !== '>' && (prev === '' || '(,=:[!&|?{};+-*%<>~^'.includes(prev))) {
      let k = i + 1
      let inClass = false
      while (k < n && source[k] !== '\n') {
        const d = source[k]!
        if (d === '\\') k++
        else if (d === '[') inClass = true
        else if (d === ']') inClass = false
        else if (d === '/' && !inClass) break
        k++
      }
      i = k + 1
      prev = '/'
      continue
    }
    if (tsx) {
      // JSX text: from a `>` that ends a tag to the next `<` – only when it holds letters and no code signs.
      if (c === '>' && prev !== '=' && source[i - 1] !== '=') {
        jsxStart = i + 1
        jsxLine = line
        prev = '>'
        i++
        continue
      }
      if (c === '<' && jsxStart >= 0) {
        flushJsx(i, jsxLine)
        prev = '<'
        i++
        continue
      }
    }
    if (!/\s/.test(c)) prev = c
    i++
  }
  return out
}

/** The banned words found in a source file: `file:line „text” – word`. */
export function wordsFound(source: string, tsx: boolean): Array<{ line: number; word: string; text: string }> {
  const found: Array<{ line: number; word: string; text: string }> = []
  for (const piece of textsOf(source, tsx)) {
    const t = piece.text
    if (!t.trim() || isIdentifierLike(t)) continue
    for (const w of BANNED) if (w.re.test(t)) found.push({ line: piece.line, word: w.name, text: t.trim().slice(0, 90) })
  }
  return found
}

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(ts|tsx)$/.test(name)) out.push(p)
  }
  return out
}

/** Every file the scan reads (relative, with `/`). */
function scanned(): string[] {
  const files = [...TREES.flatMap((t) => walk(join(ROOT, t))), ...SHARED_TEXT_MODULES.map((m) => join(ROOT, m))]
  return files.map((f) => relative(ROOT, f).replaceAll('\\', '/')).filter((f) => !EXCLUDED.includes(f))
}

describe('B5 (D113, D117): w tekstach interfejsu nie ma metafor gry ani języka ICT', () => {
  it('skaner: wyłapuje słowo w literale i w tekście JSX, pomija komentarze, identyfikatory i klucze', () => {
    const hit = (src: string, tsx = true) => wordsFound(src, tsx).map((f) => f.word)
    expect(hit("const a = 'Na Mostku jest cicho'", false)).toEqual(['Mostek'])
    expect(hit('const a = `Daily Bias: ${x}`', false)).toEqual(['Daily Bias'])
    expect(hit('const a = `${f(`ok`)} bez Osłon`', false)).toEqual(['Osłony'])
    expect(hit('<div title="Zadokuj teraz">Radar</div>')).toEqual(['dokowanie', 'Radar'])
    expect(hit('<p>Meldunki z okrętu</p>').sort()).toEqual(['Meldunek', 'okręt'])
    // Comments, ids, paths and keys are not texts.
    expect(hit("// Mostek on the bridge\n/* Radar */ const a = 'ok'", false)).toEqual([])
    expect(hit("const page = 'radar'; const id = 'nav-radar'; import('./radar/Radar')", false)).toEqual([])
    expect(hit('<div data-testid="bridge-energy" className="text-muted">Pulpit</div>')).toEqual([])
    // A regex with a quote in it does not swallow the code after it; a `>` of an arrow does not open a JSX text.
    expect(hit("const r = /['\"]/; const a = (x: number) => x > 1 ? 'Kadłub' : 'ok'", false)).toEqual(['Kadłub'])
    expect(hit("const a = 'Bufor poniżej minimum'", false)).toEqual([])
  })

  it('skaner widzi słowa, które wstawiono do źródła (mutacja)', () => {
    const real = readFileSync(join(ROOT, 'src/shared/glossary.ts'), 'utf8')
    expect(wordsFound(real, false)).toEqual([])
    const mutated = real.replace("term: 'Zasięg'", "term: 'Zasięg okrętu w Radarze'")
    expect(mutated).not.toBe(real)
    expect(wordsFound(mutated, false).map((f) => f.word).sort()).toEqual(['Radar', 'okręt'])
  })

  it('teksty ekranów, telefonu i podsumowań nie mają słów z metafor gry ani z ICT', () => {
    const files = scanned()
    expect(files.length).toBeGreaterThan(100)
    const pending = new Set(PENDING_W3_W4)
    const found: string[] = []
    for (const f of files) {
      if (pending.has(f)) continue
      const allowed = GAME_RECORD_TEXTS[f] ?? []
      for (const h of wordsFound(readFileSync(join(ROOT, f), 'utf8'), f.endsWith('.tsx'))) {
        if (allowed.some((a) => h.text.startsWith(a))) continue
        found.push(`${f}:${h.line} [${h.word}] ${h.text}`)
      }
    }
    expect(found).toEqual([])
  })

  it('„oficer: {kategoria}” i „Rozpoznanie celu: …” – także w tekście JSX z wstawką, którego skaner słów nie czyta (D167)', () => {
    const left = /(?<!\p{L})(?:oficer|rozpoznani[eau]m? celu)/iu
    const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|\s)\/\/[^\n]*/g, ' ')
    expect(left.test(code('<button>\n  oficer: {label}\n</button>'))).toBe(true)
    expect(left.test(code('// the officer: „oficer”\n<b>podpowiedź: {label}</b>'))).toBe(false)
    expect(scanned().filter((f) => left.test(code(readFileSync(join(ROOT, f), 'utf8'))))).toEqual([])
  })

  it('lista plików w toku nie trzyma plików, które już są czyste', () => {
    for (const f of PENDING_W3_W4) {
      const hits = wordsFound(readFileSync(join(ROOT, f), 'utf8'), f.endsWith('.tsx'))
      expect(hits.length, `${f} jest już czysty – usuń go z PENDING_W3_W4`).toBeGreaterThan(0)
    }
  })
})
