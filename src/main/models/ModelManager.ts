import { createWriteStream } from 'fs'
import { mkdir, readdir, rm, stat } from 'fs/promises'
import { existsSync } from 'fs'
import { spawnSync } from 'child_process'
import { join } from 'path'
import https from 'https'
import { PIPER_CATALOG, PIPER_VOICES_BASE_URL } from '@shared/constants'
import type {
  CatalogVoice,
  DownloadProgress,
  EngineStatus,
  InstalledVoice,
  ModelsInfo
} from '@shared/types'
import {
  cloneBinary,
  piperBinary,
  resourcesDir,
  userVoicesDir
} from '../paths'

export class ModelManager {
  private active = new Map<string, AbortController>()

  private ffmpegInstalled(): boolean {
    const bundled = join(
      resourcesDir('ffmpeg'),
      process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
    )
    if (existsSync(bundled)) return true
    if (process.env.FFMPEG_PATH && existsSync(process.env.FFMPEG_PATH)) return true
    try {
      const r = spawnSync('ffmpeg', ['-version'], { timeout: 4000 })
      return r.status === 0
    } catch {
      return false
    }
  }

  private engines(): EngineStatus {
    return {
      piperInstalled: existsSync(piperBinary()),
      cloneInstalled: existsSync(cloneBinary()),
      ffmpegInstalled: this.ffmpegInstalled()
    }
  }

  private async installedVoices(): Promise<InstalledVoice[]> {
    const out: InstalledVoice[] = []
    const scan = async (dir: string, location: InstalledVoice['location']): Promise<void> => {
      if (!existsSync(dir)) return
      for (const f of await readdir(dir)) {
        if (!f.endsWith('.onnx')) continue
        const size = (await stat(join(dir, f))).size
        out.push({ model: f.replace(/\.onnx$/, ''), sizeBytes: size, location })
      }
    }
    await scan(resourcesDir('tts'), 'bundled')
    await scan(userVoicesDir(), 'userData')
    return out
  }

  async list(): Promise<ModelsInfo> {
    const installed = await this.installedVoices()
    const installedModels = new Set(installed.map((v) => v.model))
    const catalog: CatalogVoice[] = PIPER_CATALOG.map((c) => ({
      model: c.model,
      label: c.label,
      language: c.language,
      quality: c.quality,
      approxSizeMb: c.approxSizeMb,
      installed: installedModels.has(c.model)
    }))
    return { engines: this.engines(), installed, catalog }
  }

  /** Download a catalog voice (.onnx + .onnx.json) into userData. User-initiated. */
  async download(model: string, onProgress: (p: DownloadProgress) => void): Promise<void> {
    const entry = PIPER_CATALOG.find((c) => c.model === model)
    if (!entry) throw new Error(`Unknown voice "${model}"`)

    const dir = userVoicesDir()
    await mkdir(dir, { recursive: true })

    const controller = new AbortController()
    this.active.set(model, controller)
    try {
      const onnxUrl = `${PIPER_VOICES_BASE_URL}/${entry.hfPath}/${entry.model}.onnx`
      const jsonUrl = `${onnxUrl}.json`
      const onnxDest = join(dir, `${entry.model}.onnx`)
      const jsonDest = join(dir, `${entry.model}.onnx.json`)

      // The config json is tiny; fetch it first so a partial .onnx never looks complete.
      await downloadFile(jsonUrl, jsonDest, () => {}, controller.signal)
      await downloadFile(
        onnxUrl,
        onnxDest,
        (received, total) => onProgress({ model, received, total, done: false }),
        controller.signal
      )
      onProgress({ model, received: 1, total: 1, done: true })
    } catch (err) {
      // Clean up partial files so a failed download doesn't masquerade as installed.
      await rm(join(dir, `${entry.model}.onnx`), { force: true })
      onProgress({
        model,
        received: 0,
        total: 0,
        done: true,
        error: err instanceof Error ? err.message : String(err)
      })
      throw err
    } finally {
      this.active.delete(model)
    }
  }

  cancel(model: string): void {
    this.active.get(model)?.abort()
  }

  async delete(model: string): Promise<void> {
    const dir = userVoicesDir()
    await rm(join(dir, `${model}.onnx`), { force: true })
    await rm(join(dir, `${model}.onnx.json`), { force: true })
  }
}

/** Stream a URL to disk, following redirects and reporting bytes received. */
function downloadFile(
  url: string,
  dest: string,
  onProgress: (received: number, total: number) => void,
  signal: AbortSignal,
  redirects = 0
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (redirects > 5) {
      reject(new Error('Too many redirects'))
      return
    }
    const req = https.get(url, (res) => {
      const status = res.statusCode ?? 0
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume()
        const next = new URL(res.headers.location, url).toString()
        downloadFile(next, dest, onProgress, signal, redirects + 1).then(resolve, reject)
        return
      }
      if (status !== 200) {
        res.resume()
        reject(new Error(`Download failed (HTTP ${status}) for ${url}`))
        return
      }
      const total = Number(res.headers['content-length'] ?? 0)
      let received = 0
      const file = createWriteStream(dest)
      res.on('data', (chunk: Buffer) => {
        received += chunk.length
        onProgress(received, total)
      })
      res.pipe(file)
      file.on('finish', () => file.close(() => resolve()))
      file.on('error', reject)
    })
    req.on('error', reject)
    signal.addEventListener('abort', () => req.destroy(new Error('Download cancelled')), { once: true })
  })
}
