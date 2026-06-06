import { spawn } from 'child_process'
import { existsSync } from 'fs'
import { CLONE_SAMPLE_RATE } from '@shared/constants'
import { cloneBinary } from '../paths'
import { EngineUnavailableError, type SynthesizeOptions, type TTSEngine } from './TTSEngine'

/**
 * Zero-shot voice cloning sidecar (XTTS-v2 by default; OpenVoice v2 / F5-TTS are
 * drop-in alternatives that honour the same `embed` / `synthesize` CLI contract).
 *
 * CLI contract:
 *   yapper-clone embed     --input <ref.wav> --out <speaker.json>
 *   yapper-clone synthesize --speaker <speaker.json> --speed <n> --pcm-out  (text on stdin)
 */
export class CloneEngine implements TTSEngine {
  readonly id = 'clone' as const
  readonly supportsCloning = true
  available = false

  async init(): Promise<void> {
    this.available = existsSync(cloneBinary())
  }

  synthesize(o: SynthesizeOptions): Promise<void> {
    return new Promise((resolve, reject) => {
      const bin = cloneBinary()
      if (!existsSync(bin)) {
        reject(new EngineUnavailableError('clone', 'Cloning engine not found. Run `npm run setup`.'))
        return
      }
      if (!o.speakerEmbedding || !existsSync(o.speakerEmbedding)) {
        reject(new EngineUnavailableError('clone', 'This cloned voice is missing its speaker profile.'))
        return
      }

      const ps = spawn(bin, [
        'synthesize',
        '--speaker',
        o.speakerEmbedding,
        '--speed',
        String(o.speed ?? 1),
        '--pcm-out'
      ])

      const onAbort = (): void => {
        ps.kill('SIGKILL')
      }
      o.signal.addEventListener('abort', onAbort, { once: true })

      ps.stdout.on('data', (buf: Buffer) => o.onPcm(buf, CLONE_SAMPLE_RATE))
      ps.stderr.on('data', () => {
        /* progress logs on stderr; ignore */
      })
      ps.on('error', (err) => {
        o.signal.removeEventListener('abort', onAbort)
        reject(err)
      })
      ps.on('close', () => {
        o.signal.removeEventListener('abort', onAbort)
        resolve()
      })

      ps.stdin.on('error', () => {
        /* swallow EPIPE when killed mid-write */
      })
      ps.stdin.write(o.text)
      ps.stdin.end()
    })
  }

  /** Build the reusable speaker embedding from a normalized reference wav. */
  embed(referenceWav: string, outPath: string, signal?: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      const bin = cloneBinary()
      if (!existsSync(bin)) {
        reject(new EngineUnavailableError('clone', 'Cloning engine not found. Run `npm run setup`.'))
        return
      }
      const ps = spawn(bin, ['embed', '--input', referenceWav, '--out', outPath])
      const onAbort = (): void => {
        ps.kill('SIGKILL')
      }
      signal?.addEventListener('abort', onAbort, { once: true })
      ps.on('error', (err) => {
        signal?.removeEventListener('abort', onAbort)
        reject(err)
      })
      ps.on('close', (code) => {
        signal?.removeEventListener('abort', onAbort)
        code === 0 ? resolve() : reject(new Error(`embed failed (exit ${code})`))
      })
    })
  }
}
