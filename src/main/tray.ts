import { app, Menu, Tray, nativeImage } from 'electron'
import { existsSync } from 'fs'
import { join } from 'path'
import { createMainWindow } from './windows'

let tray: Tray | null = null

function iconPath(): string | null {
  const packaged = join(process.resourcesPath, 'icons', 'icon.png')
  if (app.isPackaged && existsSync(packaged)) return packaged
  const dev = join(app.getAppPath(), 'build', 'icon.png')
  if (existsSync(dev)) return dev
  return null
}

/** Optional system-tray entry. Silently skipped if no icon has been generated yet. */
export function createTray(): void {
  if (tray) return
  const icon = iconPath()
  if (!icon) return

  const image = nativeImage.createFromPath(icon)
  tray = new Tray(image.isEmpty() ? nativeImage.createEmpty() : image)
  tray.setToolTip('Yapper')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open Yapper', click: () => createMainWindow() },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() }
    ])
  )
  tray.on('click', () => createMainWindow())
}
