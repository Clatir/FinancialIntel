/**
 * The import from a screenshot on the real Tesseract (D118, T790–T792): the synthetic screenshots of
 * `tests/fixtures/zrzuty/` (`scripts/fixtures-zrzuty.mjs`) through the same steps as in the window – the image prepared
 * (`prepare`), read by Tesseract (`tesseract.js`, the Polish words of `@tesseract.js-data/pol` the builds copy), its
 * result as lines (`ocrLines`), the rows read (`readScreen`) – against the rows expected beside each image.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PNG } from 'pngjs'
import { createWorker, type Worker } from 'tesseract.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prepare } from '../../src/shared/import/screen/pixels'
import { readScreen } from '../../src/shared/import/screen/layout'
import type { OcrLine, Raster, ScreenRow } from '../../src/shared/import/screen/types'
import { ocrLines, pgm, type TessBlock } from '../../src/renderer/lib/ocr/lines'

const fixtures = resolve(__dirname, '../fixtures/zrzuty')
const langPath = resolve(__dirname, '../../node_modules/@tesseract.js-data/pol/4.0.0_best_int')

interface Expected {
  today: string
  source: string
  rows: Omit<ScreenRow, 'text'>[]
}

function raster(name: string): Raster {
  const png = PNG.sync.read(readFileSync(resolve(fixtures, name)))
  return { width: png.width, height: png.height, data: new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.length) }
}

const expected = (name: string): Expected => JSON.parse(readFileSync(resolve(fixtures, name), 'utf8')) as Expected

let worker: Worker

beforeAll(async () => {
  // As in the window (`recognize.ts`): the LSTM only, the words gzip from the package, no cache.
  worker = await createWorker('pol', 1, { langPath, gzip: true, cacheMethod: 'none', errorHandler: () => undefined })
}, 60_000)

afterAll(async () => {
  await worker?.terminate()
})

async function read(name: string) {
  const prepared = prepare(raster(name))
  const { data } = await worker.recognize(Buffer.from(pgm(prepared.image)), {}, { blocks: true })
  return { prepared, lines: ocrLines(data.blocks as TessBlock[] | null) }
}

const lineText = (lines: OcrLine[]) => lines.map((l) => l.words.map((w) => w.text).join(' '))

/** A name without its spaces and case – what the recognition may lose of it. */
const nameKey = (s: string): string => s.toLowerCase().replace(/\s+/g, '')

describe.each([
  ['xtb-ciemny.png', 'xtb-ciemny.expected.json'],
  ['xtb-szeroki.png', 'xtb-szeroki.expected.json'],
  ['mbank-jasny.png', 'mbank-jasny.expected.json']
])('%s', (image, json) => {
  const want = expected(json)
  let result: Awaited<ReturnType<typeof read>>

  beforeAll(async () => {
    result = await read(image)
  }, 60_000)

  it('the recognition reads every name, and the amounts not crossed out', () => {
    const text = lineText(result.lines).join('\n')
    for (const row of want.rows) {
      expect(nameKey(text)).toContain(nameKey(row.name))
      if (!row.cancelled && row.amount !== null) {
        const zl = Math.abs(row.amount) / 100
        const digits = zl.toFixed(2).replace('.', want.source === 'mbank' ? ',' : '.').replace(/^(\d)(\d{3})/, '$1 $2')
        expect(text).toContain(digits)
      }
    }
    // The boxes are the prepared image's, within it.
    for (const w of result.lines.flatMap((l) => l.words)) {
      expect(w.x0).toBeGreaterThanOrEqual(0)
      expect(w.x1).toBeLessThanOrEqual(result.prepared.image.width)
      expect(w.y1).toBeLessThanOrEqual(result.prepared.image.height)
      expect(w.confidence).toBeGreaterThanOrEqual(0)
      expect(w.confidence).toBeLessThanOrEqual(100)
    }
  })

  it('the rows read are the rows expected', () => {
    const read = readScreen(result.lines, result.prepared.strokes, want.today)
    expect(read.source).toBe(want.source)
    // „Sprawdź nazwę” is a hint of the recognition's confidence, not of what was read: a name read right may carry it.
    // A space or a letter's case the recognition lost („Zwrotod”, „muzyczny”) is the user's to mend on the list; the
    // date, the amount and the crossing out are exact.
    const soft = (r: Omit<ScreenRow, 'text'>) => ({ ...r, name: nameKey(r.name), doubt: r.doubt === 'name' ? null : r.doubt })
    expect(read.rows.map(({ text: _text, ...row }) => soft(row))).toEqual(want.rows.map(soft))
  })
})
