// Pure, side-effect-free helpers for profile/history bookkeeping.
// Kept free of electron imports so they can be unit-tested with `node --test`.
import type { VoiceProfile, HistoryItem } from '@shared/types'

export const HISTORY_CAP = 500

/**
 * Insert or replace a profile. When the incoming profile is marked default,
 * every other profile is demoted so exactly one default exists.
 */
export function upsertProfile(profiles: VoiceProfile[], v: VoiceProfile): VoiceProfile[] {
  const others = profiles.filter((p) => p.id !== v.id)
  if (v.isDefault) {
    for (const p of others) p.isDefault = false
  }
  return [...others, v]
}

export function deleteProfile(profiles: VoiceProfile[], id: string): VoiceProfile[] {
  return profiles.filter((p) => p.id !== id)
}

/** Mark a single profile id as default; clears the flag on all others. */
export function setDefaultProfile(profiles: VoiceProfile[], id: string): VoiceProfile[] {
  return profiles.map((p) => ({ ...p, isDefault: p.id === id }))
}

export function renameProfile(profiles: VoiceProfile[], id: string, name: string): VoiceProfile[] {
  return profiles.map((p) => (p.id === id ? { ...p, name } : p))
}

/** Prepend the newest item and cap the history length. */
export function addHistory(history: HistoryItem[], item: HistoryItem): HistoryItem[] {
  return [item, ...history].slice(0, HISTORY_CAP)
}

/**
 * Resolve which profile should be used for a request, falling back to the
 * stored default and finally to `undefined` (caller then uses a built-in voice).
 */
export function resolveProfile(
  profiles: VoiceProfile[],
  requestedId: string | undefined,
  defaultId: string | null
): VoiceProfile | undefined {
  const id = requestedId ?? defaultId ?? undefined
  if (!id) return undefined
  return profiles.find((p) => p.id === id)
}
