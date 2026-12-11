// adapted from ICTTJ electron.vite.config.mts @ 84a8339
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'electron-vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { ocrAssets } from './scripts/ocr-assets.mjs'

const root = fileURLToPath(new URL('.', import.meta.url))

const alias = {
  '@shared': resolve(root, 'src/shared'),
  '@renderer': resolve(root, 'src/renderer')
}

/**
 * Strict Content-Security-Policy for the packaged app (dev server needs inline scripts for HMR). `'wasm-unsafe-eval'`:
 * the screenshot's recognition (T789) compiles WebAssembly in its worker – a worker of the app's own file (`'self'`, no
 * `blob:`); where the worker keeps the page's policy (WebKit) it needs it too.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'"
].join('; ')

function cspPlugin(): Plugin {
  return {
    name: 'inject-csp',
    apply: 'build',
    transformIndexHtml(html: string) {
      return html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`)
    }
  }
}

/**
 * „Co nowego” offline (AP-28, AF-40): the newest sections of CHANGELOG.md built into the window – enough for an update
 * over several versions, without the whole history in the bundle.
 */
function recentChangelog(sections = 15): string {
  const lines = readFileSync(resolve(root, 'CHANGELOG.md'), 'utf8').replace(/\r\n/g, '\n').split('\n')
  const heads = lines.flatMap((l, i) => (l.startsWith('## ') ? [i] : []))
  return lines.slice(0, heads[sections] ?? lines.length).join('\n')
}

// All runtime libraries live in devDependencies and are bundled, so the packaged
// app.asar contains only the build output (no node_modules, no native modules).
export default defineConfig({
  main: {
    resolve: { alias },
    build: { externalizeDeps: false }
  },
  preload: {
    resolve: { alias },
    build: { externalizeDeps: false }
  },
  renderer: {
    resolve: { alias },
    plugins: [react(), tailwindcss(), cspPlugin(), ocrAssets(root)],
    define: { __FI_CHANGELOG__: JSON.stringify(recentChangelog()) },
    // The import's Web Worker (AP-35): an ES module of its own (`new Worker(new URL(…), { type: 'module' })`).
    worker: { format: 'es' },
    build: { chunkSizeWarningLimit: 2000, minify: 'esbuild' }
  }
})
