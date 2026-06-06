import { app, BrowserWindow, session } from 'electron'
import { createMainWindow, ensureCaptureWindow, ensureOverlayWindow } from './windows'
import { registerIpc } from './ipc'
import { registerHotkey } from './hotkey'
import { createTray } from './tray'
import { TTSManager } from './tts/TTSManager'
import { CloneManager } from './clone/CloneManager'
import { ModelManager } from './models/ModelManager'
import { Store } from './store'

// Single-instance: focus the existing window instead of launching a second copy.
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => createMainWindow())

  app.whenReady().then(async () => {
    const store = new Store()
    const tts = new TTSManager(store)
    // Share the clone engine instance so availability is resolved once.
    const clone = new CloneManager(store, tts.clone)
    const models = new ModelManager()

    // Grant microphone access to our own (local) windows so the hidden capture
    // window can record. Everything stays local; nothing is requested remotely.
    session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => {
      cb(permission === 'media')
    })
    session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'media')

    await tts.init() // resolve engine binaries in resources/, confirm availability

    // Apply persisted launch-at-login preference.
    try {
      app.setLoginItemSettings({ openAtLogin: store.getSettings().launchAtLogin })
    } catch {
      /* unsupported on some platforms */
    }

    registerIpc({ store, tts, clone, models })

    createMainWindow()
    ensureOverlayWindow() // created hidden; shown while speaking
    ensureCaptureWindow() // hidden mic recorder
    createTray()
    registerHotkey(store, tts)

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow()
    })
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
