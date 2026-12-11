/**
 * A screenshot prepared for the recognition (D118, 1.26.0): Tesseract reads small light text on a dark list poorly
 * („Goose” for „Google”, „-26500PLN”) – so the image becomes grey ink on white, a crossed-out amount's thin line is
 * found (`Stroke` – the row's amount cancelled, `layout.ts`) and erased, and the image is enlarged until its text is
 * about 35 px tall. Pure TS on RGBA bytes (no DOM): the window gives its canvas' pixels, the tests synthetic ones.
 *
 * T779 – ink: the background is the median brightness (0.299 R + 0.587 G + 0.114 B); a pixel's ink = |brightness −
 * background| / 110 (capped at 1) – any colour on any background, a dark one turned over (white = no ink).
 * T780 – a stroke: in a row of pixels a run of ink > 0.5 at least 1.5 × the text's height long (the median height of
 * the blocks of ink – words, without a scrollbar's or a border's long vertical runs; 20 px when none), at most 3 rows thick, the 2 rows above and below it mostly without ink
 * (a filled icon has runs in many rows, a letter's bar is short), shorter than 40 % of the image's width – a line across
 * the list is no stroke, but it is erased too. Erased before the enlargement; a glyph's stroke crossing it stays (ink
 * above and below).
 * T781 – the enlargement: bilinear, ×(35 px ÷ the text's height) within 1…4, the result at most 16 Mpx (a bigger
 * screenshot is made smaller rather than given to the recognition whole – its memory in WebAssembly is limited). The
 * strokes are given in the prepared image's coordinates (`y` – the top row, `x1` – exclusive).
 */
import type { Raster, Stroke } from './types'

/** |brightness − background| of full ink (T779). */
const INK_SPAN = 110
/** Ink > 0.5 (of 255). */
const INKED = 128
/** The text's height the enlargement aims at (30–40 px reads best). */
const TARGET_TEXT = 35
/** The text's height when no block of ink tells it. */
const FALLBACK_TEXT = 20
const MAX_SCALE = 4
const MAX_PIXELS = 16_000_000
/** The thickest line taken for a stroke (rows). */
const MAX_THICKNESS = 3
/** A line this share of the image's width or more separates rows of a list – no stroke. */
const WIDE = 0.4
/** A vertical run of ink this long is no letter (a scrollbar, a border): at least 80 px, 1/12 of the image's height. */
const TALL = 80

export interface Prepared {
  /** Grey ink on white (RGBA, R = G = B), `scale` times the screenshot. */
  image: Raster
  /** The strokes found (and erased), in `image`'s coordinates. */
  strokes: Stroke[]
  scale: number
}

/** The median of a histogram of `n` values. */
function median(hist: Uint32Array, n: number): number {
  const half = n / 2
  let seen = 0
  for (let v = 0; v < hist.length; v++) {
    seen += hist[v]!
    if (seen >= half) return v
  }
  return 0
}

/** The ink of each pixel (0–255) on the screenshot's background (T779). */
function inkOf(r: Raster): Uint8Array {
  const n = r.width * r.height
  const lum = new Uint8Array(n)
  const hist = new Uint32Array(256)
  const d = r.data
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    // A transparent pixel over white (a cut-out picture): what a viewer shows.
    const a = d[p + 3]! / 255
    const v = Math.round((0.299 * d[p]! + 0.587 * d[p + 1]! + 0.114 * d[p + 2]!) * a + 255 * (1 - a))
    lum[i] = v
    hist[v]!++
  }
  const bg = median(hist, n)
  const ink = new Uint8Array(n)
  for (let i = 0; i < n; i++) ink[i] = Math.min(255, Math.round((Math.abs(lum[i]! - bg) * 255) / INK_SPAN))
  return ink
}

/**
 * The ink that may be text (1) – ink > 0.5 without the long vertical runs of a scrollbar, a border or a column's line:
 * in every row, they would join all the bands of text into one.
 */
function textMask(ink: Uint8Array, w: number, h: number): Uint8Array {
  const mask = new Uint8Array(w * h)
  for (let i = 0; i < mask.length; i++) mask[i] = ink[i]! >= INKED ? 1 : 0
  const tall = Math.max(TALL, Math.round(h / 12))
  for (let x = 0; x < w; x++)
    for (let y = 0; y < h; y++) {
      if (!mask[y * w + x]) continue
      const top = y
      while (y + 1 < h && mask[(y + 1) * w + x]) y++
      if (y - top + 1 > tall) for (let yy = top; yy <= y; yy++) mask[yy * w + x] = 0
    }
  return mask
}

/**
 * The text's height (T780): the median height of the blocks of ink – the bands of rows with text's ink (`textMask`; a
 * line across the image no band's), each cut into blocks where no ink is for a third of the band's height (words; an icon
 * its own block). Blocks under 3 px (dots, a minus, a line) tell nothing.
 */
export function textHeight(ink: Uint8Array, w: number, h: number): number {
  const mask = textMask(ink, w, h)
  const counts = new Uint32Array(h)
  for (let y = 0; y < h; y++) {
    let c = 0
    for (let x = 0, i = y * w; x < w; x++, i++) c += mask[i]!
    counts[y] = c
  }
  const heights: number[] = []
  const wide = w * WIDE
  const inked = (y: number) => counts[y]! > 0 && counts[y]! < wide
  const column = new Uint8Array(w)
  for (let y = 0; y < h; y++) {
    if (!inked(y)) continue
    const top = y
    while (y + 1 < h && inked(y + 1)) y++
    const bottom = y
    const band = bottom - top + 1
    column.fill(0)
    for (let yy = top; yy <= bottom; yy++) for (let x = 0, i = yy * w; x < w; x++, i++) if (mask[i]) column[x] = 1
    const gap = Math.max(3, Math.ceil(band * 0.3))
    for (let x = 0; x < w; x++) {
      if (!column[x]) continue
      const start = x
      let end = x
      let empty = 0
      for (x++; x < w; x++) {
        if (column[x]) {
          end = x
          empty = 0
        } else if (++empty >= gap) break
      }
      x = end
      if (end - start + 1 < 2) continue
      // The block's rows cut where no ink is in its columns: two lines of text below each other (a name over its date)
      // are two heights, not one.
      let first = -1
      for (let yy = top; yy <= bottom + 1; yy++) {
        let any = false
        if (yy <= bottom)
          for (let xx = start, i = yy * w + start; xx <= end; xx++, i++)
            if (mask[i]) {
              any = true
              break
            }
        if (any && first < 0) first = yy
        else if (!any && first >= 0) {
          if (yy - first >= 3) heights.push(yy - first)
          first = -1
        }
      }
    }
  }
  if (!heights.length) return FALLBACK_TEXT
  heights.sort((a, b) => a - b)
  return heights[Math.floor(heights.length / 2)]!
}

/** Lines found in the screenshot's own pixels (rows `y0`–`y1`, columns [`x0`, `x1`)) – strokes and lines across it. */
interface Line {
  y0: number
  y1: number
  x0: number
  x1: number
  stroke: boolean
}

/** The thin lines (T780): strokes, and lines across the list (`stroke` false) – both erased. */
function findLines(ink: Uint8Array, w: number, h: number, text: number): Line[] {
  const minRun = Math.max(8, Math.ceil(1.5 * text))
  /** Runs of rows below each other; `last` – the runs of its last row, `now` – of the row read now. */
  type Group = { y0: number; y1: number; x0: number; x1: number; last: Array<[number, number]>; now: Array<[number, number]> }
  const out: Line[] = []
  let open: Group[] = []
  const share = (y: number, x0: number, x1: number) => {
    if (y < 0 || y >= h) return 0
    let c = 0
    for (let x = x0, i = y * w + x0; x < x1; x++, i++) if (ink[i]! >= INKED) c++
    return c
  }
  const close = (g: Group) => {
    if (g.y1 - g.y0 + 1 > MAX_THICKNESS) return
    const len = g.x1 - g.x0
    if (len >= w * WIDE) {
      out.push({ y0: g.y0, y1: g.y1, x0: g.x0, x1: g.x1, stroke: false })
      return
    }
    // Mostly no ink in the 2 rows above and below it (at the image's edge – none there).
    const above = share(g.y0 - 1, g.x0, g.x1) + share(g.y0 - 2, g.x0, g.x1)
    const below = share(g.y1 + 1, g.x0, g.x1) + share(g.y1 + 2, g.x0, g.x1)
    // A stroke crosses text (T794): a glyph's ink above and below it in a quarter of its columns at least – an icon's
    // edge (ink on one side only, at its ends), an underline (above only) is none, and is not erased (half an icon left
    // reads as „|”).
    if (above > len || below > len) return
    const reach = Math.max(3, Math.round(text * 0.6))
    let crossed = 0
    for (let x = g.x0; x < g.x1; x++) {
      let up = false
      let down = false
      for (let y = Math.max(0, g.y0 - reach); y < g.y0 - 1 && !up; y++) up = ink[y * w + x]! >= INKED
      for (let y = g.y1 + 2; y <= Math.min(h - 1, g.y1 + reach) && !down; y++) down = ink[y * w + x]! >= INKED
      if (up && down) crossed++
    }
    if (crossed * 4 >= len) out.push({ y0: g.y0, y1: g.y1, x0: g.x0, x1: g.x1, stroke: true })
  }
  for (let y = 0; y <= h; y++) {
    const runs: Array<[number, number]> = []
    if (y < h)
      for (let x = 0, i = y * w; x < w; ) {
        if (ink[i]! < INKED) {
          x++
          i++
          continue
        }
        const start = x
        while (x < w && ink[i]! >= INKED) {
          x++
          i++
        }
        if (x - start >= minRun) runs.push([start, x])
      }
    const next: Group[] = []
    for (const [a, b] of runs) {
      // The same line one row lower: overlapping a run of the row above by half the shorter of them at least.
      const g = open.find((o) => o.last.some(([c, d]) => Math.min(b, d) - Math.max(a, c) >= Math.min(b - a, d - c) / 2))
      if (g) {
        g.y1 = y
        g.x0 = Math.min(g.x0, a)
        g.x1 = Math.max(g.x1, b)
        g.now.push([a, b])
      } else next.push({ y0: y, y1: y, x0: a, x1: b, last: [], now: [[a, b]] })
    }
    for (const g of open) if (g.now.length) next.push(g)
    else close(g)
    for (const g of next) {
      g.last = g.now
      g.now = []
    }
    open = next
  }
  return out
}

/**
 * The lines erased from the ink: their rows without ink, but where a glyph crosses one (ink right above and below it)
 * – its stroke kept; the faint rows next to it (the line's anti-aliasing) cleared.
 */
function erase(ink: Uint8Array, w: number, h: number, lines: readonly Line[]): void {
  for (const l of lines)
    for (let x = l.x0; x < l.x1; x++) {
      const a = l.y0 > 0 ? ink[(l.y0 - 1) * w + x]! : 0
      const b = l.y1 + 1 < h ? ink[(l.y1 + 1) * w + x]! : 0
      const keep = a >= INKED && b >= INKED ? Math.min(a, b) : 0
      for (let y = l.y0; y <= l.y1; y++) ink[y * w + x] = keep
      if (l.y0 > 0 && a < INKED) ink[(l.y0 - 1) * w + x] = 0
      if (l.y1 + 1 < h && b < INKED) ink[(l.y1 + 1) * w + x] = 0
    }
}

/** The scale (T781): ×(35 ÷ the text's height) within 1…4, at most 16 Mpx. */
export function scaleFor(width: number, height: number, text: number): number {
  const wanted = Math.min(MAX_SCALE, Math.max(1, TARGET_TEXT / text))
  return Math.min(wanted, Math.sqrt(MAX_PIXELS / Math.max(1, width * height)))
}

/** The grey image (255 − ink) enlarged bilinearly by `s` (T781), as RGBA. */
function enlarge(ink: Uint8Array, w: number, h: number, s: number): Raster {
  const W = Math.max(1, Math.floor(w * s))
  const H = Math.max(1, Math.floor(h * s))
  const data = new Uint8ClampedArray(W * H * 4)
  // Where each column and row of the result samples the screenshot (pixel centres).
  const xs0 = new Int32Array(W)
  const xs1 = new Int32Array(W)
  const fx = new Float32Array(W)
  for (let X = 0; X < W; X++) {
    const sx = Math.min(w - 1, Math.max(0, (X + 0.5) / s - 0.5))
    xs0[X] = Math.floor(sx)
    xs1[X] = Math.min(w - 1, xs0[X]! + 1)
    fx[X] = sx - xs0[X]!
  }
  for (let Y = 0; Y < H; Y++) {
    const sy = Math.min(h - 1, Math.max(0, (Y + 0.5) / s - 0.5))
    const y0 = Math.floor(sy)
    const y1 = Math.min(h - 1, y0 + 1)
    const fy = sy - y0
    const r0 = y0 * w
    const r1 = y1 * w
    for (let X = 0, p = Y * W * 4; X < W; X++, p += 4) {
      const a = xs0[X]!
      const b = xs1[X]!
      const f = fx[X]!
      const top = ink[r0 + a]! + (ink[r0 + b]! - ink[r0 + a]!) * f
      const bottom = ink[r1 + a]! + (ink[r1 + b]! - ink[r1 + a]!) * f
      const v = 255 - Math.round(top + (bottom - top) * fy)
      data[p] = v
      data[p + 1] = v
      data[p + 2] = v
      data[p + 3] = 255
    }
  }
  return { width: W, height: H, data }
}

/** The screenshot prepared for the recognition (T779–T781). */
export function prepare(r: Raster): Prepared {
  const w = r.width
  const h = r.height
  const ink = inkOf(r)
  const text = textHeight(ink, w, h)
  const lines = findLines(ink, w, h, text)
  erase(ink, w, h, lines)
  const scale = scaleFor(w, h, text)
  const strokes = lines
    .filter((l) => l.stroke)
    .map((l): Stroke => ({ y: Math.round(l.y0 * scale), x0: Math.round(l.x0 * scale), x1: Math.round(l.x1 * scale), thickness: Math.max(1, Math.round((l.y1 - l.y0 + 1) * scale)) }))
  return { image: enlarge(ink, w, h, scale), strokes, scale }
}
