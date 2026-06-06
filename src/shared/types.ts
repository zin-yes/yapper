export type EngineKind = 'piper' | 'clone'

export interface VoiceProfile {
  id: string
  name: string
  kind: EngineKind
  createdAt: number
  isDefault?: boolean
  // piper built-in voice:
  piperModel?: string // e.g. 'en_US-amy-medium'
  // cloned voice:
  referenceWav?: string // abs path in userData/profiles/<id>
  speakerEmbedding?: string // abs path to speaker.json/.npy
  sampleDurationSec?: number
  language?: string
}

export interface Settings {
  defaultVoiceId: string | null
  speed: number // 0.5–2.0
  pitch: number // -12..12 semitones (engine-dependent)
  volume: number // 0–1
  theme: 'system' | 'light' | 'dark'
  outputDeviceId: string | null
  hotkey: string // e.g. 'Ctrl+Shift+Y'
  hotkeyMode: 'toggle' | 'push'
  launchAtLogin: boolean
  reducedMotion: boolean
}

export interface SpeakRequest {
  text: string
  voiceId?: string // defaults to settings.defaultVoiceId
  speed?: number
  pitch?: number
}

export interface HistoryItem {
  id: string
  text: string
  voiceId: string
  voiceName: string
  createdAt: number
  wavPath?: string
}

// PCM chunk pushed renderer-side during streaming synthesis
export interface TTSChunk {
  requestId: string
  pcm: ArrayBuffer
  sampleRate: number
  done: boolean
}

// Pushed to the overlay HUD to reflect speaking state.
export interface OverlayState {
  visible: boolean
  voiceName: string
  speaking: boolean
}

// Live microphone level (0..1) emitted by the hidden capture window.
export interface RecLevel {
  level: number
  elapsedMs: number
}

// Result of starting/finishing a clone build.
export interface CloneResult {
  ok: boolean
  profile?: VoiceProfile
  error?: string
}

// Engine / asset availability surfaced in Settings → Models.
export interface EngineStatus {
  piperInstalled: boolean
  cloneInstalled: boolean
  ffmpegInstalled: boolean
}

export interface InstalledVoice {
  model: string // e.g. 'en_US-amy-medium'
  sizeBytes: number
  location: 'bundled' | 'userData'
}

export interface CatalogVoice {
  model: string
  label: string
  language: string
  quality: string
  approxSizeMb: number
  installed: boolean
}

export interface ModelsInfo {
  engines: EngineStatus
  installed: InstalledVoice[]
  catalog: CatalogVoice[]
}

export interface DownloadProgress {
  model: string
  received: number
  total: number
  done: boolean
  error?: string
}
