/**
 * The operations read from a screenshot's recognized words (D118, 1.26.0): Tesseract gives lines of words with their
 * boxes in the prepared image (`pixels.ts`); a row of a bank's list is a line of words, its cells apart by wide gaps –
 * XTB's dark list (an icon, the name, „20 listopada, 14:03”, „-24.99 PLN”, „Szczegóły”; a day's header above its
 * rows), mBank's light one („5.12.2026”, the name, the category „Wpływy - inne”, „70,02 PLN”, arrows and borders) and,
 * for any other service, every line with a date and an amount. Pure: no image, no recognition – the tests give words.
 *
 * T782 – rows: the recognition's lines joined by their height (one row of the list may come in several blocks – its
 * columns are far apart), cut into cells at gaps wider than 1.5 × the row's text height. A line without an amount is no
 * row; one with a date is a day's header (XTB) – the rows below without a date of their own take it. A row is a line with
 * an amount and a date (its own or a header's), a link „Szczegóły” or a category – a balance above the list is none.
 * T783 – the date: „d.mm.rrrr”, „rrrr-mm-dd”, „20 listopada[ 2026][, 14:03]” (months in the genitive, the nominative and
 * shortened, with or without Polish marks), „dzisiaj”, „wczoraj”; without a year – the nearest year in which the day is
 * not after today (D118 (4)). Of two dates the one alone in its cell („Kino 3 Maja” is a name). The hour kept for the
 * user's check only (an import keeps no hours).
 * T784 – the amount: the row's last amount (its words joined: „-24.99” „PLN”); the recognition mended – O/o for 0 in
 * digits, „PŁN”, „zł” / „zl”, a dash of any length for the minus, spaces of thousands, a comma or a dot of the grosze.
 * Without the grosze' separator („-26500PLN”) the last two digits are the grosze – to check (`doubt: 'amount'`); a bare
 * number (no sign, no grosze, no PLN) is no amount – a day or a shop's number. Without a sign – money in.
 * T785 – the name: what is left of the row without an icon's garbage („(G]”, „IG]”, „ED)”), „Szczegóły”, arrows and
 * borders („v”, „|”, „>”), the date and the amount; mBank's category is the cell „X - Y” before the amount (a hint only).
 * Read poorly (a word under 60 %) – to check. Crossed out: a stroke through the amount's words 25–85 % of their height
 * down, over half their width at least – XTB's cancelled payment or released block.
 */
import { addDays } from '../../calc/dates'
import { fold } from '../../fold'
import { parseBankDate } from '../mbank'
import type { OcrLine, OcrWord, ScreenRead, ScreenRow, ScreenSource, Stroke } from './types'

/** Cells of a row are apart by more than this many times its text height. */
const CELL_GAP = 1.5
/** A name word read with less confidence is to check. */
const SURE_NAME = 60
/** A stroke crosses an amount between these shares of its height… */
const CROSS_FROM = 0.25
const CROSS_TO = 0.85
/** …over this share of its width at least. */
const CROSS_COVER = 0.5

const lowerMedian = (xs: readonly number[]): number => [...xs].sort((a, b) => a - b)[(xs.length - 1) >> 1] ?? 0

/** The recognized lines as the list's rows (T782): joined by their height, the words left to right. */
function rowsOf(lines: readonly OcrLine[]): OcrWord[][] {
  const ls = lines
    .map((l) => l.words.filter((w) => w.text.trim()))
    .filter((words) => words.length)
    .map((words) => ({ words, cy: lowerMedian(words.map((w) => (w.y0 + w.y1) / 2)), h: lowerMedian(words.map((w) => w.y1 - w.y0)) }))
    .sort((a, b) => a.cy - b.cy)
  const rows: Array<{ words: OcrWord[]; cy: number; h: number }> = []
  for (const l of ls) {
    const last = rows.at(-1)
    if (last && Math.abs(l.cy - last.cy) <= Math.min(l.h, last.h) / 2) last.words.push(...l.words)
    else rows.push({ words: [...l.words], cy: l.cy, h: l.h })
  }
  return rows.map((r) => r.words.sort((a, b) => a.x0 - b.x0))
}

// ------------------------------------------------------------------ words mended (T784)

const DASHES = /[−–—‒]/g
/** A currency's words, alone or after the digits („PŁN”, „zł”, „zl”). */
const CURRENCY = /(^|[\d\s])(p[lł]n|z[lł])(?![\p{L}])/giu

/** O/o read for 0 in a word of digits („-1O.5O”, „2O”, „14:O3”). */
const digitsMended = (piece: string): string => (/\d/.test(piece) && /^[+-]?[\dOo.,:;]+$/.test(piece) ? piece.replace(/[Oo]/g, '0') : piece)

/** A word as the reading of dates and amounts sees it: dashes → „-”, the currency → „PLN” apart, O → 0 in digits. */
function mended(raw: string): string {
  const t = raw.trim().replace(DASHES, '-').replace(CURRENCY, (_, before: string) => `${before}${/\d/.test(before) ? ' ' : ''}PLN`)
  return t.split(' ').map(digitsMended).join(' ')
}

/** Without the punctuation at its edges („listopada,” → „listopada”, „lip.” → „lip”). */
const bare = (s: string): string => s.replace(/^[,.;:]+|[,.;:]+$/g, '')

/** No part of a name (T785): an icon's garbage, arrows and borders, the link „Szczegóły”, punctuation alone. */
function isJunk(raw: string): boolean {
  const t = raw.trim()
  if (!t || /^[|<>›‹»«•·*_~=^`'"®©°¦\\/.,:;]+$/.test(t) || t === 'v' || t === 'V') return true
  const letters = t.match(/\p{L}/gu)?.length ?? 0
  if (/[()[\]{}|]/.test(t) && letters <= 3) return true
  return isLink(t)
}
const isLink = (t: string): boolean => fold(t).replace(/[^a-z]/g, '').startsWith('szczeg')

// ------------------------------------------------------------------ amounts (T784)

/**
 * An amount written in words of a row joined („-24.99 PLN”, „1 050,00 PLN”, „- 7,10”): grosze, signed, and whether it is
 * a guess (no separator of the grosze). Null – no amount: a bare number, a date, an hour.
 */
export function screenAmount(text: string): { grosze: number; doubt: boolean } | null {
  const m = /^([+-])? ?(\d[\d .,]*?) ?(PLN)?$/.exec(text.replace(/\s+/g, ' ').trim())
  if (!m) return null
  const body = m[2]!.trim()
  if (!/\d$/.test(body)) return null
  const parts = body.split(/([ .,])/)
  const groups = parts.filter((_, i) => i % 2 === 0)
  const seps = parts.filter((_, i) => i % 2 === 1)
  if (groups.some((g) => !/^\d+$/.test(g))) return null
  const signed = (grosze: number, doubt: boolean) => ({ grosze: m[1] === '-' ? -grosze : grosze, doubt })
  const marked = !!m[1] || !!m[3]
  if (!seps.length) return marked ? signed(Number(body), true) : null
  const thousands = (gs: readonly string[], ss: readonly string[]) => gs.length === 1 || (gs[0]!.length <= 3 && gs.slice(1).every((g) => g.length === 3) && new Set(ss).size === 1)
  const last = seps.at(-1)!
  const tail = groups.at(-1)!
  const ints = groups.slice(0, -1)
  const intSeps = seps.slice(0, -1)
  if ((last === '.' || last === ',') && tail.length <= 2) {
    // „1.12.20” is no amount: the grosze' separator never separates the thousands too.
    if (!thousands(ints, intSeps) || intSeps.includes(last)) return null
    return signed(Number(ints.join('')) * 100 + Number(tail.padEnd(2, '0')), tail.length === 1)
  }
  // The grosze' separator not read: „-24 99 PLN” (a space for it), „-1 050 PLN” (thousands only) – the last two digits, to
  // check.
  if (marked && last === ' ' && tail.length === 2 && thousands(ints, intSeps)) return signed(Number(ints.join('')) * 100 + Number(tail), true)
  if (marked && tail.length === 3 && thousands(groups, seps)) return signed(Number(groups.join('')), true)
  return null
}

// ------------------------------------------------------------------ dates (T783)

/** A month's number by its folded name: genitive, nominative, shortened. */
const MONTHS: Readonly<Record<string, number>> = Object.fromEntries(
  [
    ['stycznia', 'styczen', 'sty'],
    ['lutego', 'luty', 'lut'],
    ['marca', 'marzec', 'mar'],
    ['kwietnia', 'kwiecien', 'kwi'],
    ['maja', 'maj'],
    ['czerwca', 'czerwiec', 'cze'],
    ['lipca', 'lipiec', 'lip'],
    ['sierpnia', 'sierpien', 'sie'],
    ['wrzesnia', 'wrzesien', 'wrz'],
    ['pazdziernika', 'pazdziernik', 'paz'],
    ['listopada', 'listopad', 'lis'],
    ['grudnia', 'grudzien', 'gru']
  ].flatMap((names, i) => names.map((n) => [n, i + 1] as const))
)

const iso = (y: number, m: number, d: number): string | null => parseBankDate(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`)

/** A day without its year (D118 (4)): the nearest year in which it is not after today; null – no such day. */
export function dayWithYear(day: number, month: number, today: string): string | null {
  const year = Number(today.slice(0, 4))
  // 29 February: the last leap year (at most 8 years back).
  for (let y = year; y >= year - 8; y--) {
    const d = iso(y, month, day)
    if (d && d <= today) return d
  }
  return null
}

interface Tok {
  word: OcrWord
  /** As recognized. */
  raw: string
  /** Mended (`mended`). */
  text: string
  cell: number
  junk: boolean
}

interface DateFound {
  date: string
  at: number[]
  kind: 'numeric' | 'words'
}

/** The dates of a row's words (not its amount's), in their order. */
function datesOf(toks: readonly Tok[], skip: (i: number) => boolean, today: string): DateFound[] {
  const out: DateFound[] = []
  for (let i = 0; i < toks.length; i++) {
    if (skip(i) || toks[i]!.junk) continue
    const t = bare(toks[i]!.text)
    const numeric = parseBankDate(t) ?? squeezedDate(t, today)
    if (numeric) {
      out.push({ date: numeric, at: [i], kind: 'numeric' })
      continue
    }
    const f = fold(t)
    if (f === 'dzisiaj' || f === 'dzis' || f === 'wczoraj') {
      out.push({ date: f === 'wczoraj' ? addDays(today, -1) : today, at: [i], kind: 'words' })
      continue
    }
    const next = toks[i + 1]
    const month = next && !skip(i + 1) ? MONTHS[fold(bare(next.text))] : undefined
    if (!/^\d{1,2}$/.test(t) || !month) continue
    const yearTok = toks[i + 2] && !skip(i + 2) ? bare(toks[i + 2]!.text) : ''
    const year = /^\d{4}$/.test(yearTok) ? Number(yearTok) : null
    const date = year ? iso(year, month, Number(t)) : dayWithYear(Number(t), month, today)
    if (date) out.push({ date, at: year ? [i, i + 1, i + 2] : [i, i + 1], kind: 'words' })
    i += year ? 2 : 1
  }
  return out
}

/**
 * A date whose dots the recognition lost or misplaced (T795): „2122026”, „212.2026”, „05122026” – the digits read as
 * d(d) mm rrrr, the year at most 10 years back and the day not after today.
 */
function squeezedDate(t: string, today: string): string | null {
  if (!/^\d[\d.,]{5,9}\d$/.test(t) || (t.match(/[.,]/g)?.length ?? 0) > 2) return null
  const digits = t.replace(/[.,]/g, '')
  if (digits.length !== 7 && digits.length !== 8) return null
  const year = Number(digits.slice(-4))
  const now = Number(today.slice(0, 4))
  if (year > now || year < now - 10) return null
  const d = iso(year, Number(digits.slice(-6, -4)), Number(digits.slice(0, -6)))
  return d && d <= today ? d : null
}

/** The first hour of a row's words: 'HH:MM' and its word. */
function timeOf(toks: readonly Tok[], skip: (i: number) => boolean): { time: string; at: number } | null {
  for (let i = 0; i < toks.length; i++) {
    if (skip(i)) continue
    const m = /^(\d{1,2})[:;](\d{2})$/.exec(bare(toks[i]!.text))
    if (m && Number(m[1]) <= 23 && Number(m[2]) <= 59) return { time: `${m[1]!.padStart(2, '0')}:${m[2]}`, at: i }
  }
  return null
}

/** A category of mBank („Wpływy - inne”): words, a dash between spaces, words. */
const CATEGORY = /^\p{L}[\p{L}.]*(?: \p{L}[\p{L}.]*)* - \p{L}[\p{L}.]*(?: \p{L}[\p{L}.]*)*$/u

/** One line of the list read: its amount, date, hour, name, category and what tells its service. */
interface Read {
  amount: { grosze: number; doubt: boolean; box: { x0: number; x1: number; y0: number; y1: number } } | null
  date: DateFound | null
  time: string | null
  name: string
  nameSure: number
  category: string
  link: boolean
  /** No amount read, but its cell is there (IMP-1): the last cell beside the name has the currency („-l2,0O PLN”). */
  unread: boolean
  text: string
  /** The line's top and bottom, and its text height (T796: a row's second line below it). */
  top: number
  bottom: number
  h: number
}

function readRow(words: readonly OcrWord[], today: string): Read {
  const h = lowerMedian(words.map((w) => w.y1 - w.y0))
  let cell = 0
  let right = -Infinity
  const toks: Tok[] = words.map((word) => {
    if (right > -Infinity && word.x0 - right > CELL_GAP * h) cell++
    right = Math.max(right, word.x1)
    return { word, raw: word.text.trim(), text: mended(word.text), cell, junk: isJunk(word.text) }
  })
  // The row's last amount: the longest run of words of one cell that reads as one, ending at the rightmost such word.
  let amount: Read['amount'] = null
  let span: [number, number] | null = null
  for (let j = toks.length - 1; j >= 0 && !span; j--) {
    if (toks[j]!.junk) continue
    for (let i = Math.max(0, j - 4); i <= j; i++) {
      const run = toks.slice(i, j + 1)
      if (run.some((t) => t.junk || t.cell !== toks[j]!.cell)) continue
      const a = screenAmount(run.map((t) => t.text).join(' '))
      if (!a) continue
      span = [i, j]
      const box = { x0: Math.min(...run.map((t) => t.word.x0)), x1: Math.max(...run.map((t) => t.word.x1)), y0: Math.min(...run.map((t) => t.word.y0)), y1: Math.max(...run.map((t) => t.word.y1)) }
      amount = { ...a, box }
      break
    }
  }
  const inAmount = (i: number) => !!span && i >= span[0] && i <= span[1]
  const time = timeOf(toks, inAmount)
  const dates = datesOf(toks, (i) => inAmount(i) || i === time?.at, today)
  // Of two dates the one alone in its cell (with its hour): „Kino 3 Maja” is a name.
  const alone = (d: DateFound) => toks.every((t, i) => t.cell !== toks[d.at[0]!]!.cell || t.junk || d.at.includes(i) || i === time?.at)
  const date = dates.find(alone) ?? dates[0] ?? null
  // No amount read (IMP-1): the last cell beside the others with the currency's word is the amount misread – no part of
  // the name (the row is one to check, its amount typed by the user).
  const lastCell = Math.max(-1, ...toks.filter((t) => !t.junk).map((t) => t.cell))
  const unreadCell = !span && lastCell > 0 && toks.some((t) => t.cell === lastCell && /(^| )PLN$/.test(t.text)) ? lastCell : null
  const used = (i: number) => inAmount(i) || i === time?.at || !!date?.at.includes(i) || toks[i]!.cell === unreadCell
  // mBank's category: a cell of its own „X - Y” before the amount, with a name's word beside it.
  const cellText = (c: number) =>
    toks
      .filter((t, i) => t.cell === c && !t.junk && !used(i))
      .map((t) => t.raw.replace(DASHES, '-'))
      .join(' ')
  const cells = [...new Set(toks.map((t) => t.cell))]
  const free = cells.filter((c) => toks.every((t, i) => t.cell !== c || !used(i)) && cellText(c))
  const amountCell = span ? toks[span[0]]!.cell : Infinity
  const categoryCell = [...free].reverse().find((c) => c < amountCell && CATEGORY.test(cellText(c)))
  const category = categoryCell != null && toks.some((t, i) => !t.junk && !used(i) && t.cell !== categoryCell) ? categoryCell : null
  const named = toks.filter((t, i) => !t.junk && !used(i) && t.cell !== category)
  // An icon read as a letter or two before the name, apart from it more than words are (T795): „O Bilet ZTM”, „oO Sklep”.
  while (named.length > 1 && bare(named[0]!.raw).length <= 2 && named[1]!.word.x0 - named[0]!.word.x1 > 0.6 * h) named.shift()
  const name = named
    .map((t) => t.raw)
    .join(' ')
    .replace(/^[\s,.;:|-]+|[\s,.;:|-]+$/g, '')
  return {
    amount,
    date,
    time: time?.time ?? null,
    name,
    nameSure: named.length ? Math.min(...named.map((t) => t.word.confidence)) : 0,
    // The category's arrow read as a letter („Osobiste - inne x”).
    category: category != null ? cellText(category).replace(/ \S$/u, '') : '',
    link: toks.some((t) => isLink(t.raw)),
    unread: unreadCell != null,
    text: toks.map((t) => t.raw).join(' '),
    top: Math.min(...words.map((w) => w.y0)),
    bottom: Math.max(...words.map((w) => w.y1)),
    h
  }
}

/** A stroke through the amount's words (T785): 25–85 % of their height down, over half their width. */
function crossedOut(box: NonNullable<Read['amount']>['box'], strokes: readonly Stroke[]): boolean {
  const height = box.y1 - box.y0
  const width = box.x1 - box.x0
  if (height <= 0 || width <= 0) return false
  return strokes.some((s) => {
    const at = (s.y + s.thickness / 2 - box.y0) / height
    return at >= CROSS_FROM && at <= CROSS_TO && Math.min(s.x1, box.x1) - Math.max(s.x0, box.x0) >= width * CROSS_COVER
  })
}

/**
 * The service of a screenshot by its layout: „Szczegóły” or a date in words with an hour – XTB; dates „d.mm.rrrr” with
 * a category „X - Y” – mBank; else another.
 */
function sourceOf(reads: readonly Read[]): ScreenSource {
  const xtb = reads.filter((r) => r.link || (r.date?.kind === 'words' && r.time)).length
  const mbank = reads.filter((r) => r.date?.kind === 'numeric' && r.category).length
  return xtb && xtb >= mbank ? 'xtb' : mbank ? 'mbank' : 'inny'
}

/** The operations of a screenshot (T782–T785): its recognized lines, the strokes found in it, today (RRRR-MM-DD). */
export function readScreen(lines: readonly OcrLine[], strokes: readonly Stroke[], today: string): ScreenRead {
  const reads = rowsOf(lines).map((words) => readRow(words, today))
  const rows: ScreenRow[] = []
  let header: string | null = null
  /** The row of the line just above, while its date is not its own (T796). */
  let above: { row: ScreenRow; read: Read } | null = null
  const unsure = new Set<ScreenRow>()
  for (const r of reads) {
    if (!r.amount) {
      // A phone's list (XTB): the name and the amount on a line, the date with its hour (or „Szczegóły”) right below –
      // the row's own date, no day's header.
      if (r.date && above && (r.time || r.link) && r.top - above.read.bottom < 1.2 * Math.max(r.h, above.read.h)) {
        const row = above.row
        row.date = r.date.date
        row.time = r.time
        row.text = `${row.text} ${r.text}`
        if (row.doubt === 'date') row.doubt = !row.name || above.read.nameSure < SURE_NAME ? 'name' : null
        unsure.delete(row)
        above = null
        continue
      }
      above = null
      // A row whose amount was not read (IMP-1): a name and a row's mark – mBank's category, the link „Szczegóły”, the
      // amount's cell misread – on the list to check (not taken by default, its day not „shown whole” – T817), never a day's
      // header; its date its own or the header's, else the line below gives it (T796) or it is no row.
      if (r.name && (r.category || r.link || r.unread)) {
        const date = r.date?.date ?? header
        const row: ScreenRow = { date, time: r.time, name: r.name, amount: null, category: r.category, cancelled: false, doubt: 'amount', text: r.text }
        rows.push(row)
        if (!date) unsure.add(row)
        above = r.date ? null : { row, read: r }
        continue
      }
      if (r.date) header = r.date.date
      continue
    }
    const date = r.date?.date ?? header
    // A line with an amount and nothing else of a row (a balance above the list) – unless the next line gives its date.
    const tentative = !date && !r.link && !r.category
    const doubt = r.amount.doubt ? 'amount' : !date ? 'date' : !r.name || r.nameSure < SURE_NAME ? 'name' : null
    const row: ScreenRow = { date, time: r.time, name: r.name, amount: r.amount.grosze, category: r.category, cancelled: crossedOut(r.amount.box, strokes), doubt, text: r.text }
    rows.push(row)
    if (tentative) unsure.add(row)
    above = r.date ? null : { row, read: r }
  }
  return { source: sourceOf(reads), rows: rows.filter((r) => !unsure.has(r)) }
}
