/**
 * Import from a screenshot (D118, 1.26.0): the types shared by the image's preparation (`pixels.ts`), the reading of its
 * rows (`layout.ts`) and the window's recognition (`renderer/lib/ocr`). Coordinates are the prepared image's pixels.
 */

/** An image as RGBA bytes (the canvas' `ImageData` without the DOM). */
export interface Raster {
  width: number
  height: number
  data: Uint8ClampedArray
}

/** A word the recognition read, with its box. */
export interface OcrWord {
  text: string
  /** 0–100. */
  confidence: number
  x0: number
  y0: number
  x1: number
  y1: number
}

export interface OcrLine {
  words: OcrWord[]
}

/** A thin horizontal line found in the image (a crossed-out amount) – erased before the recognition. */
export interface Stroke {
  y: number
  x0: number
  x1: number
  thickness: number
}

/** The service the screenshot comes from, as its layout says. */
export type ScreenSource = 'xtb' | 'mbank' | 'inny'

export interface ScreenRow {
  /** RRRR-MM-DD; null when the row shows none (the user fills it in). */
  date: string | null
  /** HH:MM when shown – never saved (an import keeps no hours). */
  time: string | null
  name: string
  /** Grosze, signed; null when no amount could be read. */
  amount: number | null
  /** The bank's category (mBank), a hint only; '' none. */
  category: string
  /** The amount is crossed out (XTB: cancelled, or a released block). */
  cancelled: boolean
  /** What to check: a poorly read amount, date or name. */
  doubt: 'amount' | 'date' | 'name' | null
  /** The row's text as recognized, for the user's check. */
  text: string
}

export interface ScreenRead {
  source: ScreenSource
  rows: ScreenRow[]
}
