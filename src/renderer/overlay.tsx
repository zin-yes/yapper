import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { AnimatePresence, motion } from 'framer-motion'
import { Square, Volume2 } from 'lucide-react'
import type { OverlayState } from '@shared/types'
import { PcmPlayer } from './audio/pcm-player'
import { LevelMeter } from './components/LevelMeter'
import './styles.css'

function Overlay(): React.JSX.Element {
  const [state, setState] = useState<OverlayState>({ visible: false, voiceName: '', speaking: false })
  const [level, setLevel] = useState(0)
  const playerRef = useRef<PcmPlayer | null>(null)
  const rafRef = useRef<number | null>(null)

  const getPlayer = (): PcmPlayer => {
    if (!playerRef.current) playerRef.current = new PcmPlayer()
    return playerRef.current
  }

  useEffect(() => {
    const offState = window.yapper.overlay.onState((s) => setState(s))
    const offChunk = window.yapper.tts.onChunk((c) => getPlayer().enqueue(c.pcm, c.sampleRate))
    const offDone = window.yapper.tts.onDone(() => {
      /* fade handled by OVERLAY_STATE; audio drains on its own */
    })
    return () => {
      offState()
      offChunk()
      offDone()
    }
  }, [])

  // Reset the scheduler whenever a new utterance starts.
  useEffect(() => {
    if (state.speaking) getPlayer().reset()
  }, [state.speaking])

  useEffect(() => {
    if (!state.visible) {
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
  }, [state.visible])

  const stop = (): void => {
    void window.yapper.tts.stop()
    playerRef.current?.stop()
  }

  return (
    <AnimatePresence>
      {state.visible && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.18 }}
          className="flex h-screen w-screen items-center"
        >
          <div className="mx-2 flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-[#15151b]/95 px-3 py-2.5 shadow-xl shadow-black/40 backdrop-blur">
            <Volume2 size={18} className="shrink-0 text-emerald-400" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-medium text-white">{state.voiceName || 'Speaking'}</div>
              <LevelMeter level={level} active={state.speaking} bars={9} className="h-5" />
            </div>
            <button
              onClick={stop}
              aria-label="Stop"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-500 text-black hover:bg-rose-400"
            >
              <Square size={15} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

createRoot(document.getElementById('root')!).render(<Overlay />)
