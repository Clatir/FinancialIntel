/**
 * The recognition of a screenshot's text in the window (D118 (1), T788–T790): the image decoded and prepared
 * (`@shared/import/screen/pixels`), then read by Tesseract (WebAssembly) in its own Web Worker – all from the app's own
 * files in `ocr/` beside `index.html` (`scripts/ocr-assets.mjs`), nothing from the network, nothing kept in IndexedDB.
 * The computers and the phone alike. One worker, started on the first image and closed after a minute without one.
 */
import { createWorker, type LoggerMessage, type Worker as TessWorker } from 'tesseract.js'
import { prepare } from '@shared/import/screen/pixels'
import type { OcrLine, Raster, Stroke } from '@shared/import/screen/types'
import { OCR_DIR, OCR_FILES, ocrLines, pgm, type TessBlock } from './lines'

export interface Recognized {
  lines: OcrLine[]
  strokes: Stroke[]
  /** The prepared image's size – the space of `lines` and `strokes` (the image given was `width / scale` wide). */
  width: number
  height: number
  /** The prepared image's size to the given one's. */
  scale: number
}

/** The limits of an image taken (a phone's screenshot is 1–4 Mpx, under 10 MB). */
export const OCR_LIMITS = { bytes: 25 * 1024 * 1024, side: 8000, pixels: 40_000_000 } as const

/** A worker unused this long is closed (its memory – the words and the core – is some 100 MB). */
const IDLE_MS = 60_000

const START_FAILED = 'Nie udało się uruchomić rozpoznawania tekstu'

/** The progress of one image, 0–1: decoding and preparation, the worker's start, then Tesseract's own. */
const STEP = { decoded: 0.05, prepared: 0.15, started: 0.3 } as const

let worker: Promise<TessWorker> | null = null
let idle: ReturnType<typeof setTimeout> | null = null
/** The image being read now – Tesseract's progress and a crash of its worker go to it. */
let current: { onProgress?: (p: number) => void; fail: (e: Error) => void } | null = null
/** One image at a time: the next waits for the one before it. */
let queue: Promise<unknown> = Promise.resolve()

/** The reason without the `Error: ` Tesseract's worker sends its failures with (`err.toString()`). */
const errorText = (e: unknown, none = 'nieznany błąd'): string => (e instanceof Error ? e.message : typeof e === 'string' ? e : '').replace(/^Error:\s*/, '') || none

/** The SIMD of WebAssembly (`wasm-feature-detect`'s test module: an `i8x16.splat`); iOS before 16.4 has none. */
function hasSimd(): boolean {
  try {
    return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]))
  } catch {
    return false
  }
}

/** The files in `ocr/` as addresses beside the window's page (`file://…/out/renderer/`, the phone's web view, dev). */
function ocrUrl(name: string): string {
  return new URL(`${OCR_DIR}/${name}`, document.baseURI).href
}

/**
 * The Web Worker Tesseract spawns in `start` (`spawnWorker` – `new Worker(workerPath)`, at once in `createWorker`'s call,
 * before its first wait): kept, so a start that fails ends it (T815) – Tesseract's own promise then never settles and
 * never gives its worker, and each try would leave one more alive (some 100 MB each).
 */
function spawnedBy<T>(start: () => T): { result: T; spawned: Worker | null } {
  const Native = globalThis.Worker
  if (typeof Native !== 'function') return { result: start(), spawned: null }
  let spawned: Worker | null = null
  globalThis.Worker = class extends Native {
    constructor(url: string | URL, options?: WorkerOptions) {
      super(url, options)
      spawned ??= this
    }
  }
  try {
    const result = start()
    return { result, spawned }
  } finally {
    globalThis.Worker = Native
  }
}

function startWorker(): Promise<TessWorker> {
  return new Promise<TessWorker>((resolve, reject) => {
    let started = false
    let spawned: Worker | null = null
    let failed = false
    const fail = (e: unknown) => {
      if (started || failed) return
      failed = true
      // The worker that would not start goes now – the next image starts a new one.
      spawned?.terminate()
      // A worker's file not loaded tells no reason (its `error` event has no message).
      reject(new Error(`${START_FAILED}: ${errorText(e, 'nie wczytano jego plików')}.`))
    }
    const { result: created, spawned: worker } = spawnedBy(() =>
      createWorker('pol', 1, {
        workerPath: ocrUrl(OCR_FILES.worker),
        corePath: ocrUrl(hasSimd() ? OCR_FILES.coreSimd : OCR_FILES.core),
        langPath: ocrUrl('').replace(/\/$/, ''),
        gzip: true,
        // A worker of the file itself – no `blob:` in the CSP.
        workerBlobURL: false,
        // The words come from the app's own file every time: no IndexedDB (nothing read from it, nothing left in it).
        cacheMethod: 'none',
        logger: (m: LoggerMessage) => {
          if (m.status === 'recognizing text') current?.onProgress?.(STEP.started + (1 - STEP.started) * m.progress)
        },
        // A job's failure rejects its promise; without a handler Tesseract throws it again, unhandled, in the page. A
        // failure while starting (the words' file not loaded) settles nothing of Tesseract's own – it is told here; later
        // ones go by the job's promise.
        errorHandler: fail
      })
    )
    spawned = worker
    // Failed already while being created (nothing to end then): end it now.
    if (failed) spawned?.terminate()
    created.then(
      (w) => {
        started = true
        // The worker gone mid-image (out of memory): the image fails instead of waiting for ever.
        ;(w as TessWorker & { worker?: Worker | null }).worker?.addEventListener('error', (e: ErrorEvent) => {
          e.preventDefault()
          current?.fail(new Error(`Rozpoznawanie tekstu przerwane: ${errorText(e.message)}`))
        })
        resolve(w)
      },
      fail
    )
  })
}

function closeLater(): void {
  if (idle) clearTimeout(idle)
  idle = setTimeout(() => void closeWorker(), IDLE_MS)
}

/** Closes the worker now (the next image starts a new one). */
export async function closeWorker(): Promise<void> {
  if (idle) clearTimeout(idle)
  idle = null
  const w = worker
  worker = null
  if (w) await w.then((x) => x.terminate()).catch(() => undefined)
}

/** The image's pixels: decoded by the browser (PNG, JPEG, HEIC where the system reads it), at most `OCR_LIMITS`. */
async function decode(blob: Blob): Promise<Raster> {
  if (blob.size > OCR_LIMITS.bytes) throw new Error(`Obraz jest za duży (${Math.ceil(blob.size / 1024 / 1024)} MB) – najwyżej 25 MB.`)
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(blob)
  } catch {
    throw new Error('Nie udało się odczytać obrazu – wybierz zrzut ekranu w formacie PNG albo JPG.')
  }
  try {
    const { width, height } = bitmap
    if (!width || !height) throw new Error('Obraz jest pusty.')
    if (width > OCR_LIMITS.side || height > OCR_LIMITS.side || width * height > OCR_LIMITS.pixels)
      throw new Error(`Obraz jest za duży (${width} × ${height} px) – najwyżej ${OCR_LIMITS.side} px na bok.`)
    // OffscreenCanvas where it draws (iOS 16.4+); else a canvas of the page.
    const off = typeof OffscreenCanvas === 'undefined' ? null : new OffscreenCanvas(width, height)
    const offCtx = off?.getContext('2d', { willReadFrequently: true }) ?? null
    let ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null = offCtx
    if (!ctx) {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      ctx = canvas.getContext('2d', { willReadFrequently: true })
    }
    if (!ctx) throw new Error('Nie udało się odczytać obrazu – za mało pamięci na jego piksele.')
    ctx.drawImage(bitmap, 0, 0)
    const { data } = ctx.getImageData(0, 0, width, height)
    return { width, height, data }
  } finally {
    bitmap.close()
  }
}

async function recognizeNow(blob: Blob, onProgress?: (p: number) => void): Promise<Recognized> {
  const raster = await decode(blob)
  onProgress?.(STEP.decoded)
  const prepared = prepare(raster)
  onProgress?.(STEP.prepared)
  const input = pgm(prepared.image)
  if (idle) clearTimeout(idle)
  idle = null
  worker ??= startWorker()
  let w: TessWorker
  try {
    w = await worker
  } catch (e) {
    worker = null
    throw e
  }
  onProgress?.(STEP.started)
  let blocks: TessBlock[] | null
  try {
    const result = await new Promise<Awaited<ReturnType<TessWorker['recognize']>>>((resolve, reject) => {
      current = { onProgress, fail: reject }
      // The image's bytes (a PGM): Tesseract reads a Uint8Array as it reads Node's `Buffer` (its subclass) – the phone's build
      // checks this file with Node's types, where `ImageLike` names `Buffer` and not its parent.
      w.recognize(input as Parameters<TessWorker['recognize']>[0], {}, { blocks: true, text: false }).then(resolve, (e: unknown) => reject(new Error(`Rozpoznawanie tekstu nie powiodło się: ${errorText(e)}`)))
    })
    blocks = result.data.blocks as TessBlock[] | null
  } catch (e) {
    current = null
    // A worker that failed an image is not trusted with the next one.
    await closeWorker()
    throw e
  }
  current = null
  closeLater()
  onProgress?.(1)
  return { lines: ocrLines(blocks), strokes: prepared.strokes, width: prepared.image.width, height: prepared.image.height, scale: prepared.scale }
}

/**
 * The text of a screenshot as lines of words with their boxes, the crossed-out lines found before the reading, and the
 * prepared image's size. `onProgress` gets 0–1. Fails with a message for the user (Polish): an image too big or not
 * an image, the recognition that would not start or failed.
 */
export function recognizeImage(blob: Blob, onProgress?: (p: number) => void): Promise<Recognized> {
  const run = queue.then(() => recognizeNow(blob, onProgress))
  queue = run.catch(() => undefined)
  return run
}
