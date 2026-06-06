import { ipcMain, dialog, shell, app } from 'electron'
import { join } from 'path'
import { IPC, CLONE_SCRIPT } from '@shared/constants'
import type { CloneResult, RecLevel, SpeakRequest, VoiceProfile } from '@shared/types'
import { Store } from './store'
import { TTSManager } from './tts/TTSManager'
import { CloneManager } from './clone/CloneManager'
import { ModelManager } from './models/ModelManager'
import { AudioService } from './audio/AudioService'
import { speakUtterance, stopSpeaking, type SpeakDeps } from './speak'
import {
  ensureCaptureWindow,
  getCaptureWindow,
  getMainWindow
} from './windows'

export interface IpcContext {
  store: Store
  tts: TTSManager
  clone: CloneManager
  models: ModelManager
}

export function registerIpc(ctx: IpcContext): void {
  const { store, tts, clone, models } = ctx
  const deps: SpeakDeps = { store, tts }
  const audio = new AudioService()

  const toMain = (channel: string, payload: unknown): void => {
    const main = getMainWindow()
    if (main) main.webContents.send(channel, payload)
  }
  const notifyVoicesChanged = (): VoiceProfile[] => {
    const list = store.listProfiles()
    toMain(IPC.VOICES_CHANGED, list)
    return list
  }

  // ---- settings -----------------------------------------------------------
  ipcMain.handle(IPC.SETTINGS_GET, () => store.getSettings())
  ipcMain.handle(IPC.SETTINGS_SET, (_e, p) => store.setSettings(p))

  // ---- voices -------------------------------------------------------------
  ipcMain.handle(IPC.VOICES_LIST, () => store.listProfiles())
  ipcMain.handle(IPC.VOICE_SET_DEFAULT, (_e, id: string) => {
    store.setDefaultProfile(id)
    return notifyVoicesChanged()
  })
  ipcMain.handle(IPC.VOICE_RENAME, (_e, { id, name }: { id: string; name: string }) => {
    store.renameProfile(id, name)
    return notifyVoicesChanged()
  })
  ipcMain.handle(IPC.VOICE_DELETE, async (_e, id: string) => {
    const profile = store.listProfiles().find((p) => p.id === id)
    store.deleteProfile(id)
    if (profile?.kind === 'clone') await clone.deleteProfileFiles(id)
    return notifyVoicesChanged()
  })
  ipcMain.handle(IPC.VOICE_TEST, async (e, id: string) => {
    const sample = CLONE_SCRIPT[2]
    return speakUtterance(deps, { text: sample, voiceId: id }, e.sender)
  })

  // ---- history ------------------------------------------------------------
  ipcMain.handle(IPC.HISTORY_LIST, () => store.listHistory())
  ipcMain.handle(IPC.HISTORY_DELETE, (_e, id: string) => {
    store.deleteHistory(id)
    return store.listHistory()
  })
  ipcMain.handle(IPC.HISTORY_CLEAR, () => {
    store.clearHistory()
    return store.listHistory()
  })

  // ---- synthesis ----------------------------------------------------------
  ipcMain.handle(IPC.TTS_SPEAK, (e, req: SpeakRequest) => speakUtterance(deps, req, e.sender))
  ipcMain.handle(IPC.TTS_STOP, () => stopSpeaking(deps))

  // Synthesize a whole utterance to a .wav on disk (Composer "Save", Library re-export).
  ipcMain.handle(
    IPC.TTS_EXPORT,
    async (_e, req: SpeakRequest & { suggestedName?: string }): Promise<string | null> => {
      const main = getMainWindow()
      const suggested = (req.suggestedName || 'yapper-clip').replace(/[^\w.-]+/g, '_')
      const options = {
        title: 'Export speech to WAV',
        defaultPath: join(app.getPath('music'), `${suggested}.wav`),
        filters: [{ name: 'WAV audio', extensions: ['wav'] }]
      }
      const result = main
        ? await dialog.showSaveDialog(main, options)
        : await dialog.showSaveDialog(options)
      if (result.canceled || !result.filePath) return null

      const chunks: Buffer[] = []
      let sampleRate = 22050
      await tts.speak({ text: req.text, voiceId: req.voiceId, speed: req.speed }, (pcm, sr) => {
        sampleRate = sr
        chunks.push(Buffer.from(pcm))
      })
      await audio.pcmToWav(Buffer.concat(chunks), sampleRate, result.filePath)
      return result.filePath
    }
  )

  // ---- recording orchestration (capture window is the mic surface) --------
  ipcMain.handle(IPC.RECORDER_REQUEST_START, () => {
    ensureCaptureWindow().webContents.send(IPC.REC_START)
  })
  ipcMain.handle(IPC.RECORDER_REQUEST_STOP, () => {
    getCaptureWindow()?.webContents.send(IPC.REC_STOP)
  })
  // capture → main → studio (live meter)
  ipcMain.handle(IPC.REC_LEVEL, (_e, payload: RecLevel) => {
    toMain(IPC.REC_LEVEL, payload)
  })
  // capture → main → studio (final recorded blob handed back for preview + clone)
  ipcMain.handle(IPC.REC_CHUNK, (_e, payload: { audio: ArrayBuffer }) => {
    toMain(IPC.REC_READY, payload)
  })

  // ---- cloning ------------------------------------------------------------
  ipcMain.handle(
    IPC.CLONE_CREATE,
    async (_e, { audio: data, name }: { audio: ArrayBuffer; name: string }): Promise<CloneResult> => {
      try {
        const profile = await clone.createFromRecording(Buffer.from(data), name, (p) =>
          toMain(IPC.CLONE_PROGRESS, p)
        )
        notifyVoicesChanged()
        return { ok: true, profile }
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) }
      }
    }
  )

  // ---- models / engine management ----------------------------------------
  ipcMain.handle(IPC.MODELS_LIST, () => models.list())
  ipcMain.handle(IPC.MODELS_DOWNLOAD, async (_e, model: string) => {
    try {
      await models.download(model, (p) => toMain(IPC.MODELS_DOWNLOAD_PROGRESS, p))
    } catch {
      /* error already reported via progress event */
    }
    return models.list()
  })
  ipcMain.handle(IPC.MODELS_DELETE, async (_e, model: string) => {
    await models.delete(model)
    return models.list()
  })

  // ---- misc ---------------------------------------------------------------
  ipcMain.handle(IPC.OPEN_DATA_FOLDER, () => shell.openPath(app.getPath('userData')))
}
