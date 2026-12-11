/**
 * The recognition's pure parts and its files (D118, T788–T790): Tesseract's result as lines, the prepared image as PGM,
 * the files the builds copy to `ocr/` under the names the window asks for, the CSP of both builds, the exact versions.
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ocrFiles } from '../../scripts/ocr-assets.mjs'
import { OCR_FILES, ocrLines, pgm, type TessBlock, type TessWord } from '../../src/renderer/lib/ocr/lines'

const root = resolve(__dirname, '../..')

const word = (text: string, x0: number, y0: number, confidence = 90): TessWord => ({ text, confidence, bbox: { x0, y0, x1: x0 + 10, y1: y0 + 10 } })
const block = (...lines: TessWord[][]): TessBlock => ({ paragraphs: [{ lines: lines.map((words) => ({ words })) }] })

describe('ocrLines', () => {
  it('keeps the words with their boxes and confidence', () => {
    expect(ocrLines([block([word('Bilet', 5, 20, 96.4), word('ZTM', 60, 21)])])).toEqual([
      {
        words: [
          { text: 'Bilet', confidence: 96.4, x0: 5, y0: 20, x1: 15, y1: 30 },
          { text: 'ZTM', confidence: 90, x0: 60, y0: 21, x1: 70, y1: 31 }
        ]
      }
    ])
  })

  it('drops words with no text and lines left without a word', () => {
    expect(ocrLines([block([word(' ', 0, 0)], [word('', 0, 5), word(' PLN ', 30, 5)])])).toEqual([
      { words: [{ text: 'PLN', confidence: 90, x0: 30, y0: 5, x1: 40, y1: 15 }] }
    ])
  })

  it('orders the lines of all blocks top to bottom, the words left to right', () => {
    // Tesseract's own order: the column of amounts as a block before the names.
    const lines = ocrLines([block([word('-24.99', 300, 40)], [word('-4.40', 300, 10)]), block([word('Ziarno', 90, 40), word('Kawiarnia', 20, 40)], [word('Bilet', 20, 10)])])
    expect(lines.map((l) => l.words.map((w) => w.text).join(' '))).toEqual(['Bilet', '-4.40', 'Kawiarnia Ziarno', '-24.99'])
  })

  it('keeps the confidence within 0–100 and reads no blocks as no lines', () => {
    expect(ocrLines([block([word('x', 0, 0, -1), word('y', 20, 0, 140)])])[0]?.words.map((w) => w.confidence)).toEqual([0, 100])
    expect(ocrLines(null)).toEqual([])
  })
})

describe('pgm', () => {
  it('writes the grey of each pixel after a binary PGM header', () => {
    const data = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255, 30, 60, 90, 255])
    const out = pgm({ width: 3, height: 1, data })
    const head = 'P5\n3 1\n255\n'
    expect(new TextDecoder().decode(out.slice(0, head.length))).toBe(head)
    expect([...out.slice(head.length)]).toEqual([0, 255, 60])
  })
})

describe('the files in ocr/', () => {
  it('the builds copy the files the window asks for, from the installed packages', () => {
    const files = ocrFiles(root)
    expect(Object.keys(files).sort()).toEqual(Object.values(OCR_FILES).sort())
    for (const path of Object.values(files)) expect(existsSync(path), path).toBe(true)
  })

  it('both builds copy them and allow WebAssembly in a worker of their own file, without blob:', () => {
    for (const config of ['electron.vite.config.mts', 'vite.mobile.config.mts']) {
      const text = readFileSync(resolve(root, config), 'utf8')
      expect(text, config).toMatch(/ocrAssets\(root\)/)
      expect(text, config).toContain(`"script-src 'self' 'wasm-unsafe-eval'"`)
      expect(text, config).toContain(`"worker-src 'self'"`)
      expect(text, config).not.toMatch(/"(?:script|worker)-src[^"]*blob:/)
    }
  })

  it('Tesseract, its words and the PNG reader of the tests are pinned exactly, as devDependencies', () => {
    const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { devDependencies: Record<string, string>; dependencies?: Record<string, string> }
    expect(pkg.dependencies).toBeUndefined()
    expect(pkg.devDependencies).toMatchObject({ 'tesseract.js': '7.0.0', '@tesseract.js-data/pol': '1.0.0', pngjs: '7.0.0', '@types/pngjs': '6.0.5' })
  })
})
