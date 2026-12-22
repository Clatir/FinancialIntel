/**
 * Machine acceptance of Financial Intel (odbiór maszynowy, 21.12.2026): what the Cowork virtual machine of
 * docs/audyt/maszyna.md was to check, done by a script on Linux under Xvfb – the built app (out/) driven by Playwright
 * `_electron`, the system clock of the app moved with libfaketime (wall clock only, the monotonic clock untouched – as
 * a clock changed in Windows' settings), Windows notifications, the tray and global shortcuts recorded in the main
 * process (hook.cjs). Synthetic data only. Never part of CI or `npm test`:
 * `xvfb-run -a npx playwright test -c tests/odbior-maszynowy/playwright.config.ts [plik] --output <folder>`.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DateTime } from 'luxon'
import { _electron as electron, expect, type ElectronApplication, type Page } from '@playwright/test'

export interface Launched {
  app: ElectronApplication
  page: Page
  dataDir: string
  userData: string
  errors: string[]
}

export const FAKETIME_LIB = '/usr/lib/x86_64-linux-gnu/faketime/libfaketimeMT.so.1'
/** The persona's states made by tests/audyt/persona.spec.ts (FI_AUDIT_LAB) – synthetic. */
export const LAB = process.env.FI_AUDIT_LAB ?? '/home/user/fi-lab'
/** Screenshots for the report (only failing / partial points and the 1024 px decision are committed). */
export const IMG = resolve('docs', 'odbior-maszynowy', 'img')
/** Working screenshots and notes of a run (not committed). */
export const WORK = process.env.FI_ODBIOR_WORK ?? join(tmpdir(), 'fi-odbior')

export interface Note {
  title: string
  body: string
  silent: boolean
  at: string
}

export interface Machine extends Launched {
  /** Moves the app's wall clock (Warsaw local time, 'YYYY-MM-DD HH:MM:SS'); it ticks on from there. */
  setClock(local: string): void
  notes(): Promise<Note[]>
  clearNotes(): Promise<void>
  /** Emits 'click' on the n-th recorded notification (the first matching a title when a string is given). */
  clickNote(which: number | string | RegExp): Promise<void>
  tooltip(): Promise<string | null>
  menuLabels(): Promise<string[]>
  clickMenu(label: string): Promise<void>
  /** Clicks the tray icon. */
  trayClick(): Promise<void>
  shortcuts(): Promise<Array<{ accel: string; ok: boolean | string }>>
  /** Calls the callback of a registered global shortcut (what the system does on the key press). */
  pressShortcut(accel: string): Promise<boolean>
  windows(): Promise<Array<{ title: string; visible: boolean; focused: boolean; url: string; bounds: Electron.Rectangle; skipTaskbar?: boolean }>>
  closeToTray(): Promise<void>
  shot(name: string, toImg?: boolean): Promise<string>
  stop(): Promise<void>
}

export interface MachineOptions {
  dataDir?: string
  userData?: string
  clock: string
  hidden?: boolean
  usePreset?: boolean
  env?: Record<string, string>
  prefs?: Record<string, unknown>
  /** config.json written before the start (when absent) – the machine's preferences. */
  config?: Record<string, unknown>
  machine?: string
}

/**
 * libfaketime's line for a Warsaw local time: an offset from the real clock in seconds. Not „@<time>” – with
 * FAKETIME_DONT_RESET that gives the time written plus the time the process has run (found by the `powiad` group:
 * 17:58 written after 77 s running → 17:59:17), so a long run drifted by its length.
 */
const fakeLine = (local: string) => {
  const target = DateTime.fromSQL(local, { zone: 'Europe/Warsaw' })
  if (!target.isValid) throw new Error(`Zły zegar: ${local}`)
  const offset = Math.round((target.toMillis() - Date.now()) / 1000)
  return `${offset >= 0 ? '+' : ''}${offset}\n`
}

export async function startMachine(o: MachineOptions): Promise<Machine> {
  const base = mkdtempSync(join(tmpdir(), 'fi-odbior-'))
  const userData = o.userData ?? join(base, 'userData')
  mkdirSync(userData, { recursive: true })
  const cfg = join(userData, 'config.json')
  if (!existsSync(cfg)) writeFileSync(cfg, JSON.stringify(o.config ?? { prefs: { sounds: { enabled: false }, ...o.prefs } }, null, 2))
  const clockFile = join(base, 'faketime.rc')
  writeFileSync(clockFile, fakeLine(o.clock))
  const env: Record<string, string> = {
    TZ: 'Europe/Warsaw',
    LANG: 'pl_PL.UTF-8',
    LD_PRELOAD: FAKETIME_LIB,
    FAKETIME_TIMESTAMP_FILE: clockFile,
    FAKETIME_NO_CACHE: '1',
    FAKETIME_DONT_RESET: '1',
    FAKETIME_DONT_FAKE_MONOTONIC: '1',
    // As released: the first freeze 3 min after the opening, 1 min of quiet (T199) – a point may shorten it.
    FI_FREEZE_AFTER_OPEN_MS: String(3 * 60_000),
    FI_FREEZE_QUIET_MS: String(60_000),
    FI_ICTJ_LAUNCH: 'dry',
    FI_ICTJ_APPDATA: join(base, 'ictj-appdata'),
    FI_DOWNLOADS_DIR: join(base, 'Pobrane'),
    ...o.env
  }
  mkdirSync(env.FI_DOWNLOADS_DIR!, { recursive: true })
  const dataDir = o.dataDir ?? join(base, 'FinancialIntel')
  const fullEnv: Record<string, string> = {
    ...(process.env as Record<string, string>),
    FI_USER_DATA: userData,
    FI_DATA_DIR: dataDir,
    FI_MACHINE_NAME: o.machine ?? 'ODBIOR-PC',
    FI_DEFAULT_DATA_DIR: join(base, 'Dokumenty', 'FinancialIntel'),
    FI_UPDATE_URL: 'http://127.0.0.1:9',
    FI_UPDATE_CHECK_DELAY_MS: '3600000',
    FI_WIZARD_AUTO: '0',
    ELECTRON_DISABLE_SECURITY_WARNINGS: 'true',
    ...env
  }
  delete fullEnv.ELECTRON_RENDERER_URL
  if (o.usePreset === false) delete fullEnv.FI_DATA_DIR
  // The hook before the app's code: Playwright's own loader comes first the same way (`-r`).
  const app = await electron.launch({
    args: ['-r', resolve('tests', 'odbior-maszynowy', 'hook.cjs'), resolve('.'), '--no-sandbox', ...(o.hidden ? ['--hidden'] : [])],
    env: fullEnv
  })
  const page = await app.firstWindow()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`)
  })
  await page.waitForLoadState('domcontentloaded')
  if (!o.hidden)
    await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.isVisible())), { timeout: 30_000 }).toBe(true)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const l: Launched = { app, page, dataDir, userData, errors }
  const ev = <T>(fn: (g: any, arg: any) => T, arg?: unknown) =>
    l.app.evaluate((_e, [src, a]) => {
      // eslint-disable-next-line no-new-func
      const f = new Function('g', 'arg', `return (${src})(g, arg)`) as (g: unknown, a: unknown) => T
      return f((globalThis as any).__odbior, a)
    }, [fn.toString(), arg] as const)
  const m: Machine = {
    ...l,
    setClock: (local) => writeFileSync(clockFile, fakeLine(local)),
    notes: () => ev((g) => g.notes.map((n: any) => ({ title: n.title, body: n.body, silent: n.silent, at: n.at }))),
    clearNotes: async () => {
      await ev((g) => {
        g.notes.length = 0
      })
    },
    clickNote: async (which) => {
      const notes = await m.notes()
      const i = typeof which === 'number' ? which : notes.findIndex((n) => (typeof which === 'string' ? n.title === which : which.test(`${n.title}\n${n.body}`)))
      if (i < 0 || i >= notes.length) throw new Error(`Brak powiadomienia ${String(which)}: ${JSON.stringify(notes)}`)
      await ev((g, i) => g.notes[i].obj.emit('click'), i)
    },
    tooltip: () => ev((g) => (g.tooltips.length ? g.tooltips[g.tooltips.length - 1].text : null)),
    menuLabels: () => ev((g) => (g.menus.length ? g.menus[g.menus.length - 1].items.map((x: any) => (x.type === 'separator' ? '---' : x.label)) : [])),
    clickMenu: async (label) => {
      const ok = await ev((g, label) => {
        const item = g.menus[g.menus.length - 1]?.items.find((x: any) => x.label === label)
        if (!item) return false
        item.click()
        return true
      }, label)
      if (!ok) throw new Error(`Brak pozycji menu zasobnika „${label}”: ${JSON.stringify(await m.menuLabels())}`)
    },
    trayClick: async () => {
      await ev((g) => g.tray.emit('click'))
    },
    shortcuts: () => ev((g) => g.shortcuts.map((s: any) => ({ accel: s.accel, ok: s.ok }))),
    pressShortcut: (accel) =>
      ev((g, accel) => {
        const cb = g.shortcutCallbacks[accel]
        if (!cb) return false
        cb()
        return true
      }, accel),
    windows: () =>
      l.app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows().map((w) => ({ title: w.getTitle(), visible: w.isVisible(), focused: w.isFocused(), url: w.webContents.getURL(), bounds: w.getBounds() }))
      ),
    closeToTray: async () => {
      await l.app.evaluate(({ BrowserWindow }) => {
        const w = BrowserWindow.getAllWindows().find((x) => !/quick/.test(x.webContents.getURL()) && x.isVisible())
        w?.close()
      })
    },
    shot: async (name, toImg = false) => {
      const dir = toImg ? IMG : join(WORK, 'zrzuty')
      mkdirSync(dir, { recursive: true })
      const path = join(dir, `${name}.png`)
      await l.page.screenshot({ path })
      return path
    },
    stop: async () => {
      // „Zakończ” from the tray – the app's own quit (saves first).
      try {
        await m.clickMenu('Zakończ')
        await expect.poll(() => l.app.process().exitCode !== null || l.app.process().killed, { timeout: 40_000 }).toBe(true)
      } catch {
        await l.app.close().catch(() => l.app.process().kill('SIGKILL'))
      }
    }
  }
  return m
}

/** A copy of a persona state for one point (its own folder – the state stays as generated). */
export function useState(state: string, run: string): { dataDir: string; ictjDir?: string; persona: Persona } {
  const src = join(LAB, 'stany', state)
  if (!existsSync(join(src, 'fi.json'))) throw new Error(`Brak stanu ${state} w ${LAB} – najpierw tests/audyt/persona.spec.ts`)
  const dir = join(WORK, 'przebiegi', run)
  rmSync(dir, { recursive: true, force: true })
  const dataDir = join(dir, 'dane')
  cpSync(src, dataDir, { recursive: true })
  let ictjDir: string | undefined
  const ictj = join(LAB, 'stany', `ictj-${state}`)
  if (existsSync(ictj)) {
    ictjDir = join(dir, 'ictj')
    cpSync(ictj, ictjDir, { recursive: true })
  }
  const persona = JSON.parse(readFileSync(join(LAB, 'stany', `${state}.persona.json`), 'utf8')) as Persona
  return { dataDir, ictjDir, persona }
}

export interface Persona {
  anchor: string
  start: string
  historyEnd: string
}

/** Visible text of the window (or a part of it). */
export async function text(page: Page, selector = 'body'): Promise<string> {
  return (await page.locator(selector).first().innerText()).replace(/\u00a0/g, ' ')
}

/** A line of the point's log in WORK (read when writing wyniki.json). */
export function log(point: string, line: string): void {
  mkdirSync(join(WORK, 'log'), { recursive: true })
  writeFileSync(join(WORK, 'log', `${point}.log`), `${new Date().toISOString()} ${line}\n`, { flag: 'a' })
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export type { ElectronApplication, Page }
