// adapted from ICTTJ tests/fs/config.test.ts @ 84a8339
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it } from 'vitest'
import { ConfigStore, lastBackupsAfter, newestPerDir, publicConfig } from '../../src/main/config'

const dirs: string[] = []
async function configDir(): Promise<string> {
  const dir = await fs.mkdtemp(join(tmpdir(), 'fi-config-'))
  dirs.push(dir)
  return dir
}

afterEach(async () => {
  for (const d of dirs.splice(0)) await fs.rm(d, { recursive: true, force: true })
})

describe('config.json tego komputera', () => {
  it('domyślnie: bez folderu, zasobnik przy zamknięciu, bez startu z Windows, aktualizacje automatycznie', async () => {
    const config = new ConfigStore(join(await configDir(), 'nowy'))
    const c = await config.load()
    expect(c).toMatchObject({
      dataDir: null,
      recentDirs: [],
      backupDirOverride: null,
      window: null,
      tray: { closeToTray: true, launchAtLogin: false, notified: false },
      updates: { prefs: { autoCheck: true, autoDownload: true }, pending: null, lastRunVersion: null, token: null, tokenEncrypted: false }
    })
    // The first write creates the userData folder.
    await config.update({ backupDirOverride: 'D:/Kopie' })
    expect(JSON.parse(await fs.readFile(config.file, 'utf8')).backupDirOverride).toBe('D:/Kopie')
  })

  it('getConfig bez tokenu GitHub – także gdy zapisany jawnym tekstem (bez safeStorage)', async () => {
    const dir = await configDir()
    const config = new ConfigStore(dir)
    await config.load()
    await config.update({ recentDirs: ['C:/FinancialIntel'] })
    await config.updateUpdates({ token: 'github_pat_plain_token_5678', tokenEncrypted: false })
    const out = publicConfig(config.get())
    expect(out.updates.token).toBeNull()
    expect(out.recentDirs).toEqual(['C:/FinancialIntel'])
    expect(JSON.stringify(out)).not.toContain('github_pat_plain')
    // The stored config keeps the token.
    expect(config.get().updates.token).toBe('github_pat_plain_token_5678')
    // Read back from disk: the token and its flag stay; a config without them gets none.
    const again = new ConfigStore(dir)
    expect((await again.load()).updates).toMatchObject({ token: 'github_pat_plain_token_5678', tokenEncrypted: false })
    await fs.writeFile(join(dir, 'config.json'), JSON.stringify({ updates: { lastRunVersion: '0.1.0' } }))
    expect((await new ConfigStore(dir).load()).updates).toMatchObject({ token: null, tokenEncrypted: false, lastRunVersion: '0.1.0' })
  })

  it('wartości złego typu i uszkodzony plik → wartości domyślne', async () => {
    const dir = await configDir()
    await fs.writeFile(
      join(dir, 'config.json'),
      JSON.stringify({
        dataDir: 'D:/OneDrive/FinancialIntel',
        recentDirs: ['a', 7, 'b', null, 'c', 'd', 'e', 'f', 'g', 'h', 'i'],
        tray: { closeToTray: 'tak', launchAtLogin: true },
        updates: { prefs: { autoCheck: false, autoDownload: 'nie' }, pending: { version: '0.2.0' }, token: '' }
      })
    )
    const c = await new ConfigStore(dir).load()
    expect(c.dataDir).toBe('D:/OneDrive/FinancialIntel')
    expect(c.recentDirs).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'])
    expect(c.tray).toEqual({ closeToTray: true, launchAtLogin: true, notified: false, autostartAsked: false })
    expect(c.updates).toMatchObject({ prefs: { autoCheck: false, autoDownload: true }, pending: null, token: null })

    await fs.writeFile(join(dir, 'config.json'), '{ "dataDir": ')
    const store = new ConfigStore(dir)
    const broken = await store.load()
    expect(broken.dataDir).toBeNull()
    expect(broken.tray.closeToTray).toBe(true)
    // The broken file kept aside for a look (B114), never only overwritten.
    expect(store.setAside).toMatch(/^config\.uszkodzony-.*\.json$/)
    expect(await fs.readFile(join(dir, store.setAside!), 'utf8')).toBe('{ "dataDir": ')
  })

  it('config.json nie do odczytu teraz (OneDrive, antywirus): domyślne tylko w pamięci, plik nigdy nie nadpisany; zmiany z tej chwili dochodzą pole po polu (B114)', async () => {
    const dir = await configDir()
    // Unreadable as a file (another error than "missing"): a folder stands for a locked file.
    await fs.mkdir(join(dir, 'config.json'))
    await fs.writeFile(join(dir, 'config.json', 'tu-jest-cos'), 'x')
    const store = new ConfigStore(dir)
    const c = await store.load()
    expect(store.loadFailed).toBeTruthy()
    expect(c.dataDir).toBeNull()
    // A change in this session stays in memory – the settings on the disk are not replaced by the defaults.
    const after = await store.update({ backupDirOverride: 'D:/Kopie' })
    expect(after.backupDirOverride).toBe('D:/Kopie')
    // The tray's object made from the defaults: only the field changed counts later.
    await store.update({ tray: { ...store.get().tray, closeToTray: false } })
    await store.updateUpdates({ pending: { version: '9.9.9', notes: '', file: 'x.update', sha256: 'abc', mode: 'portable' } })
    expect((await fs.stat(join(dir, 'config.json'))).isDirectory()).toBe(true)
    // Readable again: read for real – the changes made meanwhile put onto it, field by field – and written.
    await fs.rm(join(dir, 'config.json'), { recursive: true })
    await fs.writeFile(join(dir, 'config.json'), JSON.stringify({ dataDir: 'D:/OneDrive/FinancialIntel', tray: { closeToTray: true, launchAtLogin: true, notified: true } }))
    const read = await store.load()
    expect(store.loadFailed).toBeNull()
    expect(read).toMatchObject({ dataDir: 'D:/OneDrive/FinancialIntel', backupDirOverride: 'D:/Kopie', tray: { closeToTray: false, launchAtLogin: true, notified: true }, updates: { pending: { version: '9.9.9' } } })
    expect(JSON.parse(await fs.readFile(join(dir, 'config.json'), 'utf8'))).toMatchObject({ dataDir: 'D:/OneDrive/FinancialIntel', backupDirOverride: 'D:/Kopie', tray: { closeToTray: false, launchAtLogin: true } })
    await store.update({ backupDirOverride: 'E:/Kopie' })
    expect(JSON.parse(await fs.readFile(join(dir, 'config.json'), 'utf8'))).toMatchObject({ dataDir: 'D:/OneDrive/FinancialIntel', backupDirOverride: 'E:/Kopie' })
  })

  it('pobrana aktualizacja czeka w pending; ostatnie foldery: nowy na początku, bez powtórzeń, najwyżej 8', async () => {
    const dir = await configDir()
    const config = new ConfigStore(dir)
    await config.load()
    const pending = { version: '0.2.0', file: 'C:/x.exe', sha256: 'ab', mode: 'portable' as const, notes: 'Nowości' }
    await config.updateUpdates({ pending })
    for (let i = 0; i < 10; i++) await config.rememberDir(`D:/dane${i}`)
    await config.rememberDir('D:/dane5')
    const back = await new ConfigStore(dir).load()
    expect(back.updates.pending).toMatchObject(pending)
    expect(back.dataDir).toBe('D:/dane5')
    expect(back.recentDirs).toEqual(['D:/dane5', 'D:/dane9', 'D:/dane8', 'D:/dane7', 'D:/dane6', 'D:/dane4', 'D:/dane3', 'D:/dane2'])
  })

  it('szybkie zapisy po sobie: na dysku zawsze najnowszy stan', async () => {
    const dir = await configDir()
    const config = new ConfigStore(dir)
    await config.load()
    await Promise.all([
      config.update({ tray: { closeToTray: false, launchAtLogin: false, notified: false } }),
      config.update({ window: { width: 1200, height: 800, maximized: false } }),
      config.update({ tray: { closeToTray: false, launchAtLogin: false, notified: true } })
    ])
    const back = await new ConfigStore(dir).load()
    expect(back.tray).toEqual({ closeToTray: false, launchAtLogin: false, notified: true, autostartAsked: false })
    expect(back.window).toEqual({ width: 1200, height: 800, maximized: false })
  })
})

describe('ostatnia znana kopia (D149)', () => {
  const same = (a: string, b: string) => a === b
  const A = 'D:/Kopie/Budzet'
  const B = 'D:/Kopie/Probny'

  it('osobno dla każdego folderu kopii – drugi folder danych nie zastępuje pierwszego', () => {
    const one = lastBackupsAfter([], A, 1000, same)!
    expect(lastBackupsAfter(one, B, 500, same)).toEqual([{ dir: B, mtimeMs: 500 }, { dir: A, mtimeMs: 1000 }])
  })

  it('starsza lista skończona później nie cofa czasu – zapis tylko nowszej kopii', () => {
    const list = [{ dir: A, mtimeMs: 1000 }]
    expect(lastBackupsAfter(list, A, 900, same)).toBeNull()
    expect(lastBackupsAfter(list, A, 1000, same)).toBeNull()
    expect(lastBackupsAfter(list, A, 1100, same)).toEqual([{ dir: A, mtimeMs: 1100 }])
  })

  it('zapisana w config.json i czytana po ponownym starcie; uszkodzona – pominięta', async () => {
    const dir = await configDir()
    const config = new ConfigStore(dir)
    await config.load()
    await config.update({ lastBackups: [{ dir: A, mtimeMs: 1_790_000_000_000 }] })
    expect((await new ConfigStore(dir).load()).lastBackups).toEqual([{ dir: A, mtimeMs: 1_790_000_000_000 }])
    await fs.writeFile(config.file, JSON.stringify({ lastBackups: [{ dir: '', mtimeMs: 1 }, null, { dir: A, mtimeMs: 'wczoraj' }] }))
    expect((await new ConfigStore(dir).load()).lastBackups).toEqual([])
  })

  it('config.json nie do odczytu na starcie: po odczycie wpisy z pliku zostają, dla tego samego folderu wygrywa nowsza kopia', async () => {
    const dir = await configDir()
    // Unreadable (a folder stands for a file held by an antivirus).
    await fs.mkdir(join(dir, 'config.json'))
    const config = new ConfigStore(dir, 0, 60_000)
    await config.load()
    expect(config.loadFailed).toBeTruthy()
    const seen = async (backups: string, ms: number) => config.update({ lastBackups: lastBackupsAfter(config.get().lastBackups ?? [], backups, ms, same)! })
    await seen(A, 5000)
    await seen(B, 300)
    await seen(B, 400)
    await fs.rm(join(dir, 'config.json'), { recursive: true })
    const C = 'E:/Kopie'
    await fs.writeFile(
      join(dir, 'config.json'),
      JSON.stringify({
        lastBackups: [
          { dir: C, mtimeMs: 100 },
          { dir: A, mtimeMs: 1000 },
          { dir: B, mtimeMs: 900 }
        ]
      })
    )
    await config.load()
    const byDir = (list: ReadonlyArray<{ dir: string; mtimeMs: number }>) => Object.fromEntries(list.map((b) => [b.dir, b.mtimeMs]))
    // The other folder stays, this session's newer backup of A wins, the file's newer one of B is not taken back.
    expect(config.get().lastBackups).toHaveLength(3)
    expect(byDir(config.get().lastBackups!)).toEqual({ [A]: 5000, [B]: 900, [C]: 100 })
    expect(byDir(JSON.parse(await fs.readFile(config.file, 'utf8')).lastBackups)).toEqual({ [A]: 5000, [B]: 900, [C]: 100 })
  })
})

describe('newestPerDir (review R3 – one backup folder by two spellings)', () => {
  it('matches folders with the given comparison, so one folder never takes two places', () => {
    const caseless = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
    expect(newestPerDir([{ dir: 'd:\\kopie', mtimeMs: 300 }], [{ dir: 'D:\\Kopie', mtimeMs: 900 }], caseless)).toEqual([{ dir: 'D:\\Kopie', mtimeMs: 900 }])
  })
  it('by default treats a trailing slash as the same folder', () => {
    expect(newestPerDir([{ dir: '/tmp/kopie/', mtimeMs: 300 }], [{ dir: '/tmp/kopie', mtimeMs: 900 }])).toEqual([{ dir: '/tmp/kopie', mtimeMs: 900 }])
  })
})
