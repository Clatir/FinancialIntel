/** The axes' words (W1 of the charts 6a, D119): short amounts, the months along the bottom. Pure. */

const MINUS = '−'
const MONTHS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru']

/** One decimal at most, a comma, no „,0”. */
const short = (v: number): string => String(Math.round(v * 10) / 10).replace('.', ',')

/**
 * An axis' amount in grosze, short: „20 tys.”, „1,2 mln”, „0 zł”, „800 zł”, „−2,5 tys.”; hidden amounts (Ctrl+$) – „•••”.
 * Thousands from 1 000 zł, millions from 1 000 000 zł.
 */
export function axisAmount(grosze: number, hidden = false): string {
  if (hidden) return '•••'
  const v = Math.round(grosze) / 100
  if (v === 0) return '0 zł'
  const sign = v < 0 ? MINUS : ''
  const a = Math.abs(v)
  if (a >= 1_000_000) return `${sign}${short(a / 1_000_000)} mln`
  if (a >= 1000) return `${sign}${short(a / 1000)} tys.`
  return `${sign}${Math.round(a)} zł`
}

export interface MonthTick {
  /** The week's index the month starts at (the first drawn week for the first, partial month). */
  index: number
  label: string
  /** Where the text is centred: the week's x, moved inward so that the whole label fits between `left` and `right`. */
  x: number
}

/**
 * The months along a weekly chart: a label at each month's first week, as many as fit `charWidth` px a letter apart with
 * `gap` px between neighbours – the first and the last label whole inside `[left, right]` (never cut), a first partial month
 * that its neighbour would crowd out given way. History longer than a year – with the year („lip 25”).
 */
export function monthTicks(dates: readonly string[], x: (i: number) => number, o: { left: number; right: number; charWidth: number; gap: number }): MonthTick[] {
  if (!dates.length) return []
  const longer = dates.length > 53
  const starts = dates.flatMap((d, i) => (i === 0 || d.slice(0, 7) !== dates[i - 1]!.slice(0, 7) ? [i] : []))
  const cands = starts.map((index) => {
    const d = dates[index]!
    const label = `${MONTHS[Number(d.slice(5, 7)) - 1] ?? ''}${longer ? ` ${d.slice(2, 4)}` : ''}`
    const w = label.length * o.charWidth
    return { index, label, w, x: Math.min(o.right - w / 2, Math.max(o.left + w / 2, x(index))) }
  })
  const apart = (a: (typeof cands)[number], b: (typeof cands)[number]) => b.x - b.w / 2 - (a.x + a.w / 2) >= o.gap
  // The first month is partial when its neighbour is too near: it gives way.
  const from = cands.length > 1 && !apart(cands[0]!, cands[1]!) ? cands.slice(1) : cands
  // Every `stride`-th month counted from the latest one (the months read first) – the least stride that keeps them apart.
  let kept: typeof cands = from.slice(-1)
  for (let stride = 1; stride <= from.length; stride++) {
    const picked = from.filter((_, i) => (from.length - 1 - i) % stride === 0)
    kept = picked
    if (picked.every((c, i) => i === 0 || apart(picked[i - 1]!, c))) break
  }
  return kept.map(({ index, label, x: cx }) => ({ index, label, x: cx }))
}
