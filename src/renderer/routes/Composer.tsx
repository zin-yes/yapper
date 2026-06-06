import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Play, Square, Save, Loader2, AlertCircle } from 'lucide-react'
import { useVoices } from '../hooks/useVoices'
import { usePlayback } from '../hooks/usePlayback'
import { useSettings } from '../hooks/useSettings'
import { Button } from '../components/Button'
import { Slider } from '../components/Slider'
import { LevelMeter } from '../components/LevelMeter'
import { VoicePicker } from '../components/VoicePicker'

export function Composer(): React.JSX.Element {
  const { voices, defaultId } = useVoices()
  const { settings } = useSettings()
  const { speaking, level, error, speak, stop, setVolume, clearError } = usePlayback()

  const [text, setText] = useState('')
  const [voiceId, setVoiceId] = useState<string | undefined>(undefined)
  const [speed, setSpeed] = useState(1)
  const [pitch, setPitch] = useState(0)
  const [volume, setVol] = useState(1)
  const [exporting, setExporting] = useState(false)
  const [savedPath, setSavedPath] = useState<string | null>(null)
  const initialized = useRef(false)

  // Seed slider defaults from persisted settings once.
  useEffect(() => {
    if (settings && !initialized.current) {
      initialized.current = true
      setSpeed(settings.speed)
      setPitch(settings.pitch)
      setVol(settings.volume)
      setVolume(settings.volume)
    }
  }, [settings, setVolume])

  const activeVoice = voiceId ?? defaultId ?? undefined

  const doSpeak = (): void => {
    setSavedPath(null)
    void speak({ text, voiceId: activeVoice, speed, pitch })
  }

  const doExport = async (): Promise<void> => {
    if (!text.trim()) return
    setExporting(true)
    setSavedPath(null)
    try {
      const path = await window.yapper.tts.export({
        text,
        voiceId: activeVoice,
        speed,
        suggestedName: text.slice(0, 24)
      })
      if (path) setSavedPath(path)
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <header>
        <h1 className="text-xl font-semibold">Speak</h1>
        <p className="text-sm text-white/50">Type something and Yapper will say it — fully offline.</p>
      </header>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') doSpeak()
          if (e.key === 'Escape') stop()
        }}
        placeholder="Type something and Yapper will say it…"
        aria-label="Text to speak"
        className="h-48 w-full resize-none rounded-xl bg-white/5 p-4 text-[15px] leading-relaxed text-white outline-none ring-1 ring-white/10 focus:ring-2 focus:ring-emerald-400/60"
      />

      <div className="flex flex-wrap items-center gap-3">
        <VoicePicker voices={voices} value={activeVoice} onChange={setVoiceId} />

        {!speaking ? (
          <Button variant="primary" onClick={doSpeak} disabled={!text.trim()} ariaLabel="Speak">
            <Play size={18} /> Speak
          </Button>
        ) : (
          <Button variant="danger" onClick={stop} ariaLabel="Stop">
            <Square size={18} /> Stop
          </Button>
        )}

        <Button onClick={doExport} disabled={!text.trim() || exporting} ariaLabel="Save to WAV">
          {exporting ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />} Save to WAV
        </Button>

        <span className="ml-auto text-xs text-white/40">⌘/Ctrl + Enter to speak · Esc to stop</span>
      </div>

      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
        <LevelMeter level={level} active={speaking} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Slider label="Speed" value={speed} min={0.5} max={2} step={0.05} onChange={setSpeed} format={(v) => `${v.toFixed(2)}×`} />
        <Slider label="Pitch" value={pitch} min={-12} max={12} step={1} onChange={setPitch} format={(v) => `${v > 0 ? '+' : ''}${v} st`} />
        <Slider
          label="Volume"
          value={volume}
          min={0}
          max={1}
          step={0.01}
          onChange={(v) => {
            setVol(v)
            setVolume(v)
          }}
          format={(v) => `${Math.round(v * 100)}%`}
        />
      </div>

      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200"
            role="alert"
          >
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            <div className="flex-1">{error}</div>
            <button onClick={clearError} className="text-rose-200/70 hover:text-white" aria-label="Dismiss">
              ×
            </button>
          </motion.div>
        )}
        {savedPath && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200"
          >
            Saved to <span className="font-mono">{savedPath}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
