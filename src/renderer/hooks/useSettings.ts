import { useCallback, useEffect, useState } from 'react'
import type { Settings } from '@shared/types'

export function useSettings(): {
  settings: Settings | null
  update: (p: Partial<Settings>) => Promise<void>
  loading: boolean
} {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    window.yapper.settings.get().then((s) => {
      if (alive) {
        setSettings(s)
        setLoading(false)
      }
    })
    return () => {
      alive = false
    }
  }, [])

  const update = useCallback(async (p: Partial<Settings>) => {
    const next = await window.yapper.settings.set(p)
    setSettings(next)
  }, [])

  return { settings, update, loading }
}
