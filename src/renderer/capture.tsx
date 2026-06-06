import { useEffect } from 'react'
import { createRoot } from 'react-dom/client'

/**
 * Hidden renderer whose only job is microphone access. The main process tells it
 * to start/stop; it streams a live level back and delivers the final recording.
 */
function Capture(): null {
  useEffect(() => {
    let media: MediaStream | null = null
    let recorder: MediaRecorder | null = null
    let chunks: Blob[] = []
    let audioCtx: AudioContext | null = null
    let analyser: AnalyserNode | null = null
    let raf: number | null = null
    let startedAt = 0
    let lastEmit = 0

    const pickMime = (): string | undefined => {
      const prefs = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']
      return prefs.find((m) => MediaRecorder.isTypeSupported(m))
    }

    const meter = (): void => {
      if (!analyser) return
      const now = performance.now()
      if (now - lastEmit > 80) {
        lastEmit = now
        const data = new Uint8Array(new ArrayBuffer(analyser.fftSize))
        analyser.getByteTimeDomainData(data)
        let sum = 0
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128
          sum += v * v
        }
        const level = Math.min(1, Math.sqrt(sum / data.length) * 2.2)
        void window.yapper.recorder.level({ level, elapsedMs: now - startedAt })
      }
      raf = requestAnimationFrame(meter)
    }

    const cleanup = (): void => {
      if (raf) cancelAnimationFrame(raf)
      raf = null
      media?.getTracks().forEach((t) => t.stop())
      media = null
      void audioCtx?.close()
      audioCtx = null
      analyser = null
    }

    const start = async (): Promise<void> => {
      try {
        media = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 }
        })
      } catch {
        return
      }
      chunks = []
      startedAt = performance.now()
      lastEmit = 0

      audioCtx = new AudioContext()
      analyser = audioCtx.createAnalyser()
      analyser.fftSize = 512
      audioCtx.createMediaStreamSource(media).connect(analyser)
      raf = requestAnimationFrame(meter)

      const mimeType = pickMime()
      recorder = mimeType ? new MediaRecorder(media, { mimeType }) : new MediaRecorder(media)
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data)
      }
      recorder.start(250) // gather chunks every 250ms
    }

    const stop = async (): Promise<void> => {
      const mr = recorder
      if (!mr) {
        cleanup()
        return
      }
      await new Promise<void>((resolve) => {
        mr.onstop = () => resolve()
        mr.stop()
      })
      const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' })
      const buf = await blob.arrayBuffer()
      cleanup()
      recorder = null
      await window.yapper.recorder.deliver(buf)
    }

    const offStart = window.yapper.recorder.onStart(() => void start())
    const offStop = window.yapper.recorder.onStop(() => void stop())
    return () => {
      offStart()
      offStop()
      cleanup()
    }
  }, [])

  return null
}

createRoot(document.getElementById('root')!).render(<Capture />)
