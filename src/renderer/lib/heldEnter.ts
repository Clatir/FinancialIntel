/**
 * An Enter held down acts once. The keyboard repeats it, and a button that moves the focus on (the next shop of the import,
 * then „Importuj”; „Cofnij” of the last entry) would be pressed again and again – decisions nobody has looked at. One guard for
 * the whole window (T1085); a text area keeps its lines. Returns how to take it off.
 */
export function installHeldEnter(page: EventTarget = window): () => void {
  const onKey = (e: Event) => {
    const { key, repeat } = e as KeyboardEvent
    if (key !== 'Enter' || !repeat || (e.target as Partial<Element> | null)?.tagName === 'TEXTAREA') return
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  page.addEventListener('keydown', onKey, { capture: true })
  return () => page.removeEventListener('keydown', onKey, { capture: true })
}
