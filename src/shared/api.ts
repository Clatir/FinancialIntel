// adapted from ICTTJ src/shared/api.ts @ 84a8339
/** Contract between the main process (data folder owner) and the renderer. */
import type { XlsxSheet } from './export/xlsx'
import type { Collection, FileKind } from './paths'
import type { RecordTypes } from './records'
import type { ImportRule, SettingsFile } from './schema'
import type { BrandAliases } from './import/aliases'
import type { PendingUpdate, UpdatePrefs, UpdateState } from './update'
import type { MachinePrefs, ZoomKey } from './machine'
import type { IctjSnapshot } from './ictj'

export interface RecordEntry<T> {
  record: T
  relPath: string
  /** File written by a newer app version: shown, never overwritten. */
  readOnly: boolean
}

export type ProblemKind = 'corrupt' | 'invalid' | 'too-new' | 'unknown-file'

export interface Problem {
  relPath: string
  kind: ProblemKind
  message: string
  /** Not readable now (OneDrive brings it, a file only online – N95): read again, never to the bin. */
  unreadable?: boolean
}

export interface ConflictSide {
  relPath: string
  record: unknown | null
  error: string | null
  updatedAt: string | null
  mtimeMs: number
  /** No file at all (the original of a copy removed – D112 Q1), not one unreadable. */
  missing?: boolean
  /** No file here, but the record is in the folder at another path (its date changed): the copy is no deletion's. */
  moved?: boolean
  /**
   * Written by a newer version of the app – read in its newer format, or (a copy, `record` null) not readable by this one
   * at all: nothing decided on it here (B45), neither kept nor binned by keeping the other side.
   */
  readOnly?: boolean
}

export interface ConflictEntry {
  /** Stable id = relative path of the copy. */
  id: string
  kind: FileKind
  /** 'copy' = file created by a sync tool; 'duplicate' = two canonical files with the same record id. */
  type: 'copy' | 'duplicate'
  source: string
  canonical: ConflictSide
  copy: ConflictSide
}

/** A conflict copy with its original's exact content that went to the bin by itself (T1030): of which record, when, on which computer. */
export interface SameCopy {
  kind: FileKind
  id: string
  at: string
  by: string
}

export interface FolderStatus {
  dataDir: string
  available: boolean
  readOnly: boolean
  readOnlyReason: string | null
  /** Number of `.json` files in `dataDir` that have the OS read-only attribute set (`(mode & 0o200) === 0`). */
  readOnlyFiles?: number
  folderSchemaVersion: number
  appSchemaVersion: number
  /** Other machines that used this folder within the last few minutes. */
  /** Other computers with the folder open; `inUse` = a move in a window within 10 min (D86), else only in the tray. */
  otherMachines: Array<{ machine: string; lastSeen: string; activeAt?: string | null; inUse?: boolean }>
  migratedFrom: number | null
  backupPath: string | null
}

/** Records of every collection. */
export type RecordLists = { [C in Collection]: RecordEntry<RecordTypes[C]>[] }

export interface Snapshot {
  fi: SettingsFile
  records: RecordLists
  problems: Problem[]
  conflicts: ConflictEntry[]
  status: FolderStatus
  loadMs: number
  /** Which folder open this is (B31): the window says it shows it, and only then are its writes taken. */
  generation?: number
}

export interface ChangeSet {
  upserts: Array<{ collection: Collection; entry: RecordEntry<RecordTypes[Collection]> }>
  removals: Array<{ collection: Collection; id: string }>
  /** fi.json when it changed. */
  fi: SettingsFile | null
  problems: Problem[]
  conflicts: ConflictEntry[]
  status: FolderStatus
  /**
   * 'external': files changed outside this app instance (another computer through cloud sync, a manual edit, a
   * rescan); 'local': the result of this app's own action (save, delete, conflict resolution).
   */
  origin?: 'external' | 'local'
}

/** Why a version was kept in the history. */
/** `undo`: deleted by „Cofnij import” (1.5.1, F4) – not the user's deletion, so the next import brings its row (T39). */
export type HistoryReason = 'edit' | 'delete' | 'restore' | 'import' | 'merge' | 'discarded' | 'undo'

/** One kept version of a record (`.history/`). */
export interface HistoryEntry {
  file: string
  /** When the version was put into the history (= when it was replaced or deleted). */
  savedAt: string
  /** Computer that replaced it. */
  savedBy: string | null
  reason: HistoryReason
  /** A deletion by the import itself (T331: pending ones gone from the bank, copies on another account) – not the user's. */
  byImport?: boolean
  /**
   * A conflict copy's version let go after the record's deletion („Usuń kopię”, T646): the deletion's reason and
   * `byImport` carried over, but not the version that deletion kept – its „Cofnij” brings back the one before.
   */
  fromCopy?: boolean
  /** updatedAt / updatedBy of the kept version itself. */
  updatedAt: string | null
  updatedBy: string | null
}

/** `historyRecentDeleted`: the newest deleted records with their last version, and the number of all. */
export interface RecentDeleted {
  items: Array<HistoryEntry & { kind: Collection; id: string; record: unknown }>
  total: number
}

export type HistoryKind = FileKind

export interface BackupInfo {
  name: string
  path: string
  kind: 'daily' | 'weekly' | 'manual' | 'pre-import' | 'pre-migration'
  bytes: number
  mtimeMs: number
}

/** A record of a backup that differs from the folder (F3, D86): changed since the backup, or deleted since. */
export interface BackupDiffItem {
  collection: Collection
  id: string
  change: 'changed' | 'deleted'
  /** The record as the backup has it: shown beside the current one, written back as a new version. */
  backup: unknown
}

/** A backup against the open folder (F3): what can be taken back from it. */
export interface BackupPreview {
  path: string
  /** Records changed or deleted since the backup – the latest edited first, by collection. */
  items: BackupDiffItem[]
  /** Records added since the backup, by collection: they stay (only the whole folder goes back to the backup). */
  added: Partial<Record<Collection, number>>
  /** The settings (fi.json) differ from the backup's; `backup` null = the backup has none. */
  settings: { changed: boolean; backup: SettingsFile | null }
  /** The backup's records read. */
  total: number
  /** Its files that could not be read (damaged, or of a newer version: `tooNew`). */
  invalid: number
  tooNew: boolean
}

/** Settings of this computer (userData/config.json, never synced – decision T12). */
export interface MachineConfig {
  dataDir: string | null
  recentDirs: string[]
  backupDirOverride: string | null
  /**
   * Backup folders used before a change of the folder of backups (AP-28, DA.14), newest first, per data folder: their
   * backups stay listed (and can be recovered) instead of „Brak kopii.”.
   */
  backupDirsBefore?: Array<{ dataDir: string; dir: string }>
  /** The newest backup last seen in each folder of backups (D149): its age is said while the folder is unavailable. */
  lastBackups?: Array<{ dir: string; mtimeMs: number }>
  window: { x?: number; y?: number; width: number; height: number; maximized: boolean } | null
  updates: {
    prefs: UpdatePrefs
    pending: PendingUpdate | null
    /** Version that ran last on this machine (to say "updated to …" once). */
    lastRunVersion: string | null
    /** GitHub token (only needed when the repository is private): encrypted with the system's protection when available. */
    token: string | null
    tokenEncrypted: boolean
    /** The version a start with Windows already tried to install by itself (T1027): once a version, whatever came of it. */
    quietTried: string | null
    /** Such an install is under way: the new version, started by the installer (`--updated`), comes back hidden in the tray. */
    quietReturn: boolean
  }
  tray: TrayPrefs
  /** The shortcut, notifications, sounds and the hiding of amounts of this computer (`shared/machine.ts`). */
  prefs: MachinePrefs
  /** ICT Trade Journal on this computer (D72): its data folder (read only) and its program chosen by hand (portable). */
  ictj: { dir: string | null; exe: string | null }
  /** The folder a file of the import was last chosen from (F14): watched for new files of mBank besides Pobrane. */
  importDir: string | null
  /** The folder the exports go to without a dialog (O4): the last one chosen in „Zapisz jako…”. */
  exportDir?: string | null
}

/** A CSV of mBank found in the downloads (1.9.0, F14): announced once, imported with one click. */
export interface BankFile {
  /** Its id for the window (main keeps the path). */
  id: string
  name: string
  /** Where it is, for the window: 'Pobrane', or the name of the last folder a file was chosen from. */
  where: string
  /** Its modification time (ms) and size. */
  mtime: number
  size: number
  format: 'lista' | 'historia'
  /** The period the file covers (`#Za okres:`). */
  period: { from: string; to: string } | null
  /** The bank's account number in the file. */
  account: string | null
  rows: number
}

/** ICTTJ's program on this computer: chosen by hand (a portable copy) or found installed. */
export interface IctjProgram {
  exe: string | null
  source: 'chosen' | 'installed' | null
}

export interface TrayPrefs {
  /** Closing the window hides it to the tray (notifications keep working); "Zakończ" in the tray menu quits. */
  closeToTray: boolean
  /** Start with Windows, hidden in the tray. */
  launchAtLogin: boolean
  /** The "works in the tray" notification was shown once. */
  notified: boolean
  /** The start with Windows chosen on this computer (the wizard, the banner, Ustawienia – N100); absent before 1.6.5. */
  autostartAsked?: boolean
}

export interface AppInfo {
  version: string
  machineName: string
  platform: string
  userDataDir: string
  /**
   * The first freeze of the game's days after a folder opened waits this long, and for this long without a change
   * from another computer (B33); test runs shorten them.
   */
  freeze: { afterOpenMs: number; quietMs: number }
  /**
   * The start wizard opens by itself in a new empty folder (UX-79); false – never by itself (test runs that do not test
   * it: `FI_WIZARD_AUTO=0`). Absent = on.
   */
  wizardAuto?: boolean
}

/**
 * Why a folder is not data to open (B53) – the setup screen picks its buttons by it, never by the message: missing (no
 * such folder), unavailable (it cannot be read now), empty, other (other files), partial (FI's folders without fi.json –
 * OneDrive still fetching), ictj (ICT Trade Journal's).
 */
/** Why a folder did not open; 'settings-unreadable' / 'settings-broken' – its fi.json not readable now / broken (B109). */
export type FolderProblem = 'missing' | 'unavailable' | 'empty' | 'other' | 'partial' | 'ictj' | 'settings-unreadable' | 'settings-broken'

export type OpenFolderResult =
  | { ok: true; snapshot: Snapshot }
  | {
      ok: false
      reason: 'cancelled' | 'aborted' | 'not-data' | 'error'
      message: string
      dir?: string
      problem?: FolderProblem
      /** The folder is this computer's data folder (now or before): never new data in it without a confirmation. */
      remembered?: boolean
      /** A folder of other files: its `FinancialIntel` subfolder for new data. */
      subfolder?: string
    }

/** The steps of reading the folder itself (1.4.1). */
export type LoadStep = 'list' | 'read' | 'migrate' | 'prepare'
/** The steps of opening a data folder: checking it, reading it, the other computers' presence. */
export type OpenStep = 'inspect' | LoadStep | 'machines'

export interface SlowFile {
  relPath: string
  ms: number
}

/** Opening a data folder in progress (1.4.1): sent to the window about four times a second. */
export interface OpenProgress {
  dir: string
  step: OpenStep
  /** Files read; files found (while listing: found so far). */
  done: number
  total: number
  /** The file waiting longest right now (OneDrive fetching it from the cloud, an antivirus…). */
  waiting: SlowFile | null
  /** Reads that took at least `slowMs`. */
  slow: number
  /** The threshold of a slow read (`SLOW_FILE_MS`). */
  slowMs: number
  elapsedMs: number
}

/** A read this long means the file was not on the disk (OneDrive online-only) or something holds it. */
export const SLOW_FILE_MS = 3000

/** A month's record written beside the month's file of another record (two computers made it – B46): the start of the error's message. */
export const CONFLICT_COPY_MESSAGE = 'Ten miesiąc zapisał już inny komputer'

/**
 * The data folder gone while open (AP-1): renamed or moved, a drive unplugged, OneDrive away – its fi.json is not there.
 * Nothing is written until it is back; the changes not written wait in the window and go once it is.
 */
export const FOLDER_UNAVAILABLE_MESSAGE =
  'Folder danych jest niedostępny (przeniesiony, odłączony dysk albo OneDrive) – zapis wstrzymany. Niezapisane zmiany czekają w aplikacji i zapiszą się same, gdy folder wróci.'

export const OPEN_ABORTED_MESSAGE =
  'Przerwano wczytywanie folderu – nic w nim nie zostało zmienione. Jeśli pliki pobiera OneDrive, ustaw na folderze „Zawsze zachowuj na tym urządzeniu”, poczekaj na zielone ptaszki i spróbuj ponownie.'

/** A folder of FI's records without fi.json (AP-1): where, and how many records' files it holds. */
export interface GhostFolder {
  dir: string
  files: number
}

/** What a flush before closing left unsaved and why (B108): closing tells the user the real reason. */
export interface FlushResult {
  saved: boolean
  /** Unsaved records held by a decision about another computer's change – only that decision saves them. */
  waiting: number
  /** Unsaved records whose file a newer version of the app wrote – this version never writes them (B67). */
  newer: number
  /** The last write error of the others (null = none). */
  error: string | null
  /** Edits of operations typed and waiting for „Zmień mimo to” (AP-8) – not on the disk until answered. */
  asks?: number
}

export interface FiApi {
  appInfo(): Promise<AppInfo>
  getConfig(): Promise<MachineConfig>
  /** Open the configured folder (or null when none is configured yet). */
  loadCurrent(): Promise<OpenFolderResult | null>
  /** A broken fi.json taken from its history (B109), then the folder opened. */
  repairSettings(dir: string): Promise<OpenFolderResult>
  /**
   * Proposed folder for new data: `OneDrive\FinancialIntel`, without OneDrive `Dokumenty\FinancialIntel`; `exists` – it
   * already holds a budget (fi.json there), so the proposal opens it instead of creating one (UX-47).
   */
  defaultDataDir(): Promise<{ dir: string; oneDrive: boolean; exists: boolean }>
  /** Show a folder picker. mode=create initializes an empty folder as new data. */
  pickDataDir(mode: 'open' | 'create'): Promise<OpenFolderResult>
  /** `force`: new data also in the remembered folder found empty or missing – the user confirmed it (B53). */
  openDataDir(dir: string, createIfEmpty: boolean, force?: boolean): Promise<OpenFolderResult>
  /** Stop opening a folder (1.4.1): the open in progress returns `aborted`, nothing in the folder changes. */
  cancelOpen(): Promise<void>
  onOpenProgress(cb: (p: OpenProgress) => void): () => void
  /** A long computation in the window (1.4.1): `ms` undefined = it starts, a number = it took so long (logged ≥ 500 ms). */
  rendererStep(name: string, ms?: number): void
  saveRecord<C extends Collection>(collection: C, record: RecordTypes[C]): Promise<RecordEntry<RecordTypes[C]>>
  /** Many records with one call (an import, a bulk change – W1): each written, or why not. */
  saveRecords<C extends Collection>(collection: C, records: readonly RecordTypes[C][]): Promise<Array<{ id: string; entry?: RecordEntry<RecordTypes[C]>; error?: string; newer?: boolean }>>
  deleteRecord(collection: Collection, id: string): Promise<void>
  /** Many records deleted with one call (W1): each deleted, or why not. */
  /**
   * `reason` 'undo': taken back with its import (F4); 'drop': an old batch of `imports` – no version in the history;
   * 'import': operations the import deleted itself – their deletion kept as `byImport` (T331).
   */
  deleteRecords(collection: Collection, ids: readonly string[], reason?: 'delete' | 'undo' | 'drop' | 'import'): Promise<Array<{ id: string; error?: string }>>
  /** Kept versions of a record, newest first (the settings: `kind` 'fi', `id` = the id of fi.json). */
  historyList(kind: HistoryKind, id: string): Promise<HistoryEntry[]>
  /** The record of one kept version (null when gone). */
  historyRead(kind: HistoryKind, id: string, file: string): Promise<unknown>
  /** Deleted records of a collection that can be brought back. */
  historyDeleted(collection: Collection): Promise<Array<HistoryEntry & { id: string; record: unknown }>>
  /** The newest deleted records of all collections (at most `limit`), with how many there are in all (O4). */
  historyRecentDeleted(limit: number): Promise<RecentDeleted>
  /** Make a kept version the current one (the current version goes to the history first); restored settings are returned. */
  historyRestore(kind: HistoryKind, id: string, file: string): Promise<SettingsFile | null>
  /** Keep a version that is about to be dropped without being written (e.g. local edits discarded in a merge). */
  historyKeep(kind: HistoryKind, record: unknown, reason: HistoryReason): Promise<void>
  saveSettings(fi: SettingsFile): Promise<SettingsFile>
  /** The window shows this folder open (B31): main takes its writes from now on. */
  folderShown(generation: number): Promise<void>
  /** `seen` = the sides' file times the choice was made on (AP-27): a side changed since refuses it, nothing moved. */
  resolveConflict(conflictId: string, keep: 'canonical' | 'copy', seen?: { canonical: number; copy: number }): Promise<void>
  /** The conflict merged field by field (N17): both versions to the history, the merged one at the original's path. */
  /** `seen` = the sides' file times the merge was made from (N17): a side changed since refuses it. */
  mergeConflict(conflictId: string, merged: unknown, seen?: { canonical: number; copy: number }): Promise<void>
  /**
   * Many conflicts in the order given, one change for the window (W23); a group whose copy could not be kept, or one
   * with a side changed since `seen` (AP-27 – that conflict refused), leaves its other conflicts as they are (`skipped`).
   */
  resolveConflicts(items: Array<{ id: string; keep: 'canonical' | 'copy'; group?: string; seen?: { canonical: number; copy: number } }>): Promise<Array<{ id: string; error?: string; skipped?: boolean }>>
  /**
   * A copy whose original is gone (removed on a computer, changed on the phone – D112 Q1) let go: the removal stands, the copy's
   * version to the history as a removal (restorable in „Usunięte wpisy”), the file to the bin. `seen` – as `resolveConflict`.
   */
  discardConflictCopy(conflictId: string, seen?: { canonical: number; copy: number }): Promise<void>
  /**
   * The copies holding exactly what their originals hold let go by themselves (O2, T1030): the version to the history, the
   * file to the bin. Main looks at both files again; a real difference stays a conflict.
   */
  discardSameCopies(): Promise<SameCopy[]>
  trashProblemFile(relPath: string): Promise<void>
  showInFolder(relPath: string | null): Promise<void>
  /**
   * FI's records without fi.json among this computer's recent data folders (AP-1): a „folder-widmo” a write of 1.15.4 or
   * older made while the data folder was away – their files are not in the budget.
   */
  ghostFolders(): Promise<GhostFolder[]>
  /** One of `ghostFolders` shown in the file manager. */
  showGhostFolder(dir: string): Promise<void>
  openExternal(url: string): Promise<void>
  /** Opens the folder of this computer's application log (userData/logs) in the file manager. */
  openLogs(): Promise<void>
  /** The application quits for real (the palette's „Zakończ aplikację”, UX-78): the usual close – the writes first, not to the tray. */
  quitApp(): Promise<void>
  /**
   * Tray of this computer; `loginSupported` = start with the system is possible (packaged, Windows); `loginEntry` = the
   * system starts this copy now (its entry), null = not known; `loginDisabled` = its entry turned off in Task Manager (T433).
   */
  trayPrefs(): Promise<TrayPrefs & { loginSupported: boolean; loginEntry?: boolean | null; loginDisabled?: boolean }>
  setTrayPrefs(patch: Partial<Pick<TrayPrefs, 'closeToTray' | 'launchAtLogin' | 'autostartAsked'>>): Promise<TrayPrefs & { loginSupported: boolean; loginEntry?: boolean | null; loginDisabled?: boolean }>
  /**
   * The folder read again now; its status in the answer (D148 – the change event is a separate message, a caller must not
   * depend on its order); null – no folder, or another one opened meanwhile (the phone: always null).
   */
  rescan(): Promise<FolderStatus | null>
  /** Clear the OS read-only attribute (`chmod 0o666`) on `.json` files in the budget folder; returns the count of unlocked files. */
  unlockReadOnlyFiles(): Promise<number>
  /** ZIP of the whole data folder (without backups). */
  exportZip(): Promise<string | null>
  /**
   * A text file (CSV) saved in the folder of exports remembered on this computer – never over a file there; the system's
   * dialog when there is none yet, it does not take the file, or `as` („Zapisz jako…”). Its path; null – cancelled (E8, O4).
   */
  saveTextFile(defaultName: string, content: string, filter: { name: string; extensions: string[] }, as?: boolean): Promise<string | null>
  saveXlsx(defaultName: string, sheets: XlsxSheet[], as?: boolean): Promise<string | null>
  /** A report's self-contained HTML printed to an A4 PDF. */
  savePdf(defaultName: string, html: string, as?: boolean): Promise<string | null>
  /** An export saved since the start opened in its program; any other path is refused. */
  openSaved(path: string): Promise<void>
  /**
   * `failure` – the last daily backup that did not come (B123), null when the last one did; its `file` – a data file that
   * could not be read failed it (OneDrive had not brought it), not the folder of backups.
   */
  /** `earlier`: backups in the folders of backups used before for this data folder (AP-28). */
  /** `lastKnownMs` – the newest backup last seen of a folder of backups that cannot be listed now (D149). */
  listBackups(): Promise<{ dir: string; files: BackupInfo[]; failure: { at: string; message: string; dir: string; file?: string } | null; earlier?: Array<{ dir: string; files: BackupInfo[] }>; lastKnownMs?: number | null }>
  backupNow(): Promise<string>
  /** The backup before an import from the bank (backups/pre-import); returns its path. */
  importBackup(): Promise<string>
  /** A backup of the list against the open folder (F3): what changed or was deleted since it. */
  backupPreview(path: string): Promise<BackupPreview>
  /**
   * Records of the backup (`picks`) and its settings (`settings`) made current again (F3): each current version goes to
   * the history first. The change comes as a folder change; the settings written return (null = not taken).
   */
  backupRecover(path: string, picks: ReadonlyArray<{ collection: Collection; id: string }>, settings: boolean): Promise<{ fi: SettingsFile | null; done: string[]; failed: Array<{ id: string; error: string }> }>
  /** The whole backup unpacked into a new folder beside the data folder and opened (F3) – the current one untouched. */
  backupToFolder(path: string): Promise<OpenFolderResult>
  /**
   * Versions of records (and settings) written back in one call, each current one kept in the history first – the
   * recovery's „Cofnij” (F3). The change comes as a folder change; the settings written return.
   */
  putVersions(items: ReadonlyArray<{ collection: Collection; record: unknown }>, fi: SettingsFile | null): Promise<{ fi: SettingsFile | null; done: string[]; failed: Array<{ id: string; error: string }> }>
  /** Choose a bank's export file (CSV): its name and bytes (decoded by the renderer); null = cancelled. */
  /** `ref` – the file's id for „Przenieś plik do Kosza” after the import (F14). */
  pickImportFile(): Promise<{ name: string; bytes: Uint8Array; ref?: string } | null>
  /** The CSV files of mBank found in the downloads (1.9.0, F14) – and their changes. */
  bankFiles(): Promise<BankFile[]>
  onBankFiles(cb: (files: BankFile[]) => void): () => void
  /** A file found (or chosen) by its id: its bytes; null – gone. */
  readBankFile(id: string): Promise<{ name: string; bytes: Uint8Array } | null>
  /** A file found (or chosen) moved to the Recycle Bin after its import – it holds the account's data. */
  trashBankFile(id: string): Promise<boolean>
  /** Change the backups folder on this machine: 'pick' shows a dialog, 'default' = backups/ in the data folder. */
  setBackupDir(mode: 'pick' | 'default'): Promise<string | null>
  showPath(absPath: string): Promise<void>
  /** Updates from GitHub Releases. */
  updateState(): Promise<UpdateState>
  checkForUpdates(): Promise<UpdateState>
  downloadUpdate(): Promise<UpdateState>
  /** Quit, install the downloaded update and start the new version (call after flushing saves). */
  installUpdateNow(): Promise<void>
  setUpdatePrefs(prefs: Partial<UpdatePrefs>): Promise<UpdateState>
  /** Saves (or with null removes) the GitHub token of this computer and checks for updates with it. */
  setUpdateToken(token: string | null): Promise<UpdateState>
  dismissUpdateNotice(): Promise<UpdateState>
  onUpdateState(cb: (state: UpdateState) => void): () => void
  onChange(cb: (change: ChangeSet) => void): () => void
  /** Main asks the renderer to flush pending saves before the window closes – what stayed unsaved and why (B108). */
  onFlushRequest(cb: () => Promise<FlushResult>): () => void
  /** Detached panels, main window side: open (or focus) the window of `key`, its new data, close, focus. */
  detachOpen(key: string, payload: DetachPayload): Promise<void>
  detachSend(key: string, payload: DetachPayload): Promise<void>
  detachClose(key: string): Promise<void>
  detachFocus(key: string): Promise<void>
  onDetachClosed(cb: (key: string) => void): () => void
  onDetachEvent(cb: (key: string, event: DetachEvent) => void): () => void
  /** Detached window side: its data so far (null = not a detached window), new data, events for the main window. */
  detachReady(): Promise<DetachPayload | null>
  onDetachProps(cb: (payload: DetachPayload) => void): () => void
  detachEmit(event: DetachEvent): Promise<void>
  /** Full screen of this (detached) window: switch on / off, or toggle when no value; answers the new state. */
  detachFullscreen(on?: boolean): Promise<boolean>
  /** Preferences of this computer (shortcut, notifications, sounds, hidden amounts): a patch, the result for all windows. */
  setMachinePrefs(patch: Partial<MachinePrefs>): Promise<MachinePrefs>
  /** A key of the size (F30, T300): the main process takes the step from the size it has; the result for all windows. */
  zoomBy(key: ZoomKey): Promise<MachinePrefs>
  onMachinePrefs(cb: (prefs: MachinePrefs) => void): () => void
  /** The hidden amounts shown (F40): for these minutes (then hidden again), null = till the app quits (no hiding by idleness). */
  revealAmounts(minutes: number | null): Promise<MachinePrefs>
  /** A move in a window (D86): sent at most twice a minute by every window. */
  reportActivity(): Promise<void>
  /** This computer in use – a move in one of its windows within 10 min (D86); the change comes as `onInUse`. */
  inUseNow(): Promise<boolean>
  onInUse(cb: (inUse: boolean) => void): () => void
  /** This computer's config.json read at last (B114: it was not readable at the start) – the folder can be opened now. */
  onConfigReady(cb: () => void): () => void
  /** The quick entry's global shortcut: registered, or taken by another program. */
  /** `replaced` = the shortcut the start replaced with the default (it took a Polish letter – B29); null = none. */
  quickShortcutState(): Promise<{ accelerator: string; registered: boolean; replaced: string | null }>
  /** Show the quick entry window (the tray, the palette, the bridge). */
  quickOpen(): Promise<void>
  /** Main window: the quick window wants its data (categories, today's energy…) – answer with `quickData`. */
  onQuickRequest(cb: () => void): () => void
  quickData(data: QuickData | null): Promise<void>
  /** Main window: the quick window shown or hidden (B125) – its data follows the folder only while shown. */
  onQuickVisible(cb: (visible: boolean) => void): () => void
  /** Main window: the quick window's data again while it is open (B125) – lists and energy, the draft stays. */
  quickUpdate(data: QuickData | null): Promise<void>
  /** Main window: an operation typed in the quick window to add – answer with `quickResult`. */
  onQuickAdd(cb: (draft: unknown) => void): () => void
  quickResult(result: QuickResult): Promise<void>
  /** Main window: the quick window asks for something else than a save (`QuickAction`) – answered with `quickResult` (`act`). */
  onQuickAct(cb: (action: QuickAction) => void): () => void
  /** Quick window: its data, adding an operation (the main window saves it), closing. */
  onQuickData(cb: (data: QuickData | null) => void): () => void
  /** Quick window: the data changed in the main window while open (B125) – the draft stays. */
  onQuickUpdate(cb: (data: QuickData | null) => void): () => void
  quickAdd(draft: unknown): Promise<void>
  /** Quick window: its renderer is ready – the data again (the first answer may have come before it listened). */
  quickRefresh(): Promise<void>
  onQuickResult(cb: (result: QuickResult) => void): () => void
  quickAct(action: QuickAction): Promise<void>
  /** Quick window: the height its content takes (CSS px, at 100 %) – the window follows it; the phone's sheet has its own. */
  quickFit(height: number): Promise<void>
  quickClose(): Promise<void>
  /** The tray's tooltip: today's energy (null = only the app's name). */
  setTrayStatus(text: string | null): Promise<void>
  /** A Windows notification; clicking it shows the window and sends `tag` back. */
  /** `key` – the notifier's (the phone drops the same one planned for later). */
  notify(n: { title: string; body: string; tag: string; silent?: boolean; key?: string }): Promise<void>
  onNotificationClick(cb: (tag: string) => void): () => void
  /** The ICTTJ folder of this computer as read now (payouts and forecast goals, D72). */
  ictjState(): Promise<IctjSnapshot>
  /** The folder ICTTJ itself uses on this computer (only its path is read), to confirm; null = none found. */
  ictjSuggest(): Promise<string | null>
  /** A folder chosen in a dialog; null = cancelled. */
  ictjPickDir(): Promise<string | null>
  /** Use this folder on this computer (null = none): it must hold ICTTJ's data; read and watched from now on. */
  ictjSetDir(dir: string | null): Promise<IctjSnapshot>
  /** Start ICTTJ (the chosen program, else the installed one); `ok: false` = not found – choose its .exe. */
  ictjOpen(): Promise<{ ok: boolean; message: string }>
  ictjProgram(): Promise<IctjProgram>
  /** Choose ICTTJ's .exe in a dialog ('pick'; cancelled = unchanged) or forget the choice ('clear'). */
  ictjPickExe(mode: 'pick' | 'clear'): Promise<IctjProgram>
  onIctj(cb: (snap: IctjSnapshot) => void): () => void
}

/** What the quick entry window shows (sent by the main window, which owns the data). */
export interface QuickData {
  categories: Array<{ id: string; label: string; mainId: string; envelope: 'daily' | 'planned' | null }>
  accounts: Array<{ id: string; name: string }>
  /** The account used last on this computer. */
  accountId: string
  /**
   * Today's energy as shown (null = no plan this month – never more than the month's energy, AP-13), the month's
   * remaining energy (N-PC-2) and the envelopes left.
   */
  energyLeft: number | null
  monthEnergy?: number | null
  envelopesLeft: Record<string, number>
  /**
   * Today's energy as the engine counts it (N3): the daily envelopes' limit, what they spent before today and today,
   * the day of the month – a purchase of an earlier day of the month lowers today's energy by its share of the days left;
   * `month` – the month's energy that caps it (AP-13; `spends` – a purchase takes it), `returned` – today's refunds of
   * earlier purchases by main category ('' – none), taken first by a purchase of their category (`calc/fleet.ts`
   * `energyAfter`).
   */
  daily?: {
    today: string
    limit: number
    spentBefore: number
    spentToday: number
    days: number
    month?: { energy: number; spends: boolean } | null
    returned?: Record<string, number>
  } | null
  quietHours: { from: string; to: string }
  impulseThreshold: number
  /**
   * The officer (F8): the category used last with each brand (`officerData`), the recent counterparties (one per
   * brand), the import's rules and merged names – a name typed gets the category its brand has.
   */
  lastByBrand: Record<string, string>
  counterparties: string[]
  /**
   * The shops (D167, `shopFacts`) by the key of a name typed: the account paid with last there (D1), what is usual there
   * today (P3 – a shop not in it is not known yet: a purchase from the threshold is asked about).
   */
  shopAccounts?: Record<string, string>
  usual?: Record<string, number>
  /** The categories of the newest expenses, the newest first (Z7: the category field's „Ostatnie” section). */
  recentCategories?: string[]
  /** The categories used most often in the last 60 days (W2: offered to a new shop). */
  frequentCategories?: string[]
  rules: ImportRule[]
  aliases: BrandAliases
  /**
   * The household (D80): the active members, what each owes now (their money repays it first) and their advance (a
   * purchase they finance takes it first); `inflow` – what their money beyond their debt is by default; `via` – whom
   * their money comes through (D81: „w tym za …” at that member's money); `back` – the whole debt when it is a simple one
   * (`cashDebtOf`): „Tata oddaje 480,00 zł” in one tap (null – no button).
   */
  members: Array<{ id: string; name: string; owed: number; deposit: number; inflow: 'ask' | 'advance' | 'income'; via: string | null; back?: number | null }>
  /** The Radar's open loans given (D100): an inflow – whoever sent it – may repay one, whole or a part; `open` – what is left. */
  loans?: Array<{ id: string; name: string; open: number }>
  hideAmounts: boolean
  /** Nothing is taken now: a read-only folder, the folder gone (AP-1), another one opening (AF-75) – why. */
  readOnly: boolean
  readOnlyReason?: string | null
  /** The data folder the lists are of (AF-75): sent back with the draft – one typed with another folder's is refused. */
  folder?: string | null
  /** „Powtórz ostatni” (F7): the last operation typed by hand (one line). */
  last?: QuickTemplate | null
  /** The shops bought at most often in the last 60 days (D167 W2), at most 5, a chain once. */
  templates?: QuickTemplate[]
  /** The tags of the history (F17 – suggested) and the one used within the last days (offered with one click). */
  knownTags?: string[]
  lastTag?: string | null
  /** The currency of the latest operation with an amount in one (AP-48): „+ w walucie” starts with it. */
  lastCurrency?: string
  /**
   * The day a fresh draft of this opening is for, without an hour (D142 – the evening's: after midnight the day that ended,
   * as the „wczoraj” button of the window gives it); none – today and now.
   */
  draftDay?: string | null
  /** Opened from the evening reminder or its bar's „Dopisz” (1.29.0, T2): „Przypomnij za 30 min” may stand at its top. */
  fromEvening?: boolean
  /** The day of the evening still open – no expense of it, its reminder on; null – nothing to put off. */
  evening?: string | null
  /** The entry saved here last, still as saved (P5): „Ostatnio: Lidl 86,40 zł” with „Popraw” and „Cofnij”; none – null. */
  lastEntry?: QuickLast | null
  /** The saved entry being corrected (P5, „Popraw”): what it holds – the lists, the debts and today's amount are as without it. */
  editing?: (QuickLast & { draft: unknown }) | null
  /** Asked for by this opening (the phone's „Popraw” in the toast): the correction starts at once. */
  editNow?: boolean
}

/** An entry the quick entry saved, as it names it: „Lidl 86,40 zł”. */
export interface QuickLast {
  id: string
  /** The shop, else the person, else „wpływ” / „wydatek”. */
  name: string
  /** Grosze, > 0. */
  amount: number
  /** Its day when it was not the day it was saved on. */
  day: string | null
}

/** What the quick window asks the main one for, beside a save. */
export type QuickAction =
  /** „Cofnij” of the entry saved last: it goes (or its correction does), only while it is still as saved. */
  | { do: 'undo'; id: string }
  /** „Popraw”: the entry saved last, to change the same record. */
  | { do: 'edit'; id: string }
  /** The correction given up. */
  | { do: 'keep' }
  /** „Przypomnij za 30 min” of an entry opened for the evening of `day` (T2). */
  | { do: 'snooze'; day: string }
  /** „Pełny formularz” (D6): what is typed goes to the editor in Operacje. */
  | { do: 'full'; draft: unknown; fill: unknown }

/** What a template or „Powtórz ostatni” fills in the quick entry (F7). */
export interface QuickTemplate {
  kind: 'expense' | 'income' | 'refundable'
  /** Grosze (a shop: its latest purchase). */
  amount: number
  counterparty: string
  categoryId: string | null
  accountId: string
  /** Who financed it ('refundable'), whose money came ('income'). */
  memberId: string | null
  /** A member's gift ('refundable'); a member's money kept as their advance ('income'). */
  gift: boolean
  advance: boolean
}

export interface QuickResult {
  ok: boolean
  message: string
  /** Taken, but not on the disk yet (AP-1 – the data folder gone): it is written by itself later; never „Zapisano.”. */
  pending?: boolean
  /** The data after the save (F7): a series („Zapisz i następny”) shows the energy as it is now. */
  data?: QuickData | null
  /** The answer to `quickAct`, not to a save: the draft in the window stays ('full' – it went to the editor). */
  act?: QuickAction['do']
}

/** A panel shown in its own window: what to draw (a known kind) and its data (plain JSON, sent again on change). */
export interface DetachPayload {
  kind: string
  title: string
  props: unknown
}

/** Something done in a detached window for the main window to handle. */
export interface DetachEvent {
  type: string
  [key: string]: unknown
}
