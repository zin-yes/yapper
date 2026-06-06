import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { SpeakRequest } from '@shared/types'
import { PcmPlayer } from '../audio/pcm-player'

interface PlaybackValue {
  speaking: boolean
  level: number
  error: string | null
  speak: (req: SpeakRequest) => Promise<void>
  stop: () => void
  setVolume: (v: number) => void
  clearError: () => void
}

const PlaybackContext = createContext<PlaybackValue | null>(null)

/**
 * Owns the single shared PcmPlayer for the main window so that audio plays no
 * matter which route is mounted (e.g. Voice Studio's "Test" button), without two
 * components ever enqueuing the same stream twice.
 */
export function PlaybackProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const playerRef = useRef<PcmPlayer | null>(null)
  const streamActive = useRef(false)
  const [speaking, setSpeaking] = useState(false)
  const [level, setLevel] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const rafRef = useRef<number | null>(null)

  const getPlayer = (): PcmPlayer => {
    if (!playerRef.current) playerRef.current = new PcmPlayer()
    return playerRef.current
  }

  useEffect(() => {
    const offChunk = window.yapper.tts.onChunk((c) => {
      if (!streamActive.current) {
        streamActive.current = true
        getPlayer().reset()
        setSpeaking(true)
      }
      getPlayer().enqueue(c.pcm, c.sampleRate)
    })
    const offDone = window.yapper.tts.onDone(() => {
      streamActive.current = false
      const drainMs = Math.ceil(getPlayer().pending * 1000) + 60
      window.setTimeout(() => {
        if (!streamActive.current) setSpeaking(false)
      }, drainMs)
    })
    const offError = window.yapper.tts.onError((e) => {
      streamActive.current = false
      setError(e.message)
      setSpeaking(false)
    })
    return () => {
      offChunk()
      offDone()
      offError()
    }
  }, [])

  useEffect(() => {
    if (!speaking) {
      setLevel(0)
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      return
    }
    const tick = (): void => {
      setLevel(getPlayer().level())
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [speaking])

  const speak = useCallback(async (req: SpeakRequest) => {
    if (!req.text.trim()) return
    setError(null)
    streamActive.current = false
    setSpeaking(true)
    try {
      await window.yapper.tts.speak(req)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setSpeaking(false)
    }
  }, [])

  const stop = useCallback(() => {
    void window.yapper.tts.stop()
    playerRef.current?.stop()
    streamActive.current = false
    setSpeaking(false)
  }, [])

  const setVolume = useCallback((v: number) => getPlayer().setVolume(v), [])
  const clearError = useCallback(() => setError(null), [])

  return (
    <PlaybackContext.Provider value={{ speaking, level, error, speak, stop, setVolume, clearError }}>
      {children}
    </PlaybackContext.Provider>
  )
}

export function usePlaybackContext(): PlaybackValue {
  const ctx = useContext(PlaybackContext)
  if (!ctx) throw new Error('usePlaybackContext must be used within a PlaybackProvider')
  return ctx
}
