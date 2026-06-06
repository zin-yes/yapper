import { useCallback, useEffect, useRef, useState } from 'react'
import type { CloneResult } from '@shared/types'

export type RecorderStatus = 'idle' | 'recording' | 'recorded' | 'creating'

export function useRecorder(): {
  status: RecorderStatus
  level: number
  elapsedMs: number
  previewUrl: string | null
  progress: number
  start: () => Promise<void>
  stop: () => Promise<void>
  discard: () => void
  create: (name: string) => Promise<CloneResult>
} {
  const [status, setStatus] = useState<RecorderStatus>('idle')
  const [level, setLevel] = useState(0)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [progress, setProgress] = useState(0)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const audioRef = useRef<ArrayBuffer | null>(null)
  const urlRef = useRef<string | null>(null)

  const revoke = useCallback(() => {
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current)
      urlRef.current = null
    }
  }, [])

  useEffect(() => {
    const offLevel = window.yapper.recorder.onLevel((l) => {
      setLevel(l.level)
      setElapsedMs(l.elapsedMs)
    })
    const offReady = window.yapper.recorder.onReady(({ audio }) => {
      audioRef.current = audio
      revoke()
      const url = URL.createObjectURL(new Blob([audio], { type: 'audio/webm' }))
      urlRef.current = url
      setPreviewUrl(url)
      setStatus('recorded')
    })
    const offProgress = window.yapper.clone.onProgress((p) => setProgress(p))
    return () => {
      offLevel()
      offReady()
      offProgress()
      revoke()
    }
  }, [revoke])

  const start = useCallback(async () => {
    setLevel(0)
    setElapsedMs(0)
    audioRef.current = null
    revoke()
    setPreviewUrl(null)
    setStatus('recording')
    await window.yapper.recorder.start()
  }, [revoke])

  const stop = useCallback(async () => {
    await window.yapper.recorder.stop()
    // status flips to 'recorded' when onReady fires with the captured audio.
  }, [])

  const discard = useCallback(() => {
    audioRef.current = null
    revoke()
    setPreviewUrl(null)
    setProgress(0)
    setStatus('idle')
  }, [revoke])

  const create = useCallback(async (name: string): Promise<CloneResult> => {
    if (!audioRef.current) return { ok: false, error: 'No recording to clone.' }
    setStatus('creating')
    setProgress(0)
    const result = await window.yapper.clone.create(audioRef.current, name)
    if (result.ok) {
      discard()
    } else {
      setStatus('recorded')
    }
    return result
  }, [discard])

  return { status, level, elapsedMs, previewUrl, progress, start, stop, discard, create }
}
