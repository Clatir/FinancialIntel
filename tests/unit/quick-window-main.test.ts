// The quick entry's window (W2, P5, D6 – k7): it is as high as its form asks (kept on its display), opened by „Nowa
// operacja” over the main window, and passes what is asked for beside a save („Popraw”, „Cofnij”, „Pełny formularz”).
import { beforeEach, describe, expect, it, vi } from 'vitest'

const AREA = { x: 0, y: 0, width: 1920, height: 1080 }
const handlers = new Map<string, (e: { sender: unknown }, ...args: unknown[]) => unknown>()
const win = { size: [0, 0], at: [0, 0], visible: false, sent: [] as unknown[][] }
const quickContents = { send: (...a: unknown[]) => win.sent.push(a), setWindowOpenHandler: () => undefined, on: () => undefined }
vi.mock('electron', () => ({
  ipcMain: { handle: (ch: string, fn: (e: { sender: unknown }, ...args: unknown[]) => unknown) => handlers.set(ch, fn) },
  globalShortcut: { register: () => true, unregister: () => undefined },
  screen: { getCursorScreenPoint: () => ({ x: 0, y: 0 }), getDisplayNearestPoint: () => ({ workArea: AREA }), getDisplayMatching: () => ({ workArea: AREA }) },
  BrowserWindow: class {
    webContents = quickContents
    constructor(o: { width: number; height: number }) {
      win.size = [o.width, o.height]
    }
    isDestroyed = () => false
    isVisible = () => win.visible
    setAlwaysOnTop() {}
    on() {}
    getSize = () => win.size
    getPosition = () => win.at
    getBounds = () => ({ x: win.at[0], y: win.at[1], width: win.size[0], height: win.size[1] })
    setResizable() {}
    setSize = (w: number, h: number) => (win.size = [w, h])
    setPosition = (x: number, y: number) => (win.at = [x, y])
    show = () => (win.visible = true)
    hide = () => (win.visible = false)
    focus() {}
    destroy() {}
  }
}))
const { QuickEntry } = await import('../../src/main/quick')

const mainSent: unknown[][] = []
const mainContents = { send: (...a: unknown[]) => mainSent.push(a) }
let zoom = 1
let raised = 0
let mainWindow: unknown = null
/** The main window at the right of the display. */
const RIGHT = { isDestroyed: () => false, isVisible: () => true, isMinimized: () => false, getBounds: () => ({ x: 1000, y: 100, width: 900, height: 800 }), webContents: mainContents }
const make = () =>
  new QuickEntry({ main: () => mainWindow as never, showMain: () => raised++, preload: '', load: async () => undefined, devUrl: null, zoom: () => zoom, log: () => undefined })
const fromQuick = (ch: string, ...a: unknown[]) => handlers.get(ch)!({ sender: quickContents }, ...a)
const fromMain = (ch: string, ...a: unknown[]) => handlers.get(ch)!({ sender: mainContents }, ...a)

beforeEach(() => {
  Object.assign(win, { size: [0, 0], at: [0, 0], visible: false, sent: [] })
  mainSent.length = 0
  zoom = 1
  raised = 0
  mainWindow = RIGHT
})

describe('okno szybkiego wpisu', () => {
  it('ma wysokość formularza: rośnie i maleje z treścią, w miejscu, nigdy poza ekran', () => {
    const q = make()
    q.show()
    expect(win.size).toEqual([440, 418])
    const [x, y] = win.at
    fromQuick('fi:quickFit', 520.4)
    expect(win.size).toEqual([440, 521])
    expect(win.at).toEqual([x, y])
    // Taller than the display: as high as it is, at its top (the form scrolls).
    fromQuick('fi:quickFit', 5000)
    expect(win.size).toEqual([440, 1080])
    expect(win.at).toEqual([x, 0])
    fromQuick('fi:quickFit', 3)
    expect(win.size).toEqual([440, 200])
    for (const bad of [Number.NaN, Infinity]) fromQuick('fi:quickFit', bad)
    // Only its own window asks.
    fromMain('fi:quickFit', 700)
    expect(win.size).toEqual([440, 200])
  })

  it('rozmiar aplikacji (Ctrl+Plus) mnoży wysokość formularza', () => {
    const q = make()
    q.show()
    fromQuick('fi:quickFit', 400)
    zoom = 1.5
    q.rescale()
    expect(win.size).toEqual([660, 600])
  })

  it('„Nowa operacja” otwiera je nad oknem głównym, skrót i zasobnik – na ekranie z kursorem', () => {
    const q = make()
    fromMain('fi:quickOpen')
    expect(win.at).toEqual([1000 + (900 - 440) / 2, Math.round(100 + (800 - 418) / 3)])
    q.show()
    expect(win.at).toEqual([(1920 - 440) / 2, Math.round((1080 - 418) / 3)])
  })

  it('„Popraw” i „Cofnij” idą do okna głównego; bez niego okno dostaje powód', () => {
    make().show()
    const undo = { do: 'undo', id: '01KDEFTST00000000000000001' }
    fromQuick('fi:quickAct', undo)
    expect(mainSent).toContainEqual(['fi:quickAct', undo])
    mainWindow = null
    fromQuick('fi:quickAct', undo)
    expect(win.sent.at(-1)).toEqual(['fi:quickResult', { ok: false, message: 'Główne okno nie działa – otwórz aplikację.', act: 'undo' }])
  })

  it('„Pełny formularz” przyjęty: szybki wpis znika, okno główne na wierzch; odmowa zostawia go otwartego', () => {
    make().show()
    fromMain('fi:quickResult', { ok: false, message: 'Wybierz konto z listy.', act: 'full' })
    expect([win.visible, raised]).toEqual([true, 0])
    fromMain('fi:quickResult', { ok: true, message: '', act: 'full' })
    expect([win.visible, raised]).toEqual([false, 1])
    // A save never moves the windows by itself.
    win.visible = true
    fromMain('fi:quickResult', { ok: true, message: 'Zapisano: Lidl 86,40 zł.' })
    expect([win.visible, raised]).toEqual([true, 1])
  })
})
