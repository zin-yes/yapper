export const IPC = {
  // synthesis (text → speech)
  TTS_SPEAK: 'tts:speak',
  TTS_STOP: 'tts:stop',
  TTS_CHUNK: 'tts:chunk', // main → renderer (stream)
  TTS_DONE: 'tts:done', // main → renderer
  TTS_ERROR: 'tts:error', // main → renderer
  TTS_EXPORT: 'tts:export', // synthesize whole utterance to a .wav on disk

  // recording (mic → main), driven from the hidden capture window
  REC_START: 'rec:start',
  REC_STOP: 'rec:stop',
  REC_CHUNK: 'rec:chunk', // capture → main (final recorded blob)
  REC_LEVEL: 'rec:level', // capture → main → renderers (live mic meter)
  REC_READY: 'rec:ready', // main → main window (recording available to preview/clone)

  // voice cloning
  CLONE_CREATE: 'clone:create',
  CLONE_PROGRESS: 'clone:progress',

  // voice profiles
  VOICES_LIST: 'voices:list',
  VOICES_CHANGED: 'voices:changed', // main → renderers (refresh trigger)
  VOICE_SET_DEFAULT: 'voice:set-default',
  VOICE_DELETE: 'voice:delete',
  VOICE_RENAME: 'voice:rename',
  VOICE_TEST: 'voice:test',

  // settings
  SETTINGS_GET: 'settings:get',
  SETTINGS_SET: 'settings:set',

  // history
  HISTORY_LIST: 'history:list',
  HISTORY_DELETE: 'history:delete',
  HISTORY_CLEAR: 'history:clear',

  // models / engine management
  MODELS_LIST: 'models:list',
  MODELS_DOWNLOAD: 'models:download',
  MODELS_DOWNLOAD_PROGRESS: 'models:download-progress',
  MODELS_DELETE: 'models:delete',

  // overlay HUD
  OVERLAY_STATE: 'overlay:state', // main → overlay

  // misc
  OPEN_DATA_FOLDER: 'app:open-data-folder',
  RECORDER_REQUEST_START: 'recorder:request-start', // main window → main → capture
  RECORDER_REQUEST_STOP: 'recorder:request-stop'
} as const

export type IpcChannel = (typeof IPC)[keyof typeof IPC]

// Sentences the user reads aloud in Voice Studio to build a clone.
export const CLONE_SCRIPT: string[] = [
  'The quick brown fox jumps over the lazy dog.',
  'I would like a cup of coffee with two sugars, please.',
  'Yapper turns my words into natural sounding speech.',
  'Numbers like one, two, three, and forty-two are easy to read.',
  'On a calm evening, the city lights reflect on the river.'
]

export const MIN_SAMPLE_SECONDS = 30
export const MAX_SAMPLE_SECONDS = 90

// The Piper voice that ships with the installer and is the fallback default.
export const DEFAULT_PIPER_MODEL = 'en_US-amy-medium'

// Native sample rates emitted by each engine on stdout (raw s16le mono PCM).
export const PIPER_SAMPLE_RATE = 22050
export const CLONE_SAMPLE_RATE = 24000

// A small, curated catalog of extra Piper voices that can be downloaded
// on demand (explicit, user-initiated) from the rhasspy/piper-voices repo.
// model -> { language folder, voice folder, quality }
export interface PiperCatalogEntry {
  model: string
  label: string
  language: string
  quality: string
  approxSizeMb: number
  // path components inside huggingface rhasspy/piper-voices
  hfPath: string // e.g. 'en/en_US/amy/medium'
}

export const PIPER_CATALOG: PiperCatalogEntry[] = [
  { model: 'en_US-amy-medium', label: 'Amy (US English)', language: 'en_US', quality: 'medium', approxSizeMb: 63, hfPath: 'en/en_US/amy/medium' },
  { model: 'en_US-ryan-high', label: 'Ryan (US English)', language: 'en_US', quality: 'high', approxSizeMb: 113, hfPath: 'en/en_US/ryan/high' },
  { model: 'en_GB-alan-medium', label: 'Alan (UK English)', language: 'en_GB', quality: 'medium', approxSizeMb: 63, hfPath: 'en/en_GB/alan/medium' },
  { model: 'en_US-libritts_r-medium', label: 'LibriTTS-R (US English)', language: 'en_US', quality: 'medium', approxSizeMb: 75, hfPath: 'en/en_US/libritts_r/medium' }
]

export const PIPER_VOICES_BASE_URL =
  'https://huggingface.co/rhasspy/piper-voices/resolve/main'

export const APP_NAME = 'Yapper'
