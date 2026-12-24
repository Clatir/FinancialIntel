/**
 * An export from any screen (O4, D167): saved without a dialog in the folder remembered on this computer (main:
 * `export/saveExport.ts`), said in a toast with „Otwórz” and „Pokaż w folderze”. The phone gives the file to iOS's sharing
 * and answers null – nothing to say.
 */
import { toast } from '../store/ui'
import { api, errorMessage } from './api'

/** A second click meant for the first file: no other copy „ (2)” of it. */
const AGAIN_MS = 700
const busy = new Set<string>()

const show = (path: string) => () => void api.showPath(path).catch((e: unknown) => toast(errorMessage(e), 'error'))
const open = (path: string) => () => void api.openSaved(path).catch((e: unknown) => toast(errorMessage(e), 'error', 8000))

/**
 * Run an export's `save` and say where its file is (`text` – „Zapisano 12 operacji”). `key` – what is saved (with its period):
 * the same one is not started again while it goes on. `opens: false` – a ZIP: only „Pokaż w folderze”.
 */
export async function runExport(key: string, save: () => Promise<string | null>, { text = 'Zapisano', opens = true }: { text?: string; opens?: boolean } = {}): Promise<void> {
  if (busy.has(key)) return
  busy.add(key)
  try {
    const path = await save()
    if (!path) return
    const inFolder = { label: 'Pokaż w folderze', run: show(path) }
    toast(`${text}: ${path}`, 'success', 8000, opens ? { label: 'Otwórz', run: open(path) } : inFolder, opens ? inFolder : undefined)
  } catch (e) {
    toast(`Nie udało się zapisać: ${errorMessage(e)}`, 'error', 8000)
  } finally {
    setTimeout(() => busy.delete(key), AGAIN_MS)
  }
}
