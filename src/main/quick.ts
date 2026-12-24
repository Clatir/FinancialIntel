/**
 * The quick entry (spec, „Szybki wpis”, D46): a small window over all others, opened by a global shortcut (default
 * Ctrl+Alt+B, per computer) or from the tray. It is created hidden at the start, so the shortcut shows it at once. The
 * window draws what the main window sends (categories, today's energy, the officer's hints) and gives the typed
 * operation back to it: the main window owns the data and saves it.
 */
import { BrowserWindow, globalShortcut, ipcMain, screen, type IpcMainInvokeEvent, type Rectangle } from 'electron'
import type { QuickAction, QuickData, QuickResult } from '@shared/api'
import { THEME_TOKENS } from '@shared/theme'

export interface QuickDeps {
  main: () => BrowserWindow | null
  /** Bring the main window up („Pełny formularz” goes on there). */
  showMain?: () => void
  preload: string
  /** Load the renderer with `?quick=1`. */
  load: (win: BrowserWindow) => Promise<void>
  devUrl: string | null
  /** This computer's size of the windows (F30): the window grows with its content. */
  zoom?: () => number
  /** The window's ground in the mode drawn (D114) – its panel's colour. */
  ground?: () => string
  log: (level: 'info' | 'warn', msg: string, e?: unknown) => void
}

/** The window's size at 100 %: the short form's (W2); its height then follows what the form shows (`fi:quickFit`). */
const WIDTH = 440
const HEIGHT = 418
/** The least and the most a form may ask for – the display it is on limits it further (`fit`). */
const HEIGHTS = [200, 2000] as const

/** A place `v` of something `size` long kept within `from` … `from + length` (longer than it – at its start). */
const inside = (v: number, from: number, size: number, length: number): number => Math.round(Math.min(Math.max(v, from), from + Math.max(0, length - size)))

const NO_MAIN = 'Główne okno nie działa – otwórz aplikację.'

export class QuickEntry {
  private win: BrowserWindow | null = null
  private ready = false
  private shown = false
  private accelerator = ''
  private registered = false
  /** The shortcut config.json had before the start replaced it (it took a Polish letter – B29): told to the window once. */
  replaced: string | null = null
  private height = HEIGHT

  constructor(private readonly d: QuickDeps) {
    const fromMain = (e: IpcMainInvokeEvent) => {
      const main = d.main()
      return !!main && !main.isDestroyed() && e.sender === main.webContents
    }
    const fromQuick = (e: IpcMainInvokeEvent) => !!this.win && !this.win.isDestroyed() && e.sender === this.win.webContents
    ipcMain.handle('fi:quickOpen', (e) => {
      if (fromMain(e)) this.show(true)
    })
    ipcMain.handle('fi:quickData', (e, data: QuickData | null) => {
      if (fromMain(e)) this.send('fi:quickData', data)
    })
    ipcMain.handle('fi:quickResult', (e, result: QuickResult) => {
      if (!fromMain(e)) return
      this.send('fi:quickResult', result)
      // The draft is in the editor of Operacje now (D6): that window in front.
      if (result.act === 'full' && result.ok) {
        this.hide()
        d.showMain?.()
      }
    })
    ipcMain.handle('fi:quickAct', (e, action: QuickAction) => {
      if (!fromQuick(e)) return
      const main = d.main()
      if (main && !main.isDestroyed()) main.webContents.send('fi:quickAct', action)
      else this.send('fi:quickResult', { ok: false, message: NO_MAIN, act: action.do } satisfies QuickResult)
    })
    // What the form takes now: the window as high, where it stands (moved up only when it would leave the display).
    ipcMain.handle('fi:quickFit', (e, height: number) => {
      if (!fromQuick(e) || !Number.isFinite(height)) return
      this.height = Math.min(HEIGHTS[1], Math.max(HEIGHTS[0], Math.ceil(height)))
      this.rescale()
    })
    // The folder changed while the window is open (B125): its lists and energy follow – the draft stays.
    ipcMain.handle('fi:quickUpdate', (e, data: QuickData | null) => {
      if (fromMain(e) && this.isOpen) this.send('fi:quickUpdate', data)
    })
    ipcMain.handle('fi:quickAdd', (e, draft: unknown) => {
      if (!fromQuick(e)) return
      const main = d.main()
      if (main && !main.isDestroyed()) main.webContents.send('fi:quickAdd', draft)
      else this.send('fi:quickResult', { ok: false, message: NO_MAIN } satisfies QuickResult)
    })
    // The quick window's renderer is ready: if the window is already shown (opened before its renderer mounted), it gets
    // its data now; if it was only pre-created hidden in the background, `show()` will ask once it opens (T560).
    ipcMain.handle('fi:quickRefresh', (e) => {
      if (!fromQuick(e)) return
      this.ready = true
      if (this.shown || this.isOpen) this.requestData()
    })
    ipcMain.handle('fi:quickClose', (e) => {
      if (fromQuick(e)) this.hide()
    })
    ipcMain.handle('fi:quickShortcutState', () => ({ accelerator: this.accelerator, registered: this.registered, replaced: this.replaced }))
  }

  private requestData(): void {
    const main = this.d.main()
    if (main && !main.isDestroyed()) main.webContents.send('fi:quickRequest')
    else this.send('fi:quickData', null)
  }

  private send(channel: string, payload: unknown): void {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send(channel, payload)
  }

  /** The window, created hidden once (later shows are instant). */
  ensure(): BrowserWindow {
    if (this.win && !this.win.isDestroyed()) return this.win
    const zoom = this.d.zoom?.() ?? 1
    const win = new BrowserWindow({
      width: Math.round(WIDTH * zoom),
      height: Math.round(this.height * zoom),
      show: false,
      frame: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      backgroundColor: this.d.ground?.() ?? THEME_TOKENS.light.panel,
      title: 'Szybki wpis – Financial Intel',
      webPreferences: { preload: this.d.preload, contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false }
    })
    this.win = win
    this.ready = false
    this.shown = false
    win.setAlwaysOnTop(true, 'floating')
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', (e, url) => {
      if (!this.d.devUrl || !url.startsWith(this.d.devUrl)) e.preventDefault()
    })
    win.on('page-title-updated', (e) => e.preventDefault())
    // Closing hides: the next shortcut shows it again at once.
    win.on('close', (e) => {
      if (!this.quitting) {
        e.preventDefault()
        this.shown = false
        win.hide()
      }
    })
    win.on('closed', () => {
      if (this.win === win) {
        this.win = null
        this.ready = false
        this.shown = false
      }
    })
    // The main window sends updates only while the window is shown (B125: its data costs a pass over the operations).
    const visible = (on: boolean) => {
      const main = this.d.main()
      if (main && !main.isDestroyed()) main.webContents.send('fi:quickVisible', on)
    }
    win.on('show', () => visible(true))
    win.on('hide', () => {
      this.shown = false
      visible(false)
    })
    // Its renderer gone (a GPU failure, out of memory – B124): the frameless window on top would stay dead under the
    // shortcut – it goes, the next shortcut makes a new one.
    win.webContents.on('render-process-gone', (_e, details) => {
      if (details.reason === 'clean-exit') return
      this.d.log('warn', `szybki wpis: okno przestało działać (${details.reason}) – zostanie utworzone od nowa`)
      if (this.win === win) {
        this.win = null
        this.ready = false
        this.shown = false
      }
      visible(false)
      if (!win.isDestroyed()) win.destroy()
    })
    void this.d.load(win)
    return win
  }

  private quitting = false

  /**
   * Show it centred on the display with the cursor – `overMain` („Nowa operacja”, D6) over the main window; the main window
   * sends fresh data once (when ready, or on `quickRefresh` – T560).
   */
  show(overMain = false): void {
    const win = this.ensure()
    this.shown = true
    if (this.ready) this.requestData()
    const main = overMain ? this.d.main() : null
    const over = main && !main.isDestroyed() && main.isVisible() && !main.isMinimized() ? main.getBounds() : null
    const area = (over ? screen.getDisplayMatching(over) : screen.getDisplayNearestPoint(screen.getCursorScreenPoint())).workArea
    this.fit(win, area)
    const [w, h] = win.getSize() as [number, number]
    const on = over ?? area
    win.setPosition(inside(on.x + (on.width - w) / 2, area.x, w, area.width), inside(on.y + (on.height - h) / 3, area.y, h, area.height))
    win.show()
    win.focus()
  }

  hide(): void {
    this.shown = false
    if (this.win && !this.win.isDestroyed()) this.win.hide()
  }

  /**
   * The window as big as this computer's size asks (F30) – it is not resizable by hand –, never bigger than the display
   * it is on (a small laptop at 150 %: its content scrolls).
   */
  private fit(win: BrowserWindow, area: Rectangle): void {
    const zoom = this.d.zoom?.() ?? 1
    const w = Math.min(Math.round(WIDTH * zoom), area.width)
    const h = Math.min(Math.round(this.height * zoom), area.height)
    const [cw, ch] = win.getSize() as [number, number]
    if (cw === w && ch === h) return
    // On Linux a window that is not resizable keeps its size even against setSize.
    win.setResizable(true)
    win.setSize(w, h)
    win.setResizable(false)
  }

  /** The size of this computer changed (F30) – Ctrl+Plus in this window too: it grows on its display, kept on it. */
  rescale(): void {
    const win = this.win
    if (!win || win.isDestroyed()) return
    const area = screen.getDisplayMatching(win.getBounds()).workArea
    this.fit(win, area)
    if (!win.isVisible()) return
    const [x, y] = win.getPosition() as [number, number]
    const [w, h] = win.getSize() as [number, number]
    win.setPosition(inside(x, area.x, w, area.width), inside(y, area.y, h, area.height))
  }

  get isOpen(): boolean {
    return !!this.win && !this.win.isDestroyed() && this.win.isVisible()
  }

  /** Register the global shortcut ('' = none); another program holding it leaves `registered` false. */
  applyShortcut(accelerator: string): { accelerator: string; registered: boolean } {
    if (accelerator === this.accelerator && (this.registered || !accelerator)) return { accelerator, registered: this.registered }
    if (this.accelerator && this.registered) globalShortcut.unregister(this.accelerator)
    this.accelerator = accelerator
    this.registered = false
    if (accelerator) {
      try {
        this.registered = globalShortcut.register(accelerator, () => this.show())
      } catch (e) {
        this.d.log('warn', `skrót szybkiego wpisu ${accelerator} – niepoprawny`, e)
      }
      this.d.log(this.registered ? 'info' : 'warn', `skrót szybkiego wpisu ${accelerator}: ${this.registered ? 'zarejestrowany' : 'zajęty przez inny program'}`)
    }
    return { accelerator, registered: this.registered }
  }

  /** On quit: the window really closes, the shortcut is released. */
  destroy(): void {
    this.quitting = true
    if (this.accelerator && this.registered) globalShortcut.unregister(this.accelerator)
    this.registered = false
    if (this.win && !this.win.isDestroyed()) this.win.destroy()
    this.win = null
  }

  /** Windows that are not the main one but need the preferences (the quick window). */
  windows(): BrowserWindow[] {
    return this.win && !this.win.isDestroyed() ? [this.win] : []
  }
}
