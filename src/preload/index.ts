import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { IPC } from '@shared/constants'
import type {
  CloneResult,
  DownloadProgress,
  HistoryItem,
  ModelsInfo,
  OverlayState,
  RecLevel,
  Settings,
  SpeakRequest,
  TTSChunk,
  VoiceProfile
} from '@shared/types'

type Unsub = () => void

function on<T>(channel: string, cb: (payload: T) => void): Unsub {
  const handler = (_e: IpcRendererEvent, payload: T): void => cb(payload)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

const api = {
  settings: {
    get: (): Promise<Settings> => ipcRenderer.invoke(IPC.SETTINGS_GET),
    set: (p: Partial<Settings>): Promise<Settings> => ipcRenderer.invoke(IPC.SETTINGS_SET, p)
  },

  voices: {
    list: (): Promise<VoiceProfile[]> => ipcRenderer.invoke(IPC.VOICES_LIST),
    setDefault: (id: string): Promise<VoiceProfile[]> => ipcRenderer.invoke(IPC.VOICE_SET_DEFAULT, id),
    rename: (id: string, name: string): Promise<VoiceProfile[]> =>
      ipcRenderer.invoke(IPC.VOICE_RENAME, { id, name }),
    remove: (id: string): Promise<VoiceProfile[]> => ipcRenderer.invoke(IPC.VOICE_DELETE, id),
    test: (id: string): Promise<string> => ipcRenderer.invoke(IPC.VOICE_TEST, id),
    onChanged: (cb: (voices: VoiceProfile[]) => void): Unsub => on(IPC.VOICES_CHANGED, cb)
  },

  tts: {
    speak: (req: SpeakRequest): Promise<string> => ipcRenderer.invoke(IPC.TTS_SPEAK, req),
    stop: (): Promise<void> => ipcRenderer.invoke(IPC.TTS_STOP),
    export: (req: SpeakRequest & { suggestedName?: string }): Promise<string | null> =>
      ipcRenderer.invoke(IPC.TTS_EXPORT, req),
    onChunk: (cb: (c: TTSChunk) => void): Unsub => on(IPC.TTS_CHUNK, cb),
    onDone: (cb: (id: string) => void): Unsub =>
      on<{ requestId: string }>(IPC.TTS_DONE, (p) => cb(p.requestId)),
    onError: (cb: (e: { requestId: string; message: string }) => void): Unsub => on(IPC.TTS_ERROR, cb)
  },

  recorder: {
    // controlling renderer (Voice Studio)
    start: (): Promise<void> => ipcRenderer.invoke(IPC.RECORDER_REQUEST_START),
    stop: (): Promise<void> => ipcRenderer.invoke(IPC.RECORDER_REQUEST_STOP),
    onLevel: (cb: (l: RecLevel) => void): Unsub => on(IPC.REC_LEVEL, cb),
    onReady: (cb: (p: { audio: ArrayBuffer }) => void): Unsub => on(IPC.REC_READY, cb),
    // hidden capture window
    onStart: (cb: () => void): Unsub => on(IPC.REC_START, () => cb()),
    onStop: (cb: () => void): Unsub => on(IPC.REC_STOP, () => cb()),
    level: (payload: RecLevel): Promise<void> => ipcRenderer.invoke(IPC.REC_LEVEL, payload),
    deliver: (audio: ArrayBuffer): Promise<void> => ipcRenderer.invoke(IPC.REC_CHUNK, { audio })
  },

  clone: {
    create: (audio: ArrayBuffer, name: string): Promise<CloneResult> =>
      ipcRenderer.invoke(IPC.CLONE_CREATE, { audio, name }),
    onProgress: (cb: (p: number) => void): Unsub => on(IPC.CLONE_PROGRESS, cb)
  },

  models: {
    list: (): Promise<ModelsInfo> => ipcRenderer.invoke(IPC.MODELS_LIST),
    download: (model: string): Promise<ModelsInfo> => ipcRenderer.invoke(IPC.MODELS_DOWNLOAD, model),
    remove: (model: string): Promise<ModelsInfo> => ipcRenderer.invoke(IPC.MODELS_DELETE, model),
    onDownloadProgress: (cb: (p: DownloadProgress) => void): Unsub =>
      on(IPC.MODELS_DOWNLOAD_PROGRESS, cb)
  },

  history: {
    list: (): Promise<HistoryItem[]> => ipcRenderer.invoke(IPC.HISTORY_LIST),
    remove: (id: string): Promise<HistoryItem[]> => ipcRenderer.invoke(IPC.HISTORY_DELETE, id),
    clear: (): Promise<HistoryItem[]> => ipcRenderer.invoke(IPC.HISTORY_CLEAR)
  },

  overlay: {
    onState: (cb: (s: OverlayState) => void): Unsub => on(IPC.OVERLAY_STATE, cb)
  },

  app: {
    openDataFolder: (): Promise<string> => ipcRenderer.invoke(IPC.OPEN_DATA_FOLDER)
  }
}

contextBridge.exposeInMainWorld('yapper', api)

export type YapperApi = typeof api
