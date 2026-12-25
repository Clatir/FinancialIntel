/** „Więcej pól” of the quick entry: open or not as left on this device. */
const KEY = 'fi.quick.more'

export function storedMore(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function storeMore(open: boolean): void {
  try {
    localStorage.setItem(KEY, open ? '1' : '0')
  } catch {
    /* storage unavailable: the choice lives for the session */
  }
}
