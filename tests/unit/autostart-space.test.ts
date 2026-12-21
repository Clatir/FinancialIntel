// adapted from RD tests/unit/autostart.test.ts @ cee1937e
/**
 * „Uruchamiaj z systemem” on Windows with a space in the exe's path (dryf 21.12.2026, items 1–2): Electron cuts the `path`
 * of `getLoginItemSettings` at the first space unless it is in quotes, and the Run entry holds
 * `"…\Financial Intel\Financial Intel.exe" --hidden` – with the bare path `launchItems` was empty: the switch read „off”
 * with the entry there, switching off removed nothing, and every start wrote the entry again, enabled (Task Manager's
 * „off” undone). The rules' own tests (`n5-ap28-autostart.test.ts`) hand them ready `items`, so they never saw it.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const INSTALLED = 'C:\\Users\\Kapitan\\AppData\\Local\\Programs\\Financial Intel\\Financial Intel.exe'
const PORTABLE = 'C:\\Users\\Jan Kowalski\\Pobrane\\Financial-Intel-portable.exe'

/** The part of Electron that matters here: the Run key as Electron reads and writes it (`path` told as a command line). */
const reg = vi.hoisted(() => {
  const state = { run: new Map<string, string>(), approved: new Map<string, boolean>(), sets: 0 }
  /** The program of a command line as Windows parses it: in quotes up to the closing one, else up to the first space. */
  const program = (cmd: string): string => (cmd.startsWith('"') ? cmd.slice(1, cmd.indexOf('"', 1)) : (cmd.split(' ')[0] ?? ''))
  const argsOf = (cmd: string): string[] => (cmd.startsWith('"') ? cmd.slice(cmd.indexOf('"', 1) + 1) : cmd.split(' ').slice(1).join(' ')).split(' ').filter(Boolean)
  return {
    state,
    getLoginItemSettings: (o?: { path: string; args?: string[] }) => {
      const wanted = program(o?.path ?? '').toLowerCase()
      const launchItems = [...state.run].flatMap(([name, cmd]) =>
        program(cmd).toLowerCase() === wanted ? [{ name, path: program(cmd), args: argsOf(cmd), scope: 'user', enabled: state.approved.get(name) ?? true }] : []
      )
      return { openAtLogin: launchItems.some((i) => i.args.join(' ') === (o?.args ?? []).join(' ')), launchItems }
    },
    setLoginItemSettings: (o: { openAtLogin: boolean; enabled?: boolean; name: string; path: string; args?: string[] }) => {
      state.sets++
      if (!o.openAtLogin) return void state.run.delete(o.name)
      state.run.set(o.name, [`"${o.path}"`, ...(o.args ?? [])].join(' '))
      // Electron: `enabled` defaults to true – the startup approval set again.
      state.approved.set(o.name, o.enabled ?? true)
    }
  }
})

vi.mock('electron', () => ({
  app: { isPackaged: true, getLoginItemSettings: reg.getLoginItemSettings, setLoginItemSettings: reg.setLoginItemSettings },
  Menu: {},
  Notification: {},
  Tray: class {},
  nativeImage: {}
}))
vi.mock('../../resources/icon.png?asset', () => ({ default: 'icon.png' }))

const { applyLoginItem, loginState } = await import('../../src/main/tray')

const real = { platform: process.platform, execPath: process.execPath, portable: process.env.PORTABLE_EXECUTABLE_FILE, userData: process.env.FI_USER_DATA }
beforeAll(() => {
  Object.defineProperty(process, 'platform', { value: 'win32' })
  Object.defineProperty(process, 'execPath', { value: INSTALLED })
  // The app's own profile: a test profile (FI_USER_DATA) never looks at the Run key.
  delete process.env.FI_USER_DATA
})
afterAll(() => {
  Object.defineProperty(process, 'platform', { value: real.platform })
  Object.defineProperty(process, 'execPath', { value: real.execPath })
  if (real.userData !== undefined) process.env.FI_USER_DATA = real.userData
  if (real.portable !== undefined) process.env.PORTABLE_EXECUTABLE_FILE = real.portable
  else delete process.env.PORTABLE_EXECUTABLE_FILE
})
beforeEach(() => {
  reg.state.run.clear()
  reg.state.approved.clear()
  reg.state.sets = 0
  delete process.env.PORTABLE_EXECUTABLE_FILE
})

const logs: string[] = []
const log = (_level: 'info' | 'warn', msg: string) => void logs.push(msg)
const prefs = (launchAtLogin: boolean) => ({ closeToTray: true, launchAtLogin, notified: false })

describe('Uruchamiaj z systemem – ścieżka ze spacją (dryf 1–2)', () => {
  it('włączenie: wpis Run zapisany i odczytany – przełącznik „włączony”, bez notki o Menedżerze zadań', () => {
    applyLoginItem(prefs(true), log, true)
    expect(reg.state.run.get('Financial Intel')).toBe(`"${INSTALLED}" --hidden`)
    expect(loginState()).toEqual({ loginEntry: true, loginDisabled: false })
  })

  it('wyłączenie tutaj usuwa wpis Run – aplikacja nie startuje już z Windows', () => {
    applyLoginItem(prefs(true), log, true)
    applyLoginItem(prefs(false), log, true)
    expect(reg.state.run.has('Financial Intel')).toBe(false)
    expect(loginState()).toEqual({ loginEntry: false, loginDisabled: false })
  })

  it('wyłączony w Menedżerze zadań: przełącznik to mówi, a start go nie włącza z powrotem', () => {
    applyLoginItem(prefs(true), log, true)
    reg.state.approved.set('Financial Intel', false)
    expect(loginState()).toEqual({ loginEntry: false, loginDisabled: true })
    reg.state.sets = 0
    // A start of the app with the setting on.
    applyLoginItem(prefs(true), log, false)
    expect(reg.state.sets).toBe(0)
    expect(reg.state.approved.get('Financial Intel')).toBe(false)
    // Switched on here: written enabled again (przegląd 4 N5).
    applyLoginItem(prefs(true), log, true)
    expect(reg.state.approved.get('Financial Intel')).toBe(true)
    expect(loginState()).toEqual({ loginEntry: true, loginDisabled: false })
  })

  it('start z wpisem tego exe (także inna wielkość liter) niczego nie zapisuje', () => {
    reg.state.run.set('Financial Intel', `"${INSTALLED.toLowerCase()}" --hidden`)
    applyLoginItem(prefs(true), log, false)
    expect(reg.state.sets).toBe(0)
    expect(loginState().loginEntry).toBe(true)
  })

  it('kopia przenośna (PORTABLE_EXECUTABLE_FILE ze spacją): własny wpis odczytany i usuwany, wpis zainstalowanej zostaje', () => {
    reg.state.run.set('Financial Intel', `"${INSTALLED}" --hidden`)
    process.env.PORTABLE_EXECUTABLE_FILE = PORTABLE
    applyLoginItem(prefs(true), log, true)
    expect(reg.state.run.get('Financial Intel (portable)')).toBe(`"${PORTABLE}" --hidden`)
    expect(loginState()).toEqual({ loginEntry: true, loginDisabled: false })
    reg.state.sets = 0
    applyLoginItem(prefs(true), log, false)
    expect(reg.state.sets).toBe(0)
    applyLoginItem(prefs(false), log, true)
    expect(reg.state.run.has('Financial Intel (portable)')).toBe(false)
    expect(reg.state.run.get('Financial Intel')).toBe(`"${INSTALLED}" --hidden`)
    expect(loginState().loginEntry).toBe(false)
  })
})

describe('ścieżka wpisu w cudzysłowie (dryf 1–2)', () => {
  it('odczyt pyta o exe w cudzysłowie; ścieżka wpisu w cudzysłowie to ten sam exe – stan, wyłączenie i start', async () => {
    const { loginEntryDisabled, loginEntryOf, loginItemWrites, loginReadPath } = await import('../../src/main/loginItem')
    expect(loginReadPath(INSTALLED)).toBe(`"${INSTALLED}"`)
    // Should Electron give the path back as the command line has it: still this exe's entry.
    const quoted = { name: 'Financial Intel', path: `"${INSTALLED.toUpperCase()}"`, args: ['--hidden'] }
    const base = { ownProfile: true, windows: true, path: INSTALLED }
    expect(loginEntryOf({ ...base, items: [quoted] })).toBe(true)
    expect(loginEntryDisabled({ ...base, items: [{ ...quoted, enabled: false }] })).toBe(true)
    const ctx = { ...base, name: 'Financial Intel', args: ['--hidden'], items: [quoted] }
    expect(loginItemWrites({ ...ctx, want: true, changed: false })).toEqual([])
    expect(loginItemWrites({ ...ctx, want: false, changed: true })).toEqual([{ openAtLogin: false, name: 'Financial Intel', path: INSTALLED, args: ['--hidden'] }])
  })
})
