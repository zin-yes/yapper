import { Store } from '../store'
import { PiperEngine } from './PiperEngine'
import { CloneEngine } from './CloneEngine'
import { resolveProfile } from '../store-logic'
import { DEFAULT_PIPER_MODEL } from '@shared/constants'
import type { SpeakRequest, VoiceProfile } from '@shared/types'

export interface SpeakMeta {
  voiceId: string
  voiceName: string
}

export class TTSManager {
  readonly piper = new PiperEngine()
  readonly clone = new CloneEngine()
  private current?: AbortController

  constructor(private store: Store) {}

  async init(): Promise<void> {
    await Promise.all([this.piper.init(), this.clone.init()])
  }

  get speaking(): boolean {
    return !!this.current
  }

  stop(): void {
    this.current?.abort()
    this.current = undefined
  }

  /** Resolve the profile a request targets (or undefined → built-in default). */
  resolve(req: SpeakRequest): { profile?: VoiceProfile; meta: SpeakMeta } {
    const s = this.store.getSettings()
    const profile = resolveProfile(this.store.listProfiles(), req.voiceId, s.defaultVoiceId)
    const meta: SpeakMeta = profile
      ? { voiceId: profile.id, voiceName: profile.name }
      : { voiceId: DEFAULT_PIPER_MODEL, voiceName: 'Amy (built-in)' }
    return { profile, meta }
  }

  async speak(
    req: SpeakRequest,
    onPcm: (b: Buffer, sr: number) => void
  ): Promise<{ meta: SpeakMeta; aborted: boolean }> {
    this.stop()
    const controller = new AbortController()
    this.current = controller

    const s = this.store.getSettings()
    const { profile, meta } = this.resolve(req)
    const engine = profile?.kind === 'clone' ? this.clone : this.piper

    try {
      await engine.synthesize({
        text: req.text,
        speed: req.speed ?? s.speed,
        pitch: req.pitch ?? s.pitch,
        piperModel: profile?.piperModel ?? DEFAULT_PIPER_MODEL,
        speakerEmbedding: profile?.speakerEmbedding,
        onPcm,
        signal: controller.signal
      })
    } finally {
      if (this.current === controller) this.current = undefined
    }
    return { meta, aborted: controller.signal.aborted }
  }
}
