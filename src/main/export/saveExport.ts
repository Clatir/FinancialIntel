/**
 * Where an export goes (D167, O4): the folder remembered on this computer – no system dialog; the first time, „Zapisz
 * jako…”, and a folder that is gone or refuses the file – the dialog, whose folder is remembered from then on. A file
 * already there is never written over: the new one gets „ (2)”, „ (3)”… The dialog and the config come from outside – the
 * rules are tested without Electron.
 */
import { promises as fs } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { writeFileAtomic } from '../datastore/atomic'

export interface ExportFilter {
  name: string
  extensions: string[]
}

export interface ExportRequest {
  /** The file's name offered (`operacje.csv`) – a path in it is dropped. */
  name: string
  filter: ExportFilter
  /** Counted once and only when there is somewhere to write it (a cancelled dialog prints no PDF). */
  content: () => Promise<string | Uint8Array> | string | Uint8Array
  /** „Zapisz jako…”: the dialog, even with a folder remembered. */
  as?: boolean
}

export interface ExportPlace {
  /** The folder remembered on this computer; null – none yet. */
  remembered: () => string | null
  remember: (dir: string) => Promise<void>
  /** A folder files may go to by themselves: not in the data folder nor in ICT Trade Journal's. */
  allowed: (dir: string) => Promise<boolean>
  /** The system's dialog; null – cancelled. */
  ask: (opts: { title?: string; defaultPath: string; filter: ExportFilter }) => Promise<string | null>
  /** The remembered folder did not take the file (the dialog follows). */
  failed: (dir: string, e: unknown) => void
}

/** Names tried in one folder before it is given up to the dialog. */
const MAX_COPIES = 999

/** „operacje.csv” → „operacje (2).csv”. */
export const copyName = (name: string, n: number): string => {
  if (n <= 1) return name
  const ext = extname(name)
  return `${name.slice(0, name.length - ext.length)} (${n})${ext}`
}

const isDir = (dir: string): Promise<boolean> =>
  fs.stat(dir).then(
    (s) => s.isDirectory(),
    () => false
  )

/** A free name in `dir` taken at once by an empty file of ours (`wx` – never one already there, whoever made it meanwhile). */
async function takeName(dir: string, name: string): Promise<string> {
  for (let n = 1; n <= MAX_COPIES; n++) {
    const path = join(dir, copyName(name, n))
    try {
      await (await fs.open(path, 'wx')).close()
      return path
    } catch (e) {
      // Windows refuses a folder named so with EPERM / EISDIR, not EEXIST: taken as well.
      const code = (e as NodeJS.ErrnoException).code
      if (code === 'EEXIST') continue
      if ((code === 'EISDIR' || code === 'EPERM') && (await isDir(path))) continue
      throw e
    }
  }
  throw new Error('W folderze jest za dużo plików o tej nazwie.')
}

/** Written under a free name of `dir`; the name taken is given back when the write fails. */
async function writeFree(dir: string, name: string, data: string | Uint8Array): Promise<string> {
  const path = await takeName(dir, name)
  try {
    // `dir` never made again: gone in the meantime, it is asked for.
    await writeFileAtomic(path, data, dir)
    return path
  } catch (e) {
    await fs.unlink(path).catch(() => undefined)
    throw e
  }
}

/** Save an export; the path written, null – the dialog cancelled. */
export async function saveExport(req: ExportRequest, place: ExportPlace): Promise<string | null> {
  const name = basename(req.name)
  let counted: Promise<string | Uint8Array> | null = null
  const content = () => (counted ??= Promise.resolve(req.content()))

  let dir = place.remembered()
  if (dir && !(await place.allowed(dir))) dir = null
  let title: string | undefined
  if (dir && !req.as) {
    if (await isDir(dir)) {
      // The content's own error (a PDF not printed) is not the folder's: thrown, no dialog.
      const data = await content()
      try {
        return await writeFree(dir, name, data)
      } catch (e) {
        place.failed(dir, e)
        title = 'Nie udało się zapisać w zapamiętanym folderze – wybierz miejsce'
      }
    } else {
      place.failed(dir, new Error('brak folderu'))
      title = 'Nie ma zapamiętanego folderu – wybierz miejsce'
    }
  }

  const there = dir != null && (await isDir(dir))
  const path = await place.ask({ title, defaultPath: there ? join(dir!, name) : name, filter: req.filter })
  if (!path) return null
  await writeFileAtomic(path, await content(), null)
  const chosen = dirname(path)
  if (chosen !== place.remembered() && (await place.allowed(chosen))) await place.remember(chosen)
  return path
}
