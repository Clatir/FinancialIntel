// AKT-1: odwołane zamykanie Windows (samo query-session-end) nie może blokować instalacji aktualizacji do końca procesu
import { createHash, randomBytes } from 'node:crypto'
import { mkdtempSync, promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { DEFAULT_UPDATE_PREFS, PORTABLE_ASSET, type PendingUpdate } from '../../src/shared/update'
import { Updater, type UpdaterDeps } from '../../src/main/update/updater'
import type { PortableSwapParams } from '../../src/main/update/apply'

const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')
const dirs: string[] = []
afterEach(async () => {
  while (dirs.length) await fs.rm(dirs.pop()!, { recursive: true, force: true })
})

/** A portable copy 1.1.0 with 1.2.0 downloaded and verified in an earlier session (phase 'ready' after init). */
async function readyUpdater() {
  const dir = mkdtempSync(join(tmpdir(), 'fi-akt1-'))
  dirs.push(dir)
  await fs.mkdir(join(dir, 'Programy'), { recursive: true })
  const portableFile = join(dir, 'Programy', PORTABLE_ASSET)
  await fs.writeFile(portableFile, 'stara wersja')
  const body = randomBytes(4096)
  const staged = `${portableFile}.update`
  await fs.writeFile(staged, body)
  let pending: PendingUpdate | null = { version: '1.2.0', notes: '', file: staged, sha256: sha(body), mode: 'portable' }
  const applied: PortableSwapParams[] = []
  const deps: UpdaterDeps = {
    currentVersion: '1.1.0',
    mode: 'portable',
    modeNote: null,
    portableFile,
    userDataDir: join(dir, 'userData'),
    fetch: () => Promise.reject(new Error('offline')),
    apiBase: 'http://127.0.0.1:9',
    allowInsecure: true,
    prefs: () => ({ ...DEFAULT_UPDATE_PREFS, autoCheck: false }),
    savePrefs: async () => undefined,
    pending: () => pending,
    savePending: async (p) => {
      pending = p
    },
    lastRunVersion: () => '1.1.0',
    saveLastRunVersion: async () => undefined,
    applyPortable: (p) => applied.push(p),
    applyInstaller: () => undefined,
    waitPids: [111, 222],
    appProcess: 'Financial Intel',
    log: () => undefined,
    onState: () => undefined
  }
  const updater = new Updater(deps)
  await updater.init()
  return { updater, applied }
}

it('AKT-1: po odwołanym zamykaniu Windows „Uruchom ponownie teraz” instaluje pobraną wersję i uruchamia aplikację', async () => {
  const { updater, applied } = await readyUpdater()
  expect(updater.isReady).toBe(true)
  // Windows asks the window whether the session may end (src/main/index.ts, 'query-session-end').
  updater.postponeInstall()
  // Another application holds the shutdown and the user cancels it: no 'session-end' follows; after SESSION_QUERY_MS
  // index.ts resets `quitting` and calls resumeInstall. The app keeps running in the tray.
  // Later the user clicks „Uruchom ponownie teraz” (installUpdateNow / tray restartForUpdate) – the app quits normally.
  updater.requestRestart()
  expect(updater.applyOnQuit()).toBe(true)
  expect(applied).toHaveLength(1)
  expect(applied[0]).toMatchObject({ restart: true, version: '1.2.0' })
})

it('AKT-1: po odwołanym zamykaniu Windows zwykłe zamknięcie instaluje pobraną wersję, przy trwającym – nie', async () => {
  const { updater, applied } = await readyUpdater()
  updater.postponeInstall()
  expect(updater.applyOnQuit()).toBe(false)
  updater.resumeInstall()
  expect(updater.applyOnQuit()).toBe(true)
  expect(applied).toHaveLength(1)
  expect(applied[0]).toMatchObject({ restart: false })
})
