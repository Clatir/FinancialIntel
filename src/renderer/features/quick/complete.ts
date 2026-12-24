/** Three letters of a shop complete its name in the field (W2): the shops bought at most first, then the history's names. */
import { fold } from '@shared/fold'

/** Fewer letters typed complete nothing. */
export const COMPLETE_FROM = 3

/**
 * The first of `names` beginning with what is typed (no case, no Polish marks) and where its rest begins – a whole name
 * typed is itself, as it is written, with nothing more to it. null – fewer than three letters, a „#słowo” among them, no
 * such name.
 */
export function completeName(names: readonly string[], typed: string): { name: string; from: number } | null {
  const text = fold(typed.trimStart())
  if (text.replace(/[^\p{L}\p{N}]/gu, '').length < COMPLETE_FROM || typed.includes('#')) return null
  const whole = names.find((n) => fold(n.trim()) === text)
  if (whole) return { name: whole.trim(), from: whole.trim().length }
  // „Lidl ” – a name with a space behind it: more of another one, or its own „#słowo”, is coming.
  if (names.some((n) => fold(n.trim()) === text.trim())) return null
  for (const n of names) {
    const name = n.trim()
    if (!fold(name).startsWith(text)) continue
    let from = 1
    while (from < name.length && fold(name.slice(0, from)).length < text.length) from++
    return from < name.length ? { name, from } : null
  }
  return null
}
