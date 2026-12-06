// adapted from ICTTJ src/shared/import/tables.ts @ 84a8339
/**
 * Bank export files as text and rows of cells: decoding (UTF-8 with or without BOM, UTF-16 with BOM, Windows-1250 –
 * older mBank exports) and CSV with quotes (RFC 4180). Pure; the main process only reads the file's bytes.
 */

export type Rows = string[][]

/** Bytes of a text file → string: BOM (UTF-8 / UTF-16 LE / BE), else UTF-8, else Windows-1250 (Polish banks, Excel). */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2))
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2))
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder('utf-8').decode(bytes.subarray(3))
  // UTF-16 without BOM (rare): every other byte of ASCII text is 0.
  if (bytes.length >= 4 && bytes[1] === 0 && bytes[3] === 0 && bytes[0] !== 0) return new TextDecoder('utf-16le').decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    try {
      return new TextDecoder('windows-1250').decode(bytes)
    } catch {
      return new TextDecoder('latin1').decode(bytes)
    }
  }
}

/**
 * CSV with a given separator (mBank: ';'); quotes as in RFC 4180 (a quoted cell may hold the separator and line
 * breaks). Cells are not trimmed: the padding of mBank's descriptions carries their fields.
 */
export const parseCsv = (text: string, sep = ';'): Rows => parseCsvTable(text, sep).rows

/** Rows of a CSV and which of them had a quote never closed (`parseCsvTable`). */
export interface CsvTable {
  rows: Rows
  /** Rows (indexes of `rows`) whose quote opened at the start of a cell never closed: the import skips them (I1-5). */
  unclosed: ReadonlySet<number>
}

/** Why the import skips a row of `CsvTable.unclosed` (the import's „Pominięte wiersze”). */
export const UNCLOSED_QUOTE_TEXT = 'niezamknięty cudzysłów – wiersz nieczytelny'

/**
 * `parseCsv` with the rows whose quote never closed (I1-5, T673): a quote opened at the start of a cell that reaches the
 * end of the text, or – over a line break – whose closing quote does not end its cell (another row's quote „closed” it),
 * would take every row after it into that cell. Such a row keeps its cells before the quote and the rest of its line as
 * written; the text is read on from its next line.
 */
export function parseCsvTable(text: string, sep = ';'): CsvTable {
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  const rows: Rows = []
  const unclosed = new Set<number>()
  let row: string[] = []
  let cell = ''
  let quoted = false
  // Where the open quote is, and whether its cell went over a line break.
  let opened = 0
  let overLine = false
  /** The row of the quote that never closed, as written to the end of its line; the index its next line starts at. */
  const brokenRow = (): number => {
    let end = opened
    while (end < body.length && body[end] !== '\n' && body[end] !== '\r') end++
    rows.push([...row, ...body.slice(opened, end).split(sep)])
    unclosed.add(rows.length - 1)
    row = []
    cell = ''
    quoted = false
    return body[end] === '\r' && body[end + 1] === '\n' ? end + 2 : end + 1
  }
  let i = 0
  for (;;) {
    for (; i < body.length; i++) {
      const ch = body[i]!
      if (quoted) {
        if (ch === '"') {
          if (body[i + 1] === '"') {
            cell += '"'
            i++
          } else if (overLine && !endsCell(body, i + 1, sep)) {
            i = brokenRow() - 1
          } else quoted = false
        } else {
          if (ch === '\n' || ch === '\r') overLine = true
          cell += ch
        }
        continue
      }
      if (ch === '"' && cell.trim() === '') {
        quoted = true
        cell = ''
        opened = i
        overLine = false
      } else if (ch === sep) {
        row.push(cell)
        cell = ''
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && body[i + 1] === '\n') i++
        row.push(cell)
        rows.push(row)
        row = []
        cell = ''
      } else cell += ch
    }
    // The text ended within a quote: it never closed.
    if (!quoted) break
    i = brokenRow()
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return { rows, unclosed }
}

/** After a closing quote at `at`: the end of its cell – spaces, then the separator, a line break or the end of the text. */
function endsCell(body: string, at: number, sep: string): boolean {
  let i = at
  // Spaces or tabs – unless the tab is the separator (a bank's CSV may be tab-separated).
  while (body[i] !== sep && (body[i] === ' ' || body[i] === '\t')) i++
  return i >= body.length || body[i] === sep || body[i] === '\n' || body[i] === '\r'
}

/** A bank's file read at most this big (T42): a file of hundreds of MB is no statement – never read into a window. */
export const IMPORT_MAX_BYTES = 20 * 1024 * 1024
