/**
 * The text of an element to the clipboard, within the tap that asked (1.29.0, T2): the selection's own copy first – WebKit does it
 * without a permission and without the page being a „secure” one –, the clipboard's interface where that is refused. False –
 * neither: the element's text can still be held and copied by hand.
 */
export async function copyTextOf(el: HTMLElement): Promise<boolean> {
  const text = el.textContent ?? ''
  const selection = window.getSelection()
  const range = document.createRange()
  range.selectNodeContents(el)
  selection?.removeAllRanges()
  selection?.addRange(range)
  // The bare text, not the element with its look.
  const onCopy = (e: ClipboardEvent) => {
    e.clipboardData?.setData('text/plain', text)
    e.preventDefault()
  }
  document.addEventListener('copy', onCopy, { once: true })
  let copied = false
  try {
    copied = document.execCommand('copy')
  } catch {
    copied = false
  }
  document.removeEventListener('copy', onCopy)
  selection?.removeAllRanges()
  if (copied) return true
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
