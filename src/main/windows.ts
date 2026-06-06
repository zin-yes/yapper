import { BrowserWindow, screen, shell } from 'electron'
import { join } from 'path'

const isDev = !!process.env.ELECTRON_RENDERER_URL
const preload = join(__dirname, '../preload/index.js')

type Entry = 'index' | 'overlay' | 'capture'

function load(win: BrowserWindow, entry: Entry): void {
  if (isDev) win.loadURL(`${process.env.ELECTRON_RENDERER_URL}/${entry}.html`)
  else win.loadFile(join(__dirname, `../renderer/${entry}.html`))
}

let mainWin: BrowserWindow | null = null
let overlayWin: BrowserWindow | null = null
let captureWin: BrowserWindow | null = null

export function createMainWindow(): BrowserWindow {
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.show()
    mainWin.focus()
    return mainWin
  }
  const win = new BrowserWindow({
    width: 1040,
    height: 720,
    minWidth: 880,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0b0b0f',
    webPreferences: { preload, sandbox: false }
  })
  win.on('ready-to-show', () => win.show())
  win.on('closed', () => {
    mainWin = null
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })
  load(win, 'index')
  mainWin = win
  return win
}

export function getMainWindow(): BrowserWindow | null {
  return mainWin && !mainWin.isDestroyed() ? mainWin : null
}

export function ensureOverlayWindow(): BrowserWindow {
  if (overlayWin && !overlayWin.isDestroyed()) return overlayWin
  const win = new BrowserWindow({
    width: 320,
    height: 96,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    hasShadow: false,
    webPreferences: { preload, sandbox: false }
  })
  win.setAlwaysOnTop(true, 'screen-saver')
  win.on('closed', () => {
    overlayWin = null
  })
  load(win, 'overlay')
  overlayWin = win
  return win
}

export function getOverlayWindow(): BrowserWindow | null {
  return overlayWin && !overlayWin.isDestroyed() ? overlayWin : null
}

/** Position the overlay near the bottom-right of the primary work area and show it. */
export function showOverlay(): void {
  const win = ensureOverlayWindow()
  const { workArea } = screen.getPrimaryDisplay()
  const [w, h] = win.getSize()
  const margin = 24
  win.setPosition(workArea.x + workArea.width - w - margin, workArea.y + workArea.height - h - margin)
  if (!win.isVisible()) win.showInactive()
}

export function hideOverlay(): void {
  const win = getOverlayWindow()
  if (win && win.isVisible()) win.hide()
}

export function ensureCaptureWindow(): BrowserWindow {
  if (captureWin && !captureWin.isDestroyed()) return captureWin
  const win = new BrowserWindow({
    width: 1,
    height: 1,
    show: false, // hidden: only used for microphone access
    skipTaskbar: true,
    webPreferences: { preload, sandbox: false }
  })
  win.on('closed', () => {
    captureWin = null
  })
  load(win, 'capture')
  captureWin = win
  return win
}

export function getCaptureWindow(): BrowserWindow | null {
  return captureWin && !captureWin.isDestroyed() ? captureWin : null
}
