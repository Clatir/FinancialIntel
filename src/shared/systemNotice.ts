/**
 * The system notifications as the main process shows them (SY.16, T900–T901): its own ones – „Kopie zapasowe nie
 * powstają”, „Aktualizacja czeka” – keep the quiet hours as the window's do (`notify.ts` – the window asks only outside
 * them, so its channel `notify` shows at once), and every notification's text keeps within the limits, cut at a word.
 * Pure: the main process keeps the waiting ones and asks again every minute while any waits, and when the computer
 * wakes up.
 */
import { inClockWindow } from './calc/dates'
import type { Orders } from './schema/budget'

export type QuietHours = Orders['quietHours']

/** The quiet hours with no folder open (or its fi.json not read yet) – the schema's default (`ordersSchema`). */
export const DEFAULT_QUIET_HOURS: QuietHours = { from: '23:00', to: '05:00' }

/** A notification of the main process; `tag` – what its click opens (the window's `openTag`), one waiting per tag. */
export interface SystemNotice {
  title: string
  body: string
  tag: string
  silent: boolean
}

/**
 * What the main process shows now of its own notifications (SY.16), `time` – Warsaw 'HH:MM': within the quiet hours
 * nothing – the new one waits with those already waiting, one per tag (the newest text: the older one of its tag is no
 * news any more); outside them every one waiting comes, the new one with them, and nothing waits. The answer's `held` is
 * a new map – the one given is never changed.
 */
export function releaseNotices(held: ReadonlyMap<string, SystemNotice>, time: string, quiet: QuietHours, fresh?: SystemNotice): { show: SystemNotice[]; held: Map<string, SystemNotice> } {
  const waiting = new Map(held)
  if (fresh) {
    // The newest of a tag goes last: the order they came in.
    waiting.delete(fresh.tag)
    waiting.set(fresh.tag, fresh)
  }
  if (inClockWindow(time, quiet.from, quiet.to)) return { show: [], held: waiting }
  return { show: [...waiting.values()], held: new Map() }
}

/** The limits of a notification's text (the system cuts a longer one wherever it falls). */
export const NOTICE_TITLE_MAX = 120
export const NOTICE_BODY_MAX = 500

/** Left at the end of a cut text before its „…”: spaces and the punctuation between words. */
const CUT_TAIL = /[\s.,;:–—-]+$/u

/**
 * A notification's text within `max` characters (T901), „…” included: cut between words – the start's bundle of 26
 * notices broke off in the middle of one. One word longer than half the limit (a path) is cut inside it.
 */
export function clipText(text: string, max: number): string {
  if (text.length <= max) return text
  const room = text.slice(0, max - 1)
  // The room ends between words when the next character is a space; else it goes back to its last space.
  const space = /\s/u.test(text.charAt(max - 1)) ? room.length : room.search(/\s\S*$/u)
  let cut = (space >= max / 2 ? room.slice(0, space) : room).replace(CUT_TAIL, '')
  // Never half of a character outside the BMP (an emoji's pair).
  if (/[\uD800-\uDBFF]$/u.test(cut)) cut = cut.slice(0, -1)
  return `${cut}…`
}

/**
 * Does the click of a notice bring the computer's main window up? The evening reminder's (`eveningTag`) opens the quick entry
 * alone, as its shortcut does (1.29.0, T2) – only with a folder open to write to: without one the window says why.
 */
export const noticeShowsWindow = (tag: string, folderOpen: boolean): boolean => !folderOpen || !/^evening(:\d{4}-\d{2}-\d{2})?$/.test(tag)
