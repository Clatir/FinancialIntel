// Machine acceptance (odbiór maszynowy): loaded into Electron's main process with NODE_OPTIONS=--require before the
// app's own code. It records what a person in the virtual machine would see outside the window – Windows
// notifications (title, body, silent, the clock of the app), the tray's tooltip and menu, global shortcuts – and keeps
// the objects so a script can click a notification or a menu entry. Nothing reaches the desktop: notifications are
// never shown natively (Linux under Xvfb has no notification server anyway).
const e = require('electron')

const g = (globalThis.__odbior = { notes: [], tooltips: [], menus: [], tray: null, shortcuts: [], shortcutCallbacks: {} })

e.Notification.isSupported = () => true
e.Notification.prototype.show = function show() {
  g.notes.push({ title: this.title, body: this.body, silent: !!this.silent, at: new Date().toISOString(), obj: this })
}

const tip = e.Tray.prototype.setToolTip
e.Tray.prototype.setToolTip = function setToolTip(text) {
  g.tray = this
  g.tooltips.push({ at: new Date().toISOString(), text })
  return tip.call(this, text)
}
const menu = e.Tray.prototype.setContextMenu
e.Tray.prototype.setContextMenu = function setContextMenu(m) {
  g.tray = this
  g.menus.push(m)
  return menu.call(this, m)
}

const reg = e.globalShortcut.register.bind(e.globalShortcut)
e.globalShortcut.register = (accel, cb) => {
  const ok = reg(accel, cb)
  g.shortcuts.push({ at: new Date().toISOString(), accel, ok })
  g.shortcutCallbacks[accel] = cb
  return ok
}
const unreg = e.globalShortcut.unregister.bind(e.globalShortcut)
e.globalShortcut.unregister = (accel) => {
  g.shortcuts.push({ at: new Date().toISOString(), accel, ok: 'unregister' })
  delete g.shortcutCallbacks[accel]
  return unreg(accel)
}
const unregAll = e.globalShortcut.unregisterAll.bind(e.globalShortcut)
e.globalShortcut.unregisterAll = () => {
  g.shortcuts.push({ at: new Date().toISOString(), accel: '*', ok: 'unregisterAll' })
  g.shortcutCallbacks = {}
  return unregAll()
}
