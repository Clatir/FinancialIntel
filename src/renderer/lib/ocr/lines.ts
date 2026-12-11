/**
 * The recognition's pure parts (D118, T790), shared by the window (`recognize.ts`) and the test in Node
 * (`tests/unit/ocr-zrzuty.test.ts`): the prepared image as the recognition's input, Tesseract's result as `OcrLine[]`
 * and the names of its files the builds copy to `ocr/` (`scripts/ocr-assets.mjs`).
 */
import type { OcrLine, OcrWord, Raster } from '@shared/import/screen/types'

/** The folder of the recognition's files beside the window's `index.html` (`out/renderer/ocr/`, `out/mobile/ocr/`). */
export const OCR_DIR = 'ocr'

/** The files in `ocr/` under fixed names: Tesseract's worker, its core (LSTM only, with and without SIMD), the words. */
export const OCR_FILES = {
  worker: 'worker.min.js',
  coreSimd: 'tesseract-core-simd-lstm.wasm.js',
  core: 'tesseract-core-lstm.wasm.js',
  lang: 'pol.traineddata.gz'
} as const

/** Tesseract's result as far as it is read here (`Page.blocks` of `tesseract.js`, `blocks: true`). */
export interface TessBox {
  x0: number
  y0: number
  x1: number
  y1: number
}
export interface TessWord {
  text: string
  confidence: number
  bbox: TessBox
}
export interface TessBlock {
  paragraphs: { lines: { words: TessWord[] }[] }[]
}

/**
 * Tesseract's blocks as lines of words, top to bottom (then left to right): words with no text dropped, lines with no
 * word too; the confidence kept within 0–100. The order of the blocks Tesseract finds is its own (a column of dates may
 * come before the names) – the reading of the rows (`layout.ts`) goes by the boxes.
 */
export function ocrLines(blocks: readonly TessBlock[] | null | undefined): OcrLine[] {
  const lines: OcrLine[] = []
  for (const block of blocks ?? []) {
    for (const paragraph of block.paragraphs) {
      for (const line of paragraph.lines) {
        const words: OcrWord[] = []
        for (const w of line.words) {
          const text = w.text.trim()
          if (!text) continue
          const { x0, y0, x1, y1 } = w.bbox
          words.push({ text, confidence: Math.max(0, Math.min(100, w.confidence)), x0, y0, x1, y1 })
        }
        if (words.length) lines.push({ words: words.sort((a, b) => a.x0 - b.x0) })
      }
    }
  }
  const top = (l: OcrLine) => Math.min(...l.words.map((w) => w.y0))
  const left = (l: OcrLine) => l.words[0]?.x0 ?? 0
  return lines.sort((a, b) => top(a) - top(b) || left(a) - left(b))
}

/**
 * The prepared image (grey, black text on white) as a binary PGM – the recognition reads it (Leptonica) without the PNG's
 * coding and decoding, at 1 byte a pixel.
 */
export function pgm(image: Raster): Uint8Array {
  const { width, height, data } = image
  const head = new TextEncoder().encode(`P5\n${width} ${height}\n255\n`)
  const out = new Uint8Array(head.length + width * height)
  out.set(head)
  for (let i = 0, o = head.length; i < width * height; i++, o++) {
    const p = i * 4
    out[o] = Math.round(((data[p] ?? 255) + (data[p + 1] ?? 255) + (data[p + 2] ?? 255)) / 3)
  }
  return out
}
