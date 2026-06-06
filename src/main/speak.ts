import { randomUUID } from 'crypto'
import type { WebContents } from 'electron'
import { IPC } from '@shared/constants'
import type { OverlayState, SpeakRequest } from '@shared/types'
import { Store } from './store'
import { TTSManager } from './tts/TTSManager'
import {
  ensureOverlayWindow,
  getMainWindow,
  getOverlayWindow,
  hideOverlay,
  showOverlay
} from './windows'

export interface SpeakDeps {
  store: Store
  tts: TTSManager
}

function pushOverlay(state: OverlayState): void {
  const win = ensureOverlayWindow()
  win.webContents.send(IPC.OVERLAY_STATE, state)
}

function send(target: WebContents, channel: string, payload: unknown): void {
  if (!target.isDestroyed()) target.send(channel, payload)
}

/**
 * Run a synthesis, streaming PCM to `target`, mirroring "speaking" on the overlay
 * HUD, and persisting a history entry on natural completion. Shared by the
 * Composer (target = its renderer) and the global hotkey (target = overlay).
 */
export async function speakUtterance(
  deps: SpeakDeps,
  req: SpeakRequest,
  target: WebContents
): Promise<string> {
  const { store, tts } = deps
  const requestId = randomUUID()
  const { meta } = tts.resolve(req)

  showOverlay()
  pushOverlay({ visible: true, voiceName: meta.voiceName, speaking: true })

  try {
    const { aborted } = await tts.speak(req, (pcm, sampleRate) => {
      // Slice so we transfer exactly this chunk, not the whole shared pool buffer.
      const ab = pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength)
      send(target, IPC.TTS_CHUNK, { requestId, pcm: ab, sampleRate, done: false })
    })

    send(target, IPC.TTS_DONE, { requestId })

    if (!aborted) {
      store.addHistory({
        id: requestId,
        text: req.text,
        voiceId: meta.voiceId,
        voiceName: meta.voiceName,
        createdAt: Date.now()
      })
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    send(target, IPC.TTS_ERROR, { requestId, message })
    // Make sure the main window surfaces hotkey-path errors too.
    const main = getMainWindow()
    if (main && main.webContents !== target) send(main.webContents, IPC.TTS_ERROR, { requestId, message })
  } finally {
    pushOverlay({ visible: false, voiceName: meta.voiceName, speaking: false })
    // Let the fade-out animation play before hiding the window.
    setTimeout(() => {
      if (!tts.speaking) hideOverlay()
    }, 700)
  }

  return requestId
}

export function stopSpeaking(deps: SpeakDeps): void {
  deps.tts.stop()
  const overlay = getOverlayWindow()
  if (overlay) overlay.webContents.send(IPC.OVERLAY_STATE, { visible: false, voiceName: '', speaking: false })
  hideOverlay()
}
