import ElectronStore from 'electron-store'
import type { Settings, VoiceProfile, HistoryItem } from '@shared/types'
import {
  addHistory,
  deleteProfile,
  renameProfile,
  setDefaultProfile,
  upsertProfile
} from './store-logic'

interface StoreShape {
  settings: Settings
  profiles: VoiceProfile[]
  history: HistoryItem[]
}

const defaults: StoreShape = {
  settings: {
    defaultVoiceId: null,
    speed: 1,
    pitch: 0,
    volume: 1,
    theme: 'system',
    outputDeviceId: null,
    hotkey: 'Ctrl+Shift+Y',
    hotkeyMode: 'toggle',
    launchAtLogin: false,
    reducedMotion: false
  },
  profiles: [],
  history: []
}

export class Store {
  private s = new ElectronStore<StoreShape>({ defaults })

  getSettings(): Settings {
    return this.s.get('settings')
  }

  setSettings(p: Partial<Settings>): Settings {
    const next = { ...this.getSettings(), ...p }
    this.s.set('settings', next)
    return next
  }

  listProfiles(): VoiceProfile[] {
    return this.s.get('profiles')
  }

  upsertProfile(v: VoiceProfile): void {
    this.s.set('profiles', upsertProfile(this.listProfiles(), v))
  }

  deleteProfile(id: string): void {
    this.s.set('profiles', deleteProfile(this.listProfiles(), id))
    // If we deleted the default voice, clear the pointer.
    if (this.getSettings().defaultVoiceId === id) this.setSettings({ defaultVoiceId: null })
  }

  setDefaultProfile(id: string): void {
    this.s.set('profiles', setDefaultProfile(this.listProfiles(), id))
    this.setSettings({ defaultVoiceId: id })
  }

  renameProfile(id: string, name: string): void {
    this.s.set('profiles', renameProfile(this.listProfiles(), id, name))
  }

  addHistory(h: HistoryItem): void {
    this.s.set('history', addHistory(this.listHistory(), h))
  }

  listHistory(): HistoryItem[] {
    return this.s.get('history')
  }

  deleteHistory(id: string): void {
    this.s.set(
      'history',
      this.listHistory().filter((h) => h.id !== id)
    )
  }

  clearHistory(): void {
    this.s.set('history', [])
  }

  get path(): string {
    return this.s.path
  }
}
