import { join } from 'path'
import { mkdir, writeFile, rm } from 'fs/promises'
import { randomUUID } from 'crypto'
import { AudioService } from '../audio/AudioService'
import { CloneEngine } from '../tts/CloneEngine'
import { Store } from '../store'
import { profileDir } from '../paths'
import type { VoiceProfile } from '@shared/types'

export class CloneManager {
  private audio = new AudioService()

  // Share the manager's engine instance with TTSManager's clone engine so both
  // observe the same availability — wired in from the bootstrap.
  constructor(
    private store: Store,
    private engine: CloneEngine = new CloneEngine()
  ) {}

  async init(): Promise<void> {
    await this.engine.init()
  }

  get available(): boolean {
    return this.engine.available
  }

  /**
   * Build a reusable cloned voice from a recorded blob and make it the default.
   * Throws (after cleaning up its directory) if normalization or embedding fails.
   */
  async createFromRecording(
    rawAudio: Buffer,
    name: string,
    onProgress: (p: number) => void
  ): Promise<VoiceProfile> {
    const id = randomUUID()
    const dir = profileDir(id)
    await mkdir(dir, { recursive: true })

    try {
      onProgress(0.15)
      const ref = join(dir, 'reference.wav')
      await this.audio.toMono24kWav(rawAudio, ref) // ffmpeg normalize → mono 24k s16

      onProgress(0.45)
      const sampleDurationSec = await this.audio.wavDurationSec(ref)

      const emb = join(dir, 'speaker.json')
      await this.engine.embed(ref, emb) // extract speaker latents/embedding

      onProgress(0.85)
      const profile: VoiceProfile = {
        id,
        name: name.trim() || 'My Voice',
        kind: 'clone',
        createdAt: Date.now(),
        isDefault: true,
        referenceWav: ref,
        speakerEmbedding: emb,
        sampleDurationSec,
        language: 'en'
      }

      const meta = join(dir, 'meta.json')
      await writeFile(meta, JSON.stringify(profile, null, 2))

      this.store.upsertProfile(profile)
      this.store.setSettings({ defaultVoiceId: id })
      onProgress(1)
      return profile
    } catch (err) {
      await rm(dir, { recursive: true, force: true })
      throw err
    }
  }

  async deleteProfileFiles(id: string): Promise<void> {
    await rm(profileDir(id), { recursive: true, force: true })
  }
}
