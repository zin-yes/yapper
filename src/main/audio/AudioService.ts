import { spawn } from 'child_process'
import { writeFile, rm, readFile, stat } from 'fs/promises'
import { existsSync } from 'fs'
import { join, dirname } from 'path'
import { randomUUID } from 'crypto'
import { resourcesDir } from '../paths'

/** All ffmpeg work (resample/convert) plus tiny WAV read/write helpers. */
export class AudioService {
  /** Prefer a bundled ffmpeg, then FFMPEG_PATH, then the one on PATH. */
  private resolveFfmpeg(): string {
    const bundled = join(
      resourcesDir('ffmpeg'),
      process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
    )
    if (existsSync(bundled)) return bundled
    return process.env.FFMPEG_PATH || 'ffmpeg'
  }

  /** Convert an arbitrary recorded blob (webm/opus, wav…) to mono 24kHz s16 WAV. */
  async toMono24kWav(input: Buffer, outPath: string): Promise<void> {
    const tmp = join(dirname(outPath), `${randomUUID()}.input`)
    await writeFile(tmp, input)
    try {
      await this.run([
        '-y',
        '-i',
        tmp,
        '-ac',
        '1',
        '-ar',
        '24000',
        '-sample_fmt',
        's16',
        outPath
      ])
    } finally {
      await rm(tmp, { force: true })
    }
  }

  /** Write raw little-endian s16 mono PCM out as a playable WAV file. */
  async pcmToWav(pcm: Buffer, sampleRate: number, outPath: string): Promise<void> {
    const header = wavHeader(pcm.length, sampleRate, 1, 16)
    await writeFile(outPath, Buffer.concat([header, pcm]))
  }

  /** Duration of a 16-bit PCM WAV, derived from its data chunk size. */
  async wavDurationSec(wavPath: string): Promise<number> {
    const buf = await readFile(wavPath)
    return wavDurationFromBuffer(buf)
  }

  async fileSize(path: string): Promise<number> {
    try {
      return (await stat(path)).size
    } catch {
      return 0
    }
  }

  private run(args: string[]): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const ps = spawn(this.resolveFfmpeg(), args)
      let stderr = ''
      ps.stderr.on('data', (d: Buffer) => {
        stderr += d.toString()
        if (stderr.length > 8192) stderr = stderr.slice(-8192)
      })
      ps.on('error', (err) =>
        reject(
          new Error(
            `ffmpeg could not be launched (${err.message}). Install it with \`winget install Gyan.FFmpeg\`.`
          )
        )
      )
      ps.on('close', (code) =>
        code === 0 ? resolve() : reject(new Error(`ffmpeg failed (exit ${code}): ${stderr.trim()}`))
      )
    })
  }
}

/** Build a canonical 44-byte PCM WAV header. */
export function wavHeader(
  dataLength: number,
  sampleRate: number,
  channels: number,
  bitsPerSample: number
): Buffer {
  const blockAlign = (channels * bitsPerSample) / 8
  const byteRate = sampleRate * blockAlign
  const h = Buffer.alloc(44)
  h.write('RIFF', 0)
  h.writeUInt32LE(36 + dataLength, 4)
  h.write('WAVE', 8)
  h.write('fmt ', 12)
  h.writeUInt32LE(16, 16) // PCM fmt chunk size
  h.writeUInt16LE(1, 20) // audio format = PCM
  h.writeUInt16LE(channels, 22)
  h.writeUInt32LE(sampleRate, 24)
  h.writeUInt32LE(byteRate, 28)
  h.writeUInt16LE(blockAlign, 32)
  h.writeUInt16LE(bitsPerSample, 34)
  h.write('data', 36)
  h.writeUInt32LE(dataLength, 40)
  return h
}

/** Read sampleRate / channels / bytesPerSample from a WAV and compute its length. */
export function wavDurationFromBuffer(buf: Buffer): number {
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF') return 0
  const channels = buf.readUInt16LE(22) || 1
  const sampleRate = buf.readUInt32LE(24) || 1
  const bitsPerSample = buf.readUInt16LE(34) || 16
  // Find the 'data' chunk size rather than trusting the header total.
  let offset = 12
  while (offset + 8 <= buf.length) {
    const id = buf.toString('ascii', offset, offset + 4)
    const size = buf.readUInt32LE(offset + 4)
    if (id === 'data') {
      const bytesPerFrame = (channels * bitsPerSample) / 8
      return size / (sampleRate * bytesPerFrame)
    }
    offset += 8 + size + (size % 2)
  }
  return 0
}
