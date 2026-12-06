/**
 * The phone's tables (X-8, T699): a table is a strip of its own that scrolls sideways (`phone.css`, T580) – the edge with
 * more of it is marked (`data-more` = `left` / `right` / `left right`, drawn in `phone.css`), and a table whose months run
 * left to right (`data-scroll-end`) opens at the newest one, stays there until a finger moves it away and comes back to it
 * when its months change (3 → 12 months). One watcher for the whole window, as the finger's rules (`html[data-phone]`).
 */

/** The sides of a strip with more of it: its scroll position, its whole width and the width shown. */
export function edgesOf(left: number, whole: number, shown: number): string {
  const sides: string[] = []
  if (left > 1) sides.push('left')
  if (whole - shown - left > 1) sides.push('right')
  return sides.join(' ')
}

interface Seen {
  /** Kept at the newest column (the end) – a table of months not moved away by a finger. */
  pinned: boolean
  /** Its columns when last seen: other months – the newest one again. */
  columns: number
}

const columnsOf = (el: HTMLElement): number => el.querySelector('tr')?.children.length ?? 0

const TABLES = 'main table'

export function installTableEdges(doc: Document = document): () => void {
  const seen = new WeakMap<HTMLElement, Seen>()

  const mark = (el: HTMLElement) => {
    const more = edgesOf(el.scrollLeft, el.scrollWidth, el.clientWidth)
    if ((el.getAttribute('data-more') ?? '') !== more) {
      if (more) el.setAttribute('data-more', more)
      else el.removeAttribute('data-more')
    }
    // The sticky first column's width: where the left edge's sign starts (`phone.css`).
    const first = el.querySelector<HTMLElement>('tr > :first-child')
    const width = `${first ? Math.round(first.getBoundingClientRect().width) : 0}px`
    if (el.style.getPropertyValue('--first-col') !== width) el.style.setProperty('--first-col', width)
  }

  const onScroll = (e: Event) => {
    const el = e.currentTarget as HTMLElement
    const s = seen.get(el)
    if (s && el.hasAttribute('data-scroll-end')) s.pinned = el.scrollWidth - el.clientWidth - el.scrollLeft <= 1
    mark(el)
  }

  const scan = () => {
    for (const el of doc.querySelectorAll<HTMLElement>(TABLES)) {
      const columns = columnsOf(el)
      let s = seen.get(el)
      if (!s) {
        s = { pinned: el.hasAttribute('data-scroll-end'), columns }
        seen.set(el, s)
        el.addEventListener('scroll', onScroll, { passive: true })
      } else if (s.columns !== columns) {
        s.columns = columns
        s.pinned = el.hasAttribute('data-scroll-end')
      }
      if (s.pinned && el.scrollWidth - el.clientWidth - el.scrollLeft > 1) el.scrollLeft = el.scrollWidth
      mark(el)
    }
  }

  let frame = 0
  const later = () => {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      scan()
    })
  }
  const watch = new MutationObserver(later)
  watch.observe(doc.body, { childList: true, subtree: true, characterData: true })
  const view = doc.defaultView
  view?.addEventListener('resize', later)
  later()
  return () => {
    watch.disconnect()
    view?.removeEventListener('resize', later)
    if (frame) cancelAnimationFrame(frame)
  }
}
