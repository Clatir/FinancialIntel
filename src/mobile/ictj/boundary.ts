/**
 * The phone's data folder never in ICT Trade Journal's (T626 – the review of 1.24.0, H-5; the computer refuses such a folder too –
 * `main/ictj/boundary.ts`): the folder itself or one above it up to OneDrive's main folder holding ICTTJ's journal (`isIctjFolder` –
 * one rule for both) is refused with the computer's words. The folders are walked up by their parents' ids – never by
 * `parentReference.path` (not checked on a real OneDrive). Only reading: every request here is a GET.
 */
import { ICTJ_JOURNAL, ICTJ_MAX_FILE_BYTES, ictjFolderText, isIctjFolder } from '@shared/ictj'
import { isItemError, type DriveItem } from '../sync/graph'

/** What the check asks OneDrive (`GraphClient`). */
export interface BoundaryDrive {
  item(id: string): Promise<DriveItem | null>
  itemUnder(folderId: string, rel: string): Promise<DriveItem | null>
  children(folderId: string, select?: readonly string[]): Promise<DriveItem[]>
  read(item: DriveItem): Promise<{ bytes: Uint8Array; item: DriveItem }>
}

/** ICTTJ's journal over the data folder: its place from OneDrive's main folder, and whether it is in a folder above. */
export interface IctjOver {
  journal: string
  inside: boolean
}

/** The data folder is ICTTJ's or lies in one – the choice refused, the sync sends nothing (the computer's words). */
export class InsideIctjError extends Error {
  constructor(readonly found: IctjOver) {
    super(ictjFolderText(found.journal, found.inside))
    this.name = 'InsideIctjError'
  }
}

/** The most folders walked up (a path deeper is no OneDrive's – the walk ends there). */
const MAX_UP = 64

const DECODER = new TextDecoder('utf-8')

/** The journal's text; null – OneDrive will not give it (refused, locked, gone – 4xx) or it is too big: ICTTJ's then. */
async function textOf(drive: BoundaryDrive, file: DriveItem): Promise<string | null> {
  if ((file.size ?? 0) > ICTJ_MAX_FILE_BYTES) return null
  try {
    const got = await drive.read(file)
    return got.bytes.length > ICTJ_MAX_FILE_BYTES ? null : DECODER.decode(got.bytes)
  } catch (e) {
    if (isItemError(e)) return null
    throw e
  }
}

/** The names in a folder; null – OneDrive will not list it (4xx): ICTTJ's then. */
async function namesOf(drive: BoundaryDrive, folderId: string): Promise<string[] | null> {
  try {
    return (await drive.children(folderId, ['name'])).map((it) => it.name ?? '')
  } catch (e) {
    if (isItemError(e)) return null
    throw e
  }
}

/**
 * ICTTJ's journal in the folder or in one above it up to OneDrive's main folder; null – none. A parent OneDrive no longer has ends
 * the walk; any other failure (the connection, the sign-in, OneDrive's limits, a folder refused) is thrown – a folder is never taken
 * unchecked.
 */
export async function ictjOver(drive: BoundaryDrive, folder: DriveItem): Promise<IctjOver | null> {
  // The folders from this one up to the main one (its names make the journal's place).
  const chain: DriveItem[] = [folder]
  for (let it = folder; chain.length < MAX_UP; ) {
    const parent = it.root ? undefined : it.parentReference?.id
    if (!parent) break
    const up = await drive.item(parent)
    if (!up) break
    chain.push(up)
    it = up
  }
  for (let i = 0; i < chain.length; i++) {
    const dir = chain[i]!
    const file = await drive.itemUnder(dir.id, ICTJ_JOURNAL)
    if (!file?.file || file.deleted) continue
    if (!(await isIctjFolder(() => textOf(drive, file), () => namesOf(drive, dir.id)))) continue
    const place = chain
      .slice(i)
      .filter((it) => !it.root)
      .reverse()
      .map((it) => it.name ?? '')
    return { journal: [...place, file.name ?? ICTJ_JOURNAL].join('/'), inside: i > 0 }
  }
  return null
}
