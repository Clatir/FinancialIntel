// adapted from ICTTJ src/preload/index.ts @ 84a8339
import { contextBridge, ipcRenderer } from 'electron'
import type { BankFile, ChangeSet, DetachEvent, DetachPayload, FiApi, FlushResult, OpenProgress, QuickAction, QuickData, QuickResult } from '@shared/api'
import type { MachinePrefs } from '@shared/machine'
import type { IctjSnapshot } from '@shared/ictj'
import type { UpdateState } from '@shared/update'

const invoke = (channel: string, ...args: unknown[]) => ipcRenderer.invoke(`fi:${channel}`, ...args)

function listen<A extends unknown[]>(channel: string, cb: (...args: A) => void): () => void {
  const listener = (_e: Electron.IpcRendererEvent, ...args: unknown[]) => cb(...(args as A))
  ipcRenderer.on(`fi:${channel}`, listener)
  return () => ipcRenderer.removeListener(`fi:${channel}`, listener)
}

const api: FiApi = {
  appInfo: () => invoke('appInfo'),
  getConfig: () => invoke('getConfig'),
  loadCurrent: () => invoke('loadCurrent'),
  repairSettings: (dir) => invoke('repairSettings', dir),
  defaultDataDir: () => invoke('defaultDataDir'),
  pickDataDir: (mode) => invoke('pickDataDir', mode),
  openDataDir: (dir, createIfEmpty, force) => invoke('openDataDir', dir, createIfEmpty, force === true),
  cancelOpen: () => invoke('cancelOpen'),
  onOpenProgress: (cb) => listen<[OpenProgress]>('openProgress', cb),
  rendererStep: (name, ms) => ipcRenderer.send('fi:step', name, ms),
  saveRecord: (collection, record) => invoke('saveRecord', collection, record),
  saveRecords: (collection, records) => invoke('saveRecords', collection, records),
  deleteRecord: (collection, id) => invoke('deleteRecord', collection, id),
  deleteRecords: (collection, ids, reason) => invoke('deleteRecords', collection, ids, reason),
  historyList: (kind, id) => invoke('historyList', kind, id),
  historyRead: (kind, id, file) => invoke('historyRead', kind, id, file),
  historyDeleted: (collection) => invoke('historyDeleted', collection),
  historyRecentDeleted: (limit) => invoke('historyRecentDeleted', limit),
  historyRestore: (kind, id, file) => invoke('historyRestore', kind, id, file),
  historyKeep: (kind, record, reason) => invoke('historyKeep', kind, record, reason),
  saveSettings: (fi) => invoke('saveSettings', fi),
  folderShown: (generation) => invoke('folderShown', generation),
  resolveConflict: (id, keep, seen) => invoke('resolveConflict', id, keep, seen),
  resolveConflicts: (items) => invoke('resolveConflicts', items),
  mergeConflict: (id, merged, seen) => invoke('mergeConflict', id, merged, seen),
  discardConflictCopy: (id, seen) => invoke('discardConflictCopy', id, seen),
  discardSameCopies: () => invoke('discardSameCopies'),
  trashProblemFile: (rel) => invoke('trashProblemFile', rel),
  showInFolder: (rel) => invoke('showInFolder', rel),
  ghostFolders: () => invoke('ghostFolders'),
  showGhostFolder: (dir) => invoke('showGhostFolder', dir),
  openExternal: (url) => invoke('openExternal', url),
  openLogs: () => invoke('openLogs'),
  quitApp: () => invoke('quitApp'),
  trayPrefs: () => invoke('trayPrefs'),
  setTrayPrefs: (patch) => invoke('setTrayPrefs', patch),
  rescan: () => invoke('rescan'),
  unlockReadOnlyFiles: () => invoke('unlockReadOnlyFiles'),
  exportZip: () => invoke('exportZip'),
  saveTextFile: (name, content, filter, as) => invoke('saveTextFile', name, content, filter, as),
  saveXlsx: (name, sheets, as) => invoke('saveXlsx', name, sheets, as),
  savePdf: (name, html, as) => invoke('savePdf', name, html, as),
  openSaved: (path) => invoke('openSaved', path),
  listBackups: () => invoke('listBackups'),
  backupNow: () => invoke('backupNow'),
  importBackup: () => invoke('importBackup'),
  backupPreview: (path) => invoke('backupPreview', path),
  backupRecover: (path, picks, settings) => invoke('backupRecover', path, picks, settings),
  backupToFolder: (path) => invoke('backupToFolder', path),
  putVersions: (items, fi) => invoke('putVersions', items, fi),
  pickImportFile: () => invoke('pickImportFile'),
  bankFiles: () => invoke('bankFiles'),
  onBankFiles: (cb) => listen<[BankFile[]]>('bankFiles', cb),
  readBankFile: (id) => invoke('readBankFile', id),
  trashBankFile: (id) => invoke('trashBankFile', id),
  setBackupDir: (mode) => invoke('setBackupDir', mode),
  showPath: (abs) => invoke('showPath', abs),
  updateState: () => invoke('updateState'),
  checkForUpdates: () => invoke('checkForUpdates'),
  downloadUpdate: () => invoke('downloadUpdate'),
  installUpdateNow: () => invoke('installUpdateNow'),
  setUpdatePrefs: (prefs) => invoke('setUpdatePrefs', prefs),
  setUpdateToken: (token) => invoke('setUpdateToken', token),
  dismissUpdateNotice: () => invoke('dismissUpdateNotice'),
  onUpdateState: (cb) => listen<[UpdateState]>('update', cb),
  onChange: (cb) => listen<[ChangeSet]>('change', cb),
  onFlushRequest: (cb) =>
    listen<[]>('flush', () => {
      // Still saving: said every second, so closing waits for it (B43).
      const alive = setInterval(() => ipcRenderer.send('fi:flushing'), 1000)
      cb().then(
        (result) => {
          clearInterval(alive)
          ipcRenderer.send('fi:flushed', result)
        },
        (e: unknown) => {
          clearInterval(alive)
          ipcRenderer.send('fi:flushed', { saved: false, waiting: 0, newer: 0, error: e instanceof Error ? e.message : String(e) } satisfies FlushResult)
        }
      )
    }),
  detachOpen: (key, payload) => invoke('detachOpen', key, payload),
  detachSend: (key, payload) => invoke('detachSend', key, payload),
  detachClose: (key) => invoke('detachClose', key),
  detachFocus: (key) => invoke('detachFocus', key),
  onDetachClosed: (cb) => listen<[string]>('detachClosed', cb),
  onDetachEvent: (cb) => listen<[string, DetachEvent]>('detachEvent', cb),
  detachReady: () => invoke('detachReady'),
  onDetachProps: (cb) => listen<[DetachPayload]>('detachProps', cb),
  detachEmit: (event) => invoke('detachEmit', event),
  detachFullscreen: (on) => invoke('detachFullscreen', on),
  setMachinePrefs: (patch) => invoke('setMachinePrefs', patch),
  zoomBy: (key) => invoke('zoomBy', key),
  onMachinePrefs: (cb) => listen<[MachinePrefs]>('machinePrefs', cb),
  revealAmounts: (minutes) => invoke('revealAmounts', minutes),
  reportActivity: () => invoke('reportActivity'),
  inUseNow: () => invoke('inUseNow'),
  onInUse: (cb) => listen<[boolean]>('inUse', cb),
  onConfigReady: (cb) => listen<[]>('configReady', cb),
  quickShortcutState: () => invoke('quickShortcutState'),
  quickOpen: () => invoke('quickOpen'),
  onQuickRequest: (cb) => listen<[]>('quickRequest', cb),
  quickData: (data) => invoke('quickData', data),
  onQuickAdd: (cb) => listen<[unknown]>('quickAdd', cb),
  quickResult: (result) => invoke('quickResult', result),
  onQuickAct: (cb) => listen<[QuickAction]>('quickAct', cb),
  onQuickData: (cb) => listen<[QuickData | null]>('quickData', cb),
  onQuickUpdate: (cb) => listen<[QuickData | null]>('quickUpdate', cb),
  onQuickVisible: (cb) => listen<[boolean]>('quickVisible', cb),
  quickUpdate: (data) => invoke('quickUpdate', data),
  quickAdd: (draft) => invoke('quickAdd', draft),
  quickRefresh: () => invoke('quickRefresh'),
  onQuickResult: (cb) => listen<[QuickResult]>('quickResult', cb),
  quickAct: (action) => invoke('quickAct', action),
  quickFit: (height) => invoke('quickFit', height),
  quickClose: () => invoke('quickClose'),
  setTrayStatus: (text) => invoke('setTrayStatus', text),
  notify: (n) => invoke('notify', n),
  onNotificationClick: (cb) => listen<[string]>('notificationClick', cb),
  ictjState: () => invoke('ictjState'),
  ictjSuggest: () => invoke('ictjSuggest'),
  ictjPickDir: () => invoke('ictjPickDir'),
  ictjSetDir: (dir) => invoke('ictjSetDir', dir),
  ictjOpen: () => invoke('ictjOpen'),
  ictjProgram: () => invoke('ictjProgram'),
  ictjPickExe: (mode) => invoke('ictjPickExe', mode),
  onIctj: (cb) => listen<[IctjSnapshot]>('ictj', cb)
}

contextBridge.exposeInMainWorld('fi', api)
