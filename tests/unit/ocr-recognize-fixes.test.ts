/**
 * Fix after the review R1 of 1.26.0 (8, T815): a start of the recognition that fails (its words' file not loaded)
 * ends the Web Worker Tesseract spawned for it – Tesseract's own promise never settles then and never gives its worker,
 * so each try left one more alive. Tesseract and the browser's image decoding are stand-ins here.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** The workers „spawned” (Tesseract spawns its worker at once in `createWorker`'s call – `spawnWorker`). */
const spawned = vi.hoisted(() => [] as Array<{ url: string; terminated: number }>)
class FakeWorker {
  readonly url: string
  terminated = 0
  constructor(url: string | URL) {
    this.url = String(url)
    spawned.push(this)
  }
  terminate(): void {
    this.terminated++
  }
  addEventListener(): void {}
}
vi.stubGlobal('Worker', FakeWorker)
vi.stubGlobal('document', { baseURI: 'file:///app/out/renderer/index.html' })
vi.stubGlobal('createImageBitmap', async () => ({ width: 40, height: 20, close: () => undefined }))
vi.stubGlobal(
  'OffscreenCanvas',
  class {
    constructor(
      readonly width: number,
      readonly height: number
    ) {}
    getContext() {
      return { drawImage: () => undefined, getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }) }
    }
  }
)

// As tesseract.js 7 does when the words' file is not there: the worker spawned, the failure told only to `errorHandler`,
// the promise of `createWorker` never settled.
vi.mock('tesseract.js', () => ({
  createWorker: vi.fn((_lang: string, _oem: number, opts: { workerPath: string; errorHandler?: (e: unknown) => void }) => {
    new Worker(opts.workerPath)
    setTimeout(() => opts.errorHandler?.('Error: Network error while fetching pol.traineddata.gz'), 0)
    return new Promise(() => undefined)
  })
}))

const { recognizeImage } = await import('../../src/renderer/lib/ocr/recognize')

beforeEach(() => {
  spawned.length = 0
})

describe('R1 8 (T815): nieudany start rozpoznawania nie zostawia żywego pracownika', () => {
  it('błąd startu: komunikat po polsku, pracownik zakończony; każda kolejna próba kończy swojego', async () => {
    await expect(recognizeImage(new Blob([new Uint8Array([1])], { type: 'image/png' }))).rejects.toThrow('Nie udało się uruchomić rozpoznawania tekstu: Network error while fetching pol.traineddata.gz.')
    expect(spawned.map((w) => [w.url, w.terminated])).toEqual([['file:///app/out/renderer/ocr/worker.min.js', 1]])
    await expect(recognizeImage(new Blob([new Uint8Array([1])], { type: 'image/png' }))).rejects.toThrow('Nie udało się uruchomić rozpoznawania tekstu')
    expect(spawned.map((w) => w.terminated)).toEqual([1, 1])
    // The page's Worker is its own again (the stand-in caught only Tesseract's).
    expect(globalThis.Worker).toBe(FakeWorker)
  })
})
