import { useMemo, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Mic, Square, Trash2, Star, Play, Pencil, Check, ShieldCheck, Loader2, AlertCircle } from 'lucide-react'
import { CLONE_SCRIPT, MIN_SAMPLE_SECONDS } from '@shared/constants'
import type { VoiceProfile } from '@shared/types'
import { useRecorder } from '../hooks/useRecorder'
import { useVoices } from '../hooks/useVoices'
import { Button } from '../components/Button'
import { Card, CardTitle } from '../components/Card'
import { cn } from '../lib/cn'

function qualityHint(level: number): { label: string; tone: string } {
  if (level < 0.04) return { label: 'Too quiet — move closer to the mic', tone: 'text-amber-300' }
  if (level > 0.9) return { label: 'Too loud — back off a little', tone: 'text-amber-300' }
  return { label: 'Good signal', tone: 'text-emerald-300' }
}

export function VoiceStudio(): React.JSX.Element {
  const recorder = useRecorder()
  const { voices, setDefault, rename, remove, test } = useVoices()
  const reduce = useReducedMotion()
  const [name, setName] = useState('My Voice')
  const [createError, setCreateError] = useState<string | null>(null)

  const elapsedSec = recorder.elapsedMs / 1000
  const progressToMin = Math.min(1, elapsedSec / MIN_SAMPLE_SECONDS)
  const recording = recorder.status === 'recording'
  const creating = recorder.status === 'creating'
  const hint = qualityHint(recorder.level)

  const ringSize = 168
  const radius = 76
  const circumference = 2 * Math.PI * radius

  const handleCreate = async (): Promise<void> => {
    setCreateError(null)
    const result = await recorder.create(name)
    if (!result.ok) setCreateError(result.error ?? 'Could not create the voice profile.')
  }

  const cloned = useMemo(() => voices.filter((v) => v.kind === 'clone'), [voices])

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-xl font-semibold">Voice Studio</h1>
        <p className="text-sm text-white/50">
          Record a short sample to clone your voice. Yapper makes it your default voice.
        </p>
      </header>

      <Card>
        <div className="flex items-start gap-3 text-sm text-white/70">
          <ShieldCheck size={18} className="mt-0.5 shrink-0 text-emerald-400" />
          <p>
            Your recording never leaves this device. Everything is processed locally and stored only on
            your computer.
          </p>
        </div>
      </Card>

      <Card>
        <CardTitle subtitle={`Read these aloud naturally. Aim for at least ${MIN_SAMPLE_SECONDS} seconds.`}>
          Record your voice
        </CardTitle>

        <div className="grid gap-6 sm:grid-cols-[auto_1fr] sm:items-center">
          {/* Circular record button with level ring + progress ring */}
          <div className="relative mx-auto" style={{ width: ringSize, height: ringSize }}>
            {recording && !reduce && (
              <motion.div
                className="absolute inset-0 rounded-full bg-rose-500/20"
                animate={{ scale: 1 + recorder.level * 0.6, opacity: 0.3 + recorder.level * 0.5 }}
                transition={{ type: 'spring', stiffness: 260, damping: 18 }}
              />
            )}
            <svg width={ringSize} height={ringSize} className="absolute inset-0 -rotate-90">
              <circle cx={ringSize / 2} cy={ringSize / 2} r={radius} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={6} />
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                fill="none"
                stroke="rgb(16 185 129)"
                strokeWidth={6}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={circumference * (1 - progressToMin)}
              />
            </svg>
            <button
              onClick={() => (recording ? void recorder.stop() : void recorder.start())}
              disabled={creating}
              aria-label={recording ? 'Stop recording' : 'Start recording'}
              className={cn(
                'absolute inset-6 flex flex-col items-center justify-center rounded-full text-sm font-medium transition-colors',
                recording ? 'bg-rose-500 text-black' : 'bg-emerald-500 text-black hover:bg-emerald-400',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-50'
              )}
            >
              {recording ? <Square size={26} /> : <Mic size={26} />}
              <span className="mt-1">{recording ? 'Stop' : 'Record'}</span>
            </button>
          </div>

          <div className="space-y-3">
            <ol className="space-y-1.5 text-sm text-white/70">
              {CLONE_SCRIPT.map((line, i) => (
                <li key={i} className="flex gap-2">
                  <span className="text-white/30">{i + 1}.</span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
            <div className="flex items-center gap-3 text-xs">
              <span className="tabular-nums text-white/60">
                {elapsedSec.toFixed(1)}s / {MIN_SAMPLE_SECONDS}s
              </span>
              {recording && <span className={hint.tone}>{hint.label}</span>}
            </div>
          </div>
        </div>

        {/* After recording: preview + create */}
        <AnimatePresence>
          {recorder.status === 'recorded' && recorder.previewUrl && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-5 space-y-3 overflow-hidden border-t border-white/10 pt-5"
            >
              <audio controls src={recorder.previewUrl} className="w-full" />
              <div className="flex flex-wrap items-center gap-3">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Voice name"
                  aria-label="Voice name"
                  className="rounded-lg bg-white/5 px-3 py-2 text-sm ring-1 ring-white/10 focus:outline-none focus:ring-2 focus:ring-emerald-400/60"
                />
                <Button variant="primary" onClick={handleCreate}>
                  Create Voice Profile
                </Button>
                <Button variant="ghost" onClick={recorder.discard}>
                  Re-record
                </Button>
              </div>
            </motion.div>
          )}

          {creating && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-5 space-y-2">
              <div className="flex items-center gap-2 text-sm text-white/70">
                <Loader2 size={16} className="animate-spin" /> Building your voice profile…
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                <motion.div
                  className="h-full bg-emerald-500"
                  animate={{ width: `${Math.round(recorder.progress * 100)}%` }}
                  transition={{ ease: 'easeOut' }}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {createError && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200" role="alert">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            <span>{createError}</span>
          </div>
        )}
      </Card>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-white/80">Your cloned voices</h2>
        {cloned.length === 0 ? (
          <p className="text-sm text-white/40">No cloned voices yet. Record a sample above to create one.</p>
        ) : (
          <div className="grid gap-3">
            {cloned.map((v) => (
              <VoiceCard
                key={v.id}
                voice={v}
                onSetDefault={() => setDefault(v.id)}
                onTest={() => test(v.id)}
                onRename={(n) => rename(v.id, n)}
                onDelete={() => {
                  if (confirm(`Delete "${v.name}"? This cannot be undone.`)) void remove(v.id)
                }}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function VoiceCard({
  voice,
  onSetDefault,
  onTest,
  onRename,
  onDelete
}: {
  voice: VoiceProfile
  onSetDefault: () => void
  onTest: () => void
  onRename: (name: string) => void
  onDelete: () => void
}): React.JSX.Element {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(voice.name)

  const commit = (): void => {
    setEditing(false)
    if (draft.trim() && draft !== voice.name) onRename(draft.trim())
  }

  return (
    <Card className="flex flex-wrap items-center gap-3">
      <div className="flex-1 min-w-[12rem]">
        {editing ? (
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => e.key === 'Enter' && commit()}
            className="rounded-md bg-white/10 px-2 py-1 text-sm ring-1 ring-white/15 focus:outline-none"
            aria-label="Rename voice"
          />
        ) : (
          <div className="flex items-center gap-2">
            <span className="font-medium">{voice.name}</span>
            {voice.isDefault && (
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">
                default
              </span>
            )}
          </div>
        )}
        <div className="mt-0.5 text-xs text-white/40">
          Cloned · {new Date(voice.createdAt).toLocaleDateString()}
          {voice.sampleDurationSec ? ` · ${voice.sampleDurationSec.toFixed(0)}s sample` : ''}
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <Button variant="ghost" onClick={onTest} ariaLabel="Test voice" title="Test">
          <Play size={16} />
        </Button>
        <Button
          variant="ghost"
          onClick={() => (editing ? commit() : setEditing(true))}
          ariaLabel="Rename voice"
          title="Rename"
        >
          {editing ? <Check size={16} /> : <Pencil size={16} />}
        </Button>
        <Button
          variant={voice.isDefault ? 'secondary' : 'ghost'}
          onClick={onSetDefault}
          disabled={voice.isDefault}
          ariaLabel="Set as default"
          title="Set as default"
        >
          <Star size={16} className={voice.isDefault ? 'fill-emerald-400 text-emerald-400' : ''} />
        </Button>
        <Button variant="ghost" onClick={onDelete} ariaLabel="Delete voice" title="Delete">
          <Trash2 size={16} className="text-rose-300" />
        </Button>
      </div>
    </Card>
  )
}
