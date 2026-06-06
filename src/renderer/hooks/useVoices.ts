import { useCallback, useEffect, useMemo, useState } from 'react'
import type { VoiceProfile } from '@shared/types'

export function useVoices(): {
  voices: VoiceProfile[]
  defaultId: string | null
  loading: boolean
  refresh: () => Promise<void>
  setDefault: (id: string) => Promise<void>
  rename: (id: string, name: string) => Promise<void>
  remove: (id: string) => Promise<void>
  test: (id: string) => Promise<void>
} {
  const [voices, setVoices] = useState<VoiceProfile[]>([])
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    const list = await window.yapper.voices.list()
    setVoices(sortVoices(list))
    setLoading(false)
  }, [])

  useEffect(() => {
    void refresh()
    const off = window.yapper.voices.onChanged((list) => setVoices(sortVoices(list)))
    return off
  }, [refresh])

  const defaultId = useMemo(() => voices.find((v) => v.isDefault)?.id ?? null, [voices])

  const setDefault = useCallback(async (id: string) => {
    setVoices(sortVoices(await window.yapper.voices.setDefault(id)))
  }, [])
  const rename = useCallback(async (id: string, name: string) => {
    setVoices(sortVoices(await window.yapper.voices.rename(id, name)))
  }, [])
  const remove = useCallback(async (id: string) => {
    setVoices(sortVoices(await window.yapper.voices.remove(id)))
  }, [])
  const test = useCallback(async (id: string) => {
    await window.yapper.voices.test(id)
  }, [])

  return { voices, defaultId, loading, refresh, setDefault, rename, remove, test }
}

/** Cloned voices first (they're the headline feature), then alphabetical. */
function sortVoices(list: VoiceProfile[]): VoiceProfile[] {
  return [...list].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'clone' ? -1 : 1
    if (!!a.isDefault !== !!b.isDefault) return a.isDefault ? -1 : 1
    return a.name.localeCompare(b.name)
  })
}
