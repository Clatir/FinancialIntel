/**
 * A file of the data folder to the recycle bin (a problem file, a conflict's copy) – never deleted for good instead (review
 * M-7, T706). Before, a bin that refused the file made it removed for good while the window said „Plik przeniesiony do
 * Kosza.”; a file the bin takes only a moment later (held by OneDrive or an antivirus) went for good too.
 */
import { promises as fs } from 'node:fs'
import { basename } from 'node:path'

/** The bin tried again after these pauses (ms): a file held for a moment, never a drive without a bin. */
export const TRASH_WAITS: readonly number[] = [250, 750, 1500]

/** The bin did not take the file even after a few tries: the file is still in the folder – the message says so. */
export class TrashRefusedError extends Error {
  constructor(name: string, cause: unknown) {
    super(
      `Nie udało się przenieść pliku ${name} do Kosza – plik został w folderze (dysk bez Kosza albo plik zajęty przez inny program). Spróbuj ponownie za chwilę albo usuń go w Eksploratorze.`,
      { cause }
    )
    this.name = 'TrashRefusedError'
  }
}

/** The file not there any more (removed on another computer, in Explorer); one that cannot be looked at counts as there. */
async function gone(absPath: string): Promise<boolean> {
  try {
    await fs.lstat(absPath)
    return false
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'ENOENT'
  }
}

/**
 * `trashItem` – the system's bin (Electron `shell.trashItem`, which refuses what it cannot move there – a network share, many
 * removable drives, a path too long for the bin). Tried again after `waits`; a file gone meanwhile is nothing to move.
 */
export async function moveToBin(absPath: string, trashItem: (absPath: string) => Promise<void>, waits: readonly number[] = TRASH_WAITS): Promise<void> {
  for (let i = 0; ; i++) {
    try {
      await trashItem(absPath)
      return
    } catch (e) {
      if (await gone(absPath)) return
      if (i >= waits.length) throw new TrashRefusedError(basename(absPath), e)
      await new Promise((resolve) => setTimeout(resolve, waits[i]))
    }
  }
}
