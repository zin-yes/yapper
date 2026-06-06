import { spawn } from 'child_process'
import { existsSync } from 'fs'
import { DEFAULT_PIPER_MODEL, PIPER_SAMPLE_RATE } from '@shared/constants'
import { piperBinary, piperModelPath } from '../paths'
import { EngineUnavailableError, type SynthesizeOptions, type TTSEngine } from './TTSEngine'

/**
 * Fast, low-latency default voices. Mirrors local-whisper's whisper.cpp pattern:
 * a native binary fed text on stdin that streams raw s16le PCM on stdout.
 */
export class PiperEngine implements TTSEngine {
  readonly id = 'piper' as const
  readonly supportsCloning = false
  available = false

  async init(): Promise<void> {
    this.available = existsSync(piperBinary())
  }

  synthesize(o: SynthesizeOptions): Promise<void> {
    return new Promise((resolve, reject) => {
      const bin = piperBinary()
      if (!existsSync(bin)) {
        reject(new EngineUnavailableError('piper', 'Piper binary not found. Run `npm run setup`.'))
        return
      }
      const model = piperModelPath(o.piperModel ?? DEFAULT_PIPER_MODEL)
      if (!model.exists) {
        reject(
          new EngineUnavailableError(
            'piper',
            `Voice "${o.piperModel ?? DEFAULT_PIPER_MODEL}" is not installed. Add it from Settings → Models.`
          )
        )
        return
      }

      // length_scale < 1 speeds speech up, > 1 slows it down — invert the UI speed.
      const lengthScale = 1 / Math.max(0.1, o.speed ?? 1)
      const ps = spawn(bin, [
        '--model',
        model.onnx,
        '--config',
        model.config,
        '--output-raw',
        '--length_scale',
        String(lengthScale)
      ])

      const onAbort = (): void => {
        ps.kill('SIGKILL')
      }
      o.signal.addEventListener('abort', onAbort, { once: true })

      ps.stdout.on('data', (buf: Buffer) => o.onPcm(buf, PIPER_SAMPLE_RATE))
      ps.stderr.on('data', () => {
        /* piper logs progress to stderr; ignore */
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
        /* stdin can EPIPE if the process was killed mid-write; swallow it */
      })
      ps.stdin.write(o.text)
      ps.stdin.end()
    })
  }
}
