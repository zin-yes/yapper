export interface SynthesizeOptions {
  text: string
  speakerEmbedding?: string // for cloned voices
  piperModel?: string // for built-in voices
  speed?: number
  pitch?: number
  onPcm: (chunk: Buffer, sampleRate: number) => void
  signal: AbortSignal
}

export interface TTSEngine {
  readonly id: 'piper' | 'clone'
  readonly supportsCloning: boolean
  /** Verify the binary + required assets exist. Never throws; returns availability. */
  init(): Promise<void>
  /** True once init() has confirmed the engine can run. */
  readonly available: boolean
  /** Resolves when synthesis is finished; streams audio via opts.onPcm. */
  synthesize(opts: SynthesizeOptions): Promise<void>
}

/** Thrown by an engine when its binary/assets are missing so the UI can guide setup. */
export class EngineUnavailableError extends Error {
  constructor(
    public readonly engine: 'piper' | 'clone',
    message: string
  ) {
    super(message)
    this.name = 'EngineUnavailableError'
  }
}
