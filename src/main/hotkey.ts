import { uIOhook, UiohookKey, type UiohookKeyboardEvent } from 'uiohook-napi'
import { clipboard } from 'electron'
import { Store } from './store'
import { TTSManager } from './tts/TTSManager'
import { speakUtterance, stopSpeaking } from './speak'
import { ensureOverlayWindow } from './windows'

interface ParsedHotkey {
  ctrl: boolean
  shift: boolean
  alt: boolean
  meta: boolean
  keycode: number | null
}

const KEY_ALIASES: Record<string, keyof typeof UiohookKey> = {
  SPACE: 'Space',
  ENTER: 'Enter',
  RETURN: 'Enter',
  TAB: 'Tab',
  ESC: 'Escape',
  ESCAPE: 'Escape'
}

/** Parse a string like "Ctrl+Shift+Y" into modifier flags + a uiohook keycode. */
export function parseHotkey(spec: string): ParsedHotkey {
  const parts = spec.split('+').map((p) => p.trim()).filter(Boolean)
  const parsed: ParsedHotkey = { ctrl: false, shift: false, alt: false, meta: false, keycode: null }
  for (const part of parts) {
    const u = part.toUpperCase()
    if (u === 'CTRL' || u === 'CONTROL') parsed.ctrl = true
    else if (u === 'SHIFT') parsed.shift = true
    else if (u === 'ALT' || u === 'OPTION') parsed.alt = true
    else if (u === 'META' || u === 'CMD' || u === 'WIN' || u === 'SUPER') parsed.meta = true
    else {
      const name = KEY_ALIASES[u] ?? (u.length === 1 ? (u as keyof typeof UiohookKey) : undefined)
      if (name && name in UiohookKey) parsed.keycode = UiohookKey[name]
    }
  }
  return parsed
}

function matches(e: UiohookKeyboardEvent, hk: ParsedHotkey): boolean {
  return (
    hk.keycode !== null &&
    e.keycode === hk.keycode &&
    e.ctrlKey === hk.ctrl &&
    e.shiftKey === hk.shift &&
    e.altKey === hk.alt &&
    e.metaKey === hk.meta
  )
}

export function registerHotkey(store: Store, tts: TTSManager): void {
  let comboActive = false

  const trigger = (): void => {
    if (tts.speaking) {
      stopSpeaking({ store, tts })
      return
    }
    const text = clipboard.readText().trim()
    if (!text) return
    const overlay = ensureOverlayWindow()
    void speakUtterance({ store, tts }, { text }, overlay.webContents)
  }

  uIOhook.on('keydown', (e) => {
    const hk = parseHotkey(store.getSettings().hotkey)
    if (matches(e, hk)) {
      if (!comboActive) {
        comboActive = true
        trigger()
      }
    }
  })

  uIOhook.on('keyup', (e) => {
    const hk = parseHotkey(store.getSettings().hotkey)
    if (hk.keycode !== null && e.keycode === hk.keycode) {
      comboActive = false
      // In push-to-talk mode, releasing the key stops playback.
      if (store.getSettings().hotkeyMode === 'push' && tts.speaking) {
        stopSpeaking({ store, tts })
      }
    }
  })

  try {
    uIOhook.start()
  } catch {
    // uiohook may fail to start in restricted/headless environments; the app
    // still works without a global hotkey.
  }
}
