/**
 * Import from a screenshot (D118, 1.26.0) – the image prepared for the recognition (`screen/pixels.ts`, T779–T781):
 * grey ink on white (a dark background turned over), a crossed-out amount's thin line found and erased before the
 * recognition (a filled icon or a line across the list is none), the image enlarged to text of about 35 px.
 * Synthetic images only: „words” drawn as glyph strokes (2 px bars, 3 px apart).
 */
import { describe, expect, it } from 'vitest'
import { prepare } from '@shared/import/screen/pixels'
import type { Raster } from '@shared/import/screen/types'

type Rgb = [number, number, number]

function canvas(width: number, height: number, bg: number | Rgb): Raster {
  const [r, g, b] = typeof bg === 'number' ? [bg, bg, bg] : bg
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i++) data.set([r, g, b, 255], i * 4)
  return { width, height, data }
}

/** A rectangle [x0, x1) × [y0, y1). */
function rect(img: Raster, x0: number, y0: number, x1: number, y1: number, color: number | Rgb): void {
  const [r, g, b] = typeof color === 'number' ? [color, color, color] : color
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) img.data.set([r, g, b, 255], (y * img.width + x) * 4)
}

/** A word `width` px long and `h` px tall: vertical bars 2 px wide, 3 px apart (the ink of letters, never a line). */
function word(img: Raster, x: number, y: number, width: number, h: number, color: number | Rgb): void {
  for (let bx = x; bx + 2 <= x + width; bx += 5) rect(img, bx, y, bx + 2, y + h, color)
}

/** The grey of the prepared image at a pixel of the original (`scale` – the prepared one's), its centre. */
const greyAt = (img: Raster, scale: number, x: number, y: number): number => {
  const X = Math.min(img.width - 1, Math.max(0, Math.floor((x + 0.5) * scale)))
  const Y = Math.min(img.height - 1, Math.max(0, Math.floor((y + 0.5) * scale)))
  return img.data[(Y * img.width + X) * 4]!
}

/** A list of four rows of words 12 px tall (the text height every case below shares). */
function list(bg: number | Rgb, ink: number | Rgb): Raster {
  const img = canvas(400, 200, bg)
  word(img, 20, 20, 60, 12, ink)
  word(img, 95, 20, 40, 12, ink)
  word(img, 20, 60, 50, 12, ink)
  word(img, 85, 60, 70, 12, ink)
  word(img, 20, 100, 45, 12, ink)
  word(img, 20, 140, 55, 12, ink)
  return img
}

describe('screen/pixels – obraz do rozpoznania (T779–T781)', () => {
  it('jasne tło: szary obraz, tekst czarny, tło białe; tekst 12 px powiększony do ok. 35 px; bez kresek', () => {
    const out = prepare(list(255, 0))
    expect(out.strokes).toEqual([])
    expect(out.scale).toBeCloseTo(35 / 12, 2)
    expect(out.image.width).toBe(Math.floor(400 * out.scale))
    expect(out.image.height).toBe(Math.floor(200 * out.scale))
    expect(out.image.data.length).toBe(out.image.width * out.image.height * 4)
    // Grey: the same in every channel, opaque.
    const p = (Math.floor(25 * out.scale) * out.image.width + Math.floor(21 * out.scale)) * 4
    expect([out.image.data[p + 1], out.image.data[p + 2], out.image.data[p + 3]]).toEqual([out.image.data[p], out.image.data[p], 255])
    expect(greyAt(out.image, out.scale, 21, 25)).toBeLessThan(20)
    expect(greyAt(out.image, out.scale, 300, 180)).toBeGreaterThan(245)
    // The text's height in the prepared image: 30–40 px.
    const x = Math.floor(21 * out.scale)
    let rows = 0
    for (let y = 0; y < Math.floor(40 * out.scale); y++) if (out.image.data[(y * out.image.width + x) * 4]! < 128) rows++
    expect(rows).toBeGreaterThanOrEqual(30)
    expect(rows).toBeLessThanOrEqual(40)
  })

  it('ciemne tło (XTB) odwrócone: jasny tekst czarny na białym, także kolorowy', () => {
    const img = list(30, 230)
    word(img, 200, 100, 60, 12, [220, 60, 60])
    const out = prepare(img)
    expect(greyAt(out.image, out.scale, 300, 180)).toBeGreaterThan(245)
    expect(greyAt(out.image, out.scale, 21, 25)).toBeLessThan(20)
    // Red on dark: |jasność − tło| ≈ 74 → grey ink.
    const red = greyAt(out.image, out.scale, 201, 105)
    expect(red).toBeGreaterThan(40)
    expect(red).toBeLessThan(140)
    expect(out.strokes).toEqual([])
  })

  it('kreska 1 px przez kwotę: znaleziona we współrzędnych obrazu po powiększeniu i wymazana, litery pod nią zostają', () => {
    const img = list(30, 230)
    // The amount („-24.99 PLN”) and its line through the middle, a bit wider than it.
    word(img, 200, 60, 60, 12, 230)
    rect(img, 195, 66, 265, 67, 230)
    const out = prepare(img)
    const s = out.scale
    expect(out.strokes).toEqual([{ y: Math.round(66 * s), x0: Math.round(195 * s), x1: Math.round(265 * s), thickness: Math.max(1, Math.round(s)) }])
    // Erased: between the bars and beside the word – white; the bars across it – ink still.
    expect(greyAt(out.image, s, 203, 66)).toBeGreaterThan(230)
    expect(greyAt(out.image, s, 196, 66)).toBeGreaterThan(230)
    expect(greyAt(out.image, s, 263, 66)).toBeGreaterThan(230)
    expect(greyAt(out.image, s, 200, 66)).toBeLessThan(60)
  })

  it('kreska do 3 px grubości jest kreską; 4 px, krótsza niż 1,5 × wysokość tekstu – nie (i zostaje w obrazie)', () => {
    const three = list(255, 0)
    word(three, 200, 60, 60, 12, 0)
    rect(three, 195, 65, 265, 68, 0)
    const a = prepare(three)
    expect(a.strokes).toHaveLength(1)
    expect(a.strokes[0]!.thickness).toBe(Math.round(3 * a.scale))
    expect(a.strokes[0]!.y).toBe(Math.round(65 * a.scale))

    const four = list(255, 0)
    word(four, 200, 60, 60, 12, 0)
    rect(four, 195, 65, 265, 69, 0)
    const b = prepare(four)
    expect(b.strokes).toEqual([])
    expect(greyAt(b.image, b.scale, 203, 66)).toBeLessThan(60)

    // Through dense ink (2 px bars 1 px apart – two thirds inked above and below it): no stroke, left as it is.
    const dense = list(255, 0)
    for (let bx = 200; bx < 260; bx += 3) rect(dense, bx, 60, bx + 2, 72, 0)
    rect(dense, 195, 66, 265, 67, 0)
    const d = prepare(dense)
    expect(d.strokes).toEqual([])
    expect(greyAt(d.image, d.scale, 196, 66)).toBeLessThan(60)

    // 15 px < 1,5 × 12 px.
    const short = list(255, 0)
    rect(short, 250, 120, 265, 121, 0)
    const c = prepare(short)
    expect(c.strokes).toEqual([])
    expect(greyAt(c.image, c.scale, 257, 120)).toBeLessThan(60)
  })

  it('wypełniona ikona 26 × 26 px nie jest kreską (ciągi w wielu kolejnych wierszach) i zostaje w obrazie', () => {
    const img = list(30, 230)
    rect(img, 300, 40, 326, 66, [90, 160, 240])
    const out = prepare(img)
    expect(out.strokes).toEqual([])
    expect(greyAt(out.image, out.scale, 313, 53)).toBeLessThan(60)
  })

  it('linia przez ≥ 40 % szerokości (oddziela wiersze listy) nie jest kreską, ale znika z obrazu; krótsza bez tekstu – ani kreska, ani wymazana (T794)', () => {
    const img = list(255, 0)
    rect(img, 0, 170, 400, 171, 0)
    rect(img, 0, 185, 150, 186, 0)
    const out = prepare(img)
    expect(out.strokes).toEqual([])
    expect(greyAt(out.image, out.scale, 200, 170)).toBeGreaterThan(230)
    expect(greyAt(out.image, out.scale, 100, 185)).toBeLessThan(60)
  })

  it('brzeg ikony (obrys karty – tusz pod nim tylko na końcach) i podkreślenie nie są kreskami i zostają w obrazie (T794)', () => {
    const card = list(255, 0)
    rect(card, 300, 40, 330, 41, 0)
    rect(card, 300, 40, 301, 60, 0)
    rect(card, 329, 40, 330, 60, 0)
    rect(card, 300, 59, 330, 60, 0)
    const a = prepare(card)
    expect(a.strokes).toEqual([])
    expect(greyAt(a.image, a.scale, 315, 40)).toBeLessThan(60)

    const under = list(255, 0)
    word(under, 200, 60, 60, 12, 0)
    rect(under, 198, 74, 262, 75, 0)
    const b = prepare(under)
    expect(b.strokes).toEqual([])
  })

  it('pionowa linia przez cały obraz (pasek przewijania, ramka) nie zmienia wysokości tekstu ani kresek', () => {
    const img = list(30, 230)
    word(img, 200, 60, 60, 12, 230)
    rect(img, 195, 66, 265, 67, 230)
    rect(img, 390, 0, 396, 200, 120)
    rect(img, 170, 0, 171, 200, 230)
    const out = prepare(img)
    expect(out.scale).toBeCloseTo(35 / 12, 2)
    expect(out.strokes).toHaveLength(1)
    expect(greyAt(out.image, out.scale, 393, 100)).toBeLessThan(60)
  })

  it('powiększenie 1…4, wynik najwyżej 16 Mpx; obraz bez tekstu – zapasowa wysokość 20 px', () => {
    // Text of 10 px wants ×3,5 – a 2000 × 2000 px image may grow to 16 Mpx only (×2).
    const big = canvas(2000, 2000, 255)
    for (let y = 20; y < 1980; y += 40) word(big, 20, y, 120, 10, 0)
    const out = prepare(big)
    expect(out.scale).toBeCloseTo(2, 5)
    expect(out.image.width * out.image.height).toBeLessThanOrEqual(16_000_000)
    // Large text: never made smaller (×1).
    const large = canvas(300, 200, 255)
    word(large, 10, 10, 200, 60, 0)
    word(large, 10, 100, 150, 60, 0)
    expect(prepare(large).scale).toBe(1)
    const blank = prepare(canvas(100, 50, 255))
    expect(blank.scale).toBeCloseTo(35 / 20, 5)
    expect(blank.strokes).toEqual([])
  })
})
