import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { PNG } from 'pngjs'
import { prepare } from '../../src/shared/import/screen/pixels'
import { OCR_DIR, OCR_FILES, pgm } from '../../src/renderer/lib/ocr/lines'
import { launch } from './app'

interface InPage {
  base: string
  corePath: string
  text: string
  ms: number
  idb: string[]
}

/**
 * In the window (plain JavaScript – the tests' types have no DOM): Tesseract's worker of `ocr/`, its core by the SIMD
 * (`recognize.ts` alike), the words with no cache, then the prepared image (base64 PGM) read with its blocks – the
 * worker's messages as `tesseract.js/src/createWorker.js` 7.0.0 sends them.
 */
const IN_PAGE = `async ({ image, dir, files }) => {
  const url = (name) => new URL(dir + '/' + name, document.baseURI).href
  const simd = WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]))
  const worker = new Worker(url(files.worker))
  let job = 0
  const ask = (action, payload) => new Promise((done, fail) => {
    const jobId = 'job-' + ++job
    const on = (e) => {
      if (e.data.jobId !== jobId || e.data.status === 'progress') return
      worker.removeEventListener('message', on)
      if (e.data.status === 'resolve') done(e.data.data)
      else fail(new Error(String(e.data.data)))
    }
    worker.addEventListener('message', on)
    worker.addEventListener('error', (e) => fail(new Error(e.message || 'worker error')), { once: true })
    worker.postMessage({ workerId: 'e2e', jobId, action, payload })
  })
  try {
    const corePath = url(simd ? files.coreSimd : files.core)
    await ask('load', { options: { lstmOnly: true, corePath, logging: false } })
    await ask('loadLanguage', { langs: 'pol', options: { langPath: url('').replace(/\\/$/, ''), cacheMethod: 'none', gzip: true, lstmOnly: true } })
    await ask('initialize', { langs: 'pol', oem: 1, config: {} })
    const bytes = Uint8Array.from(atob(image), (c) => c.charCodeAt(0))
    const t0 = performance.now()
    const page = await ask('recognize', { image: bytes, options: {}, output: { blocks: true, text: true } })
    const idb = (await indexedDB.databases()).map((d) => d.name)
    return { base: document.baseURI, corePath, text: page.text, ms: Math.round(performance.now() - t0), idb }
  } finally {
    worker.terminate()
  }
}`

/**
 * The recognition's files in the built app (D118, T789): the window of `out/renderer/index.html` (`file://`, its CSP)
 * starts Tesseract's worker from `ocr/`, which loads its core and the Polish words from there too – no network, no
 * `blob:` – and reads a synthetic screenshot. Tesseract's own messages, as `tesseract.js` sends them (the window's
 * `recognize.ts` is not yet on a screen – the import's panel checks it through the window).
 */
test('the built window starts Tesseract from ocr/ and reads a screenshot, the CSP silent', async () => {
  const { app, page, errors } = await launch()
  const blocked: string[] = []
  page.on('console', (m) => {
    if (/Content Security Policy|Refused to/i.test(m.text())) blocked.push(m.text())
  })
  try {
    const png = PNG.sync.read(readFileSync(resolve('tests/fixtures/zrzuty/xtb-ciemny.png')))
    const prepared = prepare({ width: png.width, height: png.height, data: new Uint8ClampedArray(png.data) })
    const image = Buffer.from(pgm(prepared.image)).toString('base64')
    const result = (await page.evaluate(`(${IN_PAGE})(${JSON.stringify({ image, dir: OCR_DIR, files: OCR_FILES })})`)) as InPage
    expect(result.base).toMatch(/^file:\/\/.*\/out\/renderer\/index\.html/)
    expect(result.corePath).toMatch(/\/out\/renderer\/ocr\/tesseract-core-(simd-)?lstm\.wasm\.js$/)
    for (const name of ['Kawiarnia Ziarno', 'Apteka Pod Lipą', 'Piekarnia Kłos', 'Wpłata od Jana', '-24.99 PLN', '150.00 PLN']) expect(result.text).toContain(name)
    // `cacheMethod: 'none'`: nothing left in IndexedDB (Tesseract's cache is `keyval-store`).
    expect(result.idb).not.toContain('keyval-store')
    expect(blocked).toEqual([])
    expect(errors).toEqual([])
    console.log(`ocr: ${result.ms} ms, ${result.corePath.split('/').pop()}`)
  } finally {
    await app.close()
  }
})
