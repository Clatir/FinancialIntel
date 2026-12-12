import { useLayoutEffect, useState, type RefObject } from 'react'

export interface ChartSize {
  width: number
  height: number
}

/**
 * The size of the element a chart is drawn in, in px, kept by a `ResizeObserver` (W1 of the charts 6a, D119): an SVG with
 * this width and height, never a `viewBox` that scales its words. 0 × 0 until the first measure.
 */
export function useChartSize(ref: RefObject<HTMLElement | null>): ChartSize {
  const [size, setSize] = useState<ChartSize>({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const read = () => {
      const width = Math.round(el.clientWidth)
      const height = Math.round(el.clientHeight)
      setSize((s) => (s.width === width && s.height === height ? s : { width, height }))
    }
    read()
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])
  return size
}

/** Only the width of `useChartSize` – a chart of a set height. */
export function useChartWidth(ref: RefObject<HTMLElement | null>): number {
  return useChartSize(ref).width
}
