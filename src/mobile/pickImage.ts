/**
 * The choice of a screenshot (1.29.0, T3): the system's photos at once (`FiNative.pickImage` – no permission, no menu of the
 * browser between „Zdjęcia” and „Pliki”); a browser and an older shell – the file field of the page, as before. The image goes
 * nowhere but to the recognition on the phone (D118).
 */
import { fiNative, hasNative, type PickedImage } from './native'

const EXTENSION: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg' }

/** The image chosen, as a file of the page; null – closed without a choice. */
export function pickedFile(r: PickedImage): File | null {
  if (!r.data) return null
  const mime = r.mime && EXTENSION[r.mime] ? r.mime : 'image/png'
  const bytes = Uint8Array.from(atob(r.data), (c) => c.charCodeAt(0))
  return new File([bytes], `${r.name?.trim() || 'Zrzut ekranu'}.${EXTENSION[mime]}`, { type: mime })
}

export const canPickNative = (): boolean => hasNative('pickImage')

/** The choice being made now: a second tap opens nothing over the photos. */
let open: object | null = null

/** The system's photos: the image chosen; null – closed without one, or open already. Rejected – the photo could not be read. */
export async function pickNative(): Promise<File | null> {
  if (open) return null
  const mine = (open = {})
  try {
    return pickedFile(await fiNative().pickImage())
  } finally {
    if (open === mine) open = null
  }
}

/** The image is waited for no more (one of iCloud may take minutes): the photos can be opened again. */
export const forgetPick = (): void => {
  open = null
}
