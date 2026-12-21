// adapted from ICTTJ tests/fs/config.test.ts @ 08f5ae5 (+ f014105, 09aa5a3: BOM)
/**
 * config.json after Notepad and after an exit in the middle of a write (dryf 21.12.2026, items 7, 10, 14): a byte order
 * mark is no broken file (before: set aside, the app on the defaults – no data folder, no GitHub token, no ICTTJ);
 * missing or broken, the settings come from the newest whole `.config.json.tmp-*` and the orphans go once it is read –
 * never while it is not readable (B114); `flush()` writes before the process ends, also a write waiting for its retry.
 */
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it, vi } from 'vitest'

// config.json refused for writing (an antivirus holds it – US.33) while `on`.
const refuse = vi.hoisted(() => ({ on: false }))
vi.mock('../../src/main/datastore/atomic', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../../src/main/datastore/atomic')>()
  return {
    ...mod,
    writeFileAtomic: (...args: Parameters<typeof mod.writeFileAtomic>) =>
      refuse.on && args[0].endsWith('config.json')
        ? Promise.reject(Object.assign(new Error(`EPERM: operation not permitted, rename '${args[0]}.tmp'`), { code: 'EPERM' }))
        : mod.writeFileAtomic(...args)
  }
})

const { ConfigStore } = await import('../../src/main/config')

const dirs: string[] = []
async function configDir(): Promise<string> {
  const dir = await fs.mkdtemp(join(tmpdir(), 'fi-config-rec-'))
  dirs.push(dir)
  return dir
}

afterEach(async () => {
  refuse.on = false
  for (const d of dirs.splice(0)) await fs.rm(d, { recursive: true, force: true })
})

const saved = {
  dataDir: 'D:/OneDrive/FinancialIntel',
  recentDirs: ['D:/OneDrive/FinancialIntel'],
  backupDirOverride: 'E:/Kopie',
  updates: { prefs: { autoCheck: true, autoDownload: true }, pending: null, lastRunVersion: '1.24.5', token: 'github_pat_secret_token', tokenEncrypted: false },
  tray: { closeToTray: true, launchAtLogin: true, notified: true },
  ictj: { dir: 'D:/OneDrive/Dziennik', exe: null }
}
const temps = async (dir: string) => (await fs.readdir(dir)).filter((n) => n.includes('.tmp-'))
const asides = async (dir: string) => (await fs.readdir(dir)).filter((n) => n.includes('uszkodzony'))
const onDisk = async (dir: string) => JSON.parse(await fs.readFile(join(dir, 'config.json'), 'utf8')) as typeof saved & { window?: unknown }
const BOM = String.fromCharCode(0xfeff)

describe('config.json z BOM (dryf 10)', () => {
  it('zapisany Notatnikiem („UTF-8 z BOM”) – wczytany z ustawieniami, nie odłożony', async () => {
    const dir = await configDir()
    await fs.writeFile(join(dir, 'config.json'), `${BOM}${JSON.stringify(saved, null, 2)}\n`, 'utf8')
    const config = new ConfigStore(dir)
    const loaded = await config.load()
    expect(loaded.dataDir).toBe(saved.dataDir)
    expect(loaded.updates.token).toBe('github_pat_secret_token')
    expect(loaded.ictj.dir).toBe('D:/OneDrive/Dziennik')
    expect(config.setAside).toBeNull()
    expect(await asides(dir)).toEqual([])
  })
})

describe('config.json po wyjściu w trakcie zapisu (dryf 7, 14)', () => {
  it('brak config.json, trzy pliki .tmp-: ustawienia z nowszego poprawnego (ucięty pominięty), zapisane jako config.json, zero .tmp-', async () => {
    const dir = await configDir()
    const older = join(dir, '.config.json.tmp-1a2b3c4d')
    const newer = join(dir, '.config.json.tmp-5e6f7a8b')
    const truncated = join(dir, '.config.json.tmp-9c0d1e2f')
    await fs.writeFile(older, JSON.stringify({ ...saved, dataDir: 'D:/Stary' }), 'utf8')
    await fs.writeFile(newer, JSON.stringify({ ...saved, window: { x: 1, y: 2, width: 1300, height: 900, maximized: true } }), 'utf8')
    // The newest one was cut off by the exit (never fully written).
    await fs.writeFile(truncated, '{"dataDir": "D:/Ucie', 'utf8')
    await fs.utimes(older, new Date('2026-11-01T10:00:00Z'), new Date('2026-11-01T10:00:00Z'))
    await fs.utimes(newer, new Date('2026-11-20T10:00:00Z'), new Date('2026-11-20T10:00:00Z'))
    await fs.utimes(truncated, new Date('2026-11-29T10:00:00Z'), new Date('2026-11-29T10:00:00Z'))

    const config = new ConfigStore(dir)
    const loaded = await config.load()
    expect(config.restoredFrom).toBe('.config.json.tmp-5e6f7a8b')
    expect(loaded.dataDir).toBe(saved.dataDir)
    expect(loaded.window).toEqual({ x: 1, y: 2, width: 1300, height: 900, maximized: true })
    expect(loaded.updates.token).toBe('github_pat_secret_token')
    expect(await temps(dir)).toEqual([])
    expect((await onDisk(dir)).dataDir).toBe(saved.dataDir)
  })

  it('uszkodzony config.json odłożony jako config.uszkodzony-<czas>.json, ustawienia z .tmp-', async () => {
    const dir = await configDir()
    const broken = '{"dataDir": "D:/OneDrive/FinancialIntel", "updates": {'
    await fs.writeFile(join(dir, 'config.json'), broken, 'utf8')
    await fs.writeFile(join(dir, '.config.json.tmp-aabbccdd'), JSON.stringify(saved), 'utf8')

    const config = new ConfigStore(dir)
    const loaded = await config.load()
    expect(loaded.updates.token).toBe('github_pat_secret_token')
    expect(loaded.backupDirOverride).toBe('E:/Kopie')
    expect(config.setAside).toMatch(/^config\.uszkodzony-.*\.json$/)
    expect(config.restoredFrom).toBe('.config.json.tmp-aabbccdd')
    expect(await asides(dir)).toEqual([config.setAside])
    expect(await fs.readFile(join(dir, config.setAside!), 'utf8')).toBe(broken)
    expect(await temps(dir)).toEqual([])
    expect((await onDisk(dir)).updates.token).toBe('github_pat_secret_token')
  })

  it('poprawny config.json wygrywa z osieroconymi .tmp-, które znikają po wczytaniu', async () => {
    const dir = await configDir()
    await fs.writeFile(join(dir, 'config.json'), JSON.stringify(saved), 'utf8')
    await fs.writeFile(join(dir, '.config.json.tmp-01234567'), JSON.stringify({ ...saved, dataDir: 'D:/Inny' }), 'utf8')
    await fs.writeFile(join(dir, '.config.json.tmp-89abcdef'), '', 'utf8')
    // Not config.json's: another file's temp stays.
    await fs.writeFile(join(dir, '.inny.json.tmp-01234567'), '{}', 'utf8')
    const config = new ConfigStore(dir)
    expect((await config.load()).dataDir).toBe(saved.dataDir)
    expect(config.restoredFrom).toBeNull()
    expect(await temps(dir)).toEqual(['.inny.json.tmp-01234567'])
  })

  it('config.json nie do odczytu (B114): pliki .tmp- zostają, nic nie wzięte ani nie zapisane', async () => {
    const dir = await configDir()
    // Unreadable as a file (another error than "missing"): a folder stands for a locked file.
    await fs.mkdir(join(dir, 'config.json'))
    await fs.writeFile(join(dir, '.config.json.tmp-aabbccdd'), JSON.stringify(saved), 'utf8')
    const config = new ConfigStore(dir)
    const loaded = await config.load()
    expect(config.loadFailed).toBeTruthy()
    expect(config.restoredFrom).toBeNull()
    expect(loaded.dataDir).toBeNull()
    expect(await temps(dir)).toEqual(['.config.json.tmp-aabbccdd'])
  })

  it('ustawienia z .tmp-, ale config.json odmawia zapisu: plik .tmp- zostaje (jedyna kopia), zapis ponawia się sam', async () => {
    const dir = await configDir()
    await fs.writeFile(join(dir, '.config.json.tmp-aabbccdd'), JSON.stringify(saved), 'utf8')
    refuse.on = true
    const config = new ConfigStore(dir, 0, 40)
    expect((await config.load()).updates.token).toBe('github_pat_secret_token')
    expect(await temps(dir)).toEqual(['.config.json.tmp-aabbccdd'])
    refuse.on = false
    await expect.poll(async () => (await onDisk(dir).catch(() => null))?.updates.token, { timeout: 5000, interval: 25 }).toBe('github_pat_secret_token')
  })
})

describe('config.flush() przed wyjściem (dryf 7, 14)', () => {
  it('update() bez await + flush(): plik ma nowe granice okna i flagę zasobnika, zero .tmp-', async () => {
    const dir = await configDir()
    await fs.writeFile(join(dir, 'config.json'), JSON.stringify(saved), 'utf8')
    // A slow disk: each write waits a moment first.
    const config = new ConfigStore(dir, 50)
    await config.load()
    void config.update({ window: { x: 5, y: 6, width: 1400, height: 950, maximized: false } })
    void config.update({ tray: { ...config.get().tray, notified: false } })
    await config.flush()
    const after = await onDisk(dir)
    expect(after.window).toEqual({ x: 5, y: 6, width: 1400, height: 950, maximized: false })
    expect(after.tray.notified).toBe(false)
    expect(await temps(dir)).toEqual([])
  })

  it('zapis czekający na ponowienie (config.json był zajęty) – flush() próbuje go od razu', async () => {
    const dir = await configDir()
    await fs.writeFile(join(dir, 'config.json'), JSON.stringify(saved), 'utf8')
    // The retry would come in a minute – the process ends before.
    const config = new ConfigStore(dir, 0, 60_000)
    await config.load()
    refuse.on = true
    await config.update({ window: { x: 7, y: 8, width: 1200, height: 800, maximized: false } }).catch(() => undefined)
    expect((await onDisk(dir)).window).toBeUndefined()
    refuse.on = false
    await config.flush()
    expect((await onDisk(dir)).window).toEqual({ x: 7, y: 8, width: 1200, height: 800, maximized: false })
  })

  it('config.json nie do odczytu (B114): flush() od razu, plik nienadpisany', async () => {
    const dir = await configDir()
    await fs.mkdir(join(dir, 'config.json'))
    const config = new ConfigStore(dir)
    await config.load()
    void config.update({ window: { x: 1, y: 1, width: 1100, height: 720, maximized: false } })
    expect(await Promise.race([config.flush().then(() => 'flushed'), new Promise((r) => setTimeout(() => r('hung'), 200))])).toBe('flushed')
    expect((await fs.stat(join(dir, 'config.json'))).isDirectory()).toBe(true)
  })
})
