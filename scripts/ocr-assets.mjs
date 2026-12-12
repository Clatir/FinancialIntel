// The recognition's files (D118, T789): Tesseract's worker, its core (LSTM only – with and without SIMD; the `.wasm.js`
// variants carry the WebAssembly inside, so nothing but scripts and the words is fetched) and the Polish words, copied
// from `node_modules` under fixed names to `ocr/` of a build (`out/renderer/ocr/`, `out/mobile/ocr/`) and served there by
// the dev server – the window loads them beside its `index.html`, never from the network. One list for both builds; the
// names are `OCR_FILES` of `src/renderer/lib/ocr/lines.ts` (a test keeps them equal).
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/** @param {string} root the repository @returns {Record<string, string>} the file's name in `ocr/` → its path */
export function ocrFiles(root) {
  const nm = (p) => resolve(root, 'node_modules', p)
  return {
    'worker.min.js': nm('tesseract.js/dist/worker.min.js'),
    'tesseract-core-simd-lstm.wasm.js': nm('tesseract.js-core/tesseract-core-simd-lstm.wasm.js'),
    'tesseract-core-lstm.wasm.js': nm('tesseract.js-core/tesseract-core-lstm.wasm.js'),
    'pol.traineddata.gz': nm('@tesseract.js-data/pol/4.0.0_best_int/pol.traineddata.gz')
  }
}

const TYPES = { '.js': 'text/javascript', '.gz': 'application/octet-stream' }

/** @param {string} root the repository */
export function ocrAssets(root) {
  const files = ocrFiles(root)
  return {
    name: 'ocr-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = /\/ocr\/([^/?#]+)(?:[?#]|$)/.exec(req.url ?? '')?.[1]
        const path = name && Object.hasOwn(files, name) ? files[name] : null
        if (!path) return next()
        // No Content-Encoding: the words' file stays gzip, Tesseract unpacks it itself.
        res.setHeader('Content-Type', TYPES[name.slice(name.lastIndexOf('.'))] ?? 'application/octet-stream')
        res.setHeader('Cache-Control', 'no-cache')
        res.end(readFileSync(path))
      })
    },
    generateBundle() {
      for (const [name, path] of Object.entries(files)) this.emitFile({ type: 'asset', fileName: `ocr/${name}`, source: readFileSync(path) })
    }
  }
}
