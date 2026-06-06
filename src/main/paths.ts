import { app } from 'electron'
import { existsSync } from 'fs'
import { join } from 'path'

/**
 * Resolve a bundled `resources/<sub>` directory. In a packaged build these live
 * next to the executable (process.resourcesPath); in dev they live in the repo.
 */
export function resourcesDir(sub: 'tts' | 'tts-clone' | 'ffmpeg'): string {
  return app.isPackaged
    ? join(process.resourcesPath, sub)
    : join(app.getAppPath(), 'resources', sub)
}

/** Per-user writable area for downloaded voices and saved exports. */
export function userDataDir(...parts: string[]): string {
  return join(app.getPath('userData'), ...parts)
}

/** Where downloaded (not bundled) Piper voices are cached. */
export function userVoicesDir(): string {
  return userDataDir('voices')
}

/** Directory holding a cloned voice profile's reference wav + embedding. */
export function profileDir(id: string): string {
  return userDataDir('profiles', id)
}

const EXE = process.platform === 'win32' ? '.exe' : ''

export function piperBinary(): string {
  return join(resourcesDir('tts'), `piper${EXE}`)
}

export function cloneBinary(): string {
  return join(resourcesDir('tts-clone'), `yapper-clone${EXE}`)
}

/** Resolve a Piper voice .onnx, preferring a user-downloaded copy over bundled. */
export function piperModelPath(model: string): { onnx: string; config: string; exists: boolean } {
  const userOnnx = join(userVoicesDir(), `${model}.onnx`)
  if (existsSync(userOnnx)) {
    return { onnx: userOnnx, config: `${userOnnx}.json`, exists: true }
  }
  const bundledOnnx = join(resourcesDir('tts'), `${model}.onnx`)
  return { onnx: bundledOnnx, config: `${bundledOnnx}.json`, exists: existsSync(bundledOnnx) }
}
