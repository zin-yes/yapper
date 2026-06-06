import { useCallback, useEffect, useMemo, useState } from 'react'
import { Download, Trash2, FolderOpen, CheckCircle2, XCircle, Loader2 } from 'lucide-react'
import type { DownloadProgress, ModelsInfo, Settings as SettingsType } from '@shared/types'
import { useSettings } from '../hooks/useSettings'
import { useVoices } from '../hooks/useVoices'
import { Button } from '../components/Button'
import { Card, CardTitle } from '../components/Card'
import { Slider } from '../components/Slider'
import { cn } from '../lib/cn'

export function Settings(): React.JSX.Element {
  const { settings, update } = useSettings()
  const { voices } = useVoices()
  const [models, setModels] = useState<ModelsInfo | null>(null)
  const [progress, setProgress] = useState<Record<string, DownloadProgress>>({})
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])

  const refreshModels = useCallback(async () => setModels(await window.yapper.models.list()), [])

  useEffect(() => {
    void refreshModels()
    const off = window.yapper.models.onDownloadProgress((p) =>
      setProgress((prev) => ({ ...prev, [p.model]: p }))
    )
    return off
  }, [refreshModels])

  useEffect(() => {
    navigator.mediaDevices
      ?.enumerateDevices()
      .then((d) => setDevices(d.filter((x) => x.kind === 'audiooutput')))
      .catch(() => setDevices([]))
  }, [])

  const download = async (model: string): Promise<void> => {
    setProgress((p) => ({ ...p, [model]: { model, received: 0, total: 0, done: false } }))
    setModels(await window.yapper.models.download(model))
    await refreshModels()
  }
  const removeModel = async (model: string): Promise<void> => {
    setModels(await window.yapper.models.remove(model))
  }

  if (!settings) {
    return <div className="p-6 text-white/50">Loading…</div>
  }

  const set = (p: Partial<SettingsType>): void => void update(p)

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-xl font-semibold">Settings</h1>
        <p className="text-sm text-white/50">Engines, voices, and how Yapper behaves.</p>
      </header>

      {/* Engines + model management */}
      <Card>
        <CardTitle subtitle="Native engines ship in resources/ and run fully offline.">
          Engines &amp; models
        </CardTitle>

        {models && (
          <div className="mb-4 flex flex-wrap gap-3 text-sm">
            <EngineBadge label="Piper TTS" ok={models.engines.piperInstalled} />
            <EngineBadge label="Cloning engine" ok={models.engines.cloneInstalled} />
            <EngineBadge label="ffmpeg" ok={models.engines.ffmpegInstalled} />
          </div>
        )}
        {models && !models.engines.piperInstalled && (
          <p className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            Engines aren&apos;t installed yet. Run <span className="font-mono">npm run setup</span> to fetch
            them into <span className="font-mono">resources/</span>.
          </p>
        )}

        <div className="space-y-2">
          {models?.catalog.map((c) => {
            const prog = progress[c.model]
            const downloading = prog && !prog.done
            const pct = prog && prog.total ? Math.round((prog.received / prog.total) * 100) : 0
            return (
              <div
                key={c.model}
                className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2"
              >
                <div className="flex-1">
                  <div className="text-sm">{c.label}</div>
                  <div className="text-xs text-white/40">
                    {c.model} · {c.quality} · ~{c.approxSizeMb} MB
                  </div>
                  {downloading && (
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                    </div>
                  )}
                  {prog?.error && <div className="mt-1 text-xs text-rose-300">{prog.error}</div>}
                </div>
                {c.installed ? (
                  <Button variant="ghost" onClick={() => removeModel(c.model)} ariaLabel="Delete voice">
                    <Trash2 size={16} className="text-rose-300" />
                  </Button>
                ) : (
                  <Button variant="secondary" onClick={() => download(c.model)} disabled={!!downloading}>
                    {downloading ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                    {downloading ? `${pct}%` : 'Download'}
                  </Button>
                )}
              </div>
            )
          })}
        </div>
      </Card>

      {/* Defaults */}
      <Card>
        <CardTitle>Defaults</CardTitle>
        <div className="space-y-4">
          <Field label="Default voice">
            <select
              value={settings.defaultVoiceId ?? ''}
              onChange={(e) => set({ defaultVoiceId: e.target.value || null })}
              className="rounded-lg bg-white/5 px-3 py-2 text-sm ring-1 ring-white/10 focus:outline-none focus:ring-2 focus:ring-emerald-400/60"
            >
              <option value="">Built-in voice</option>
              {voices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                  {v.kind === 'clone' ? ' (your voice)' : ''}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Slider label="Default speed" value={settings.speed} min={0.5} max={2} step={0.05} onChange={(v) => set({ speed: v })} format={(v) => `${v.toFixed(2)}×`} />
            <Slider label="Default pitch" value={settings.pitch} min={-12} max={12} step={1} onChange={(v) => set({ pitch: v })} format={(v) => `${v > 0 ? '+' : ''}${v} st`} />
          </div>
        </div>
      </Card>

      {/* Hotkey + audio + appearance */}
      <Card>
        <CardTitle subtitle="A system-wide shortcut reads the clipboard aloud through the overlay.">
          Global hotkey
        </CardTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Shortcut">
            <input
              value={settings.hotkey}
              onChange={(e) => set({ hotkey: e.target.value })}
              placeholder="Ctrl+Shift+Y"
              className="rounded-lg bg-white/5 px-3 py-2 text-sm ring-1 ring-white/10 focus:outline-none focus:ring-2 focus:ring-emerald-400/60"
            />
          </Field>
          <Field label="Mode">
            <select
              value={settings.hotkeyMode}
              onChange={(e) => set({ hotkeyMode: e.target.value as SettingsType['hotkeyMode'] })}
              className="rounded-lg bg-white/5 px-3 py-2 text-sm ring-1 ring-white/10 focus:outline-none focus:ring-2 focus:ring-emerald-400/60"
            >
              <option value="toggle">Toggle (press to start/stop)</option>
              <option value="push">Push to talk (hold)</option>
            </select>
          </Field>
        </div>
      </Card>

      <Card>
        <CardTitle>Audio &amp; appearance</CardTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Output device">
            <select
              value={settings.outputDeviceId ?? ''}
              onChange={(e) => set({ outputDeviceId: e.target.value || null })}
              className="rounded-lg bg-white/5 px-3 py-2 text-sm ring-1 ring-white/10 focus:outline-none focus:ring-2 focus:ring-emerald-400/60"
            >
              <option value="">System default</option>
              {devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || 'Output device'}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Theme">
            <select
              value={settings.theme}
              onChange={(e) => set({ theme: e.target.value as SettingsType['theme'] })}
              className="rounded-lg bg-white/5 px-3 py-2 text-sm ring-1 ring-white/10 focus:outline-none focus:ring-2 focus:ring-emerald-400/60"
            >
              <option value="system">System</option>
              <option value="dark">Dark</option>
              <option value="light">Light</option>
            </select>
          </Field>
        </div>
        <div className="mt-4 space-y-3">
          <Toggle label="Launch at login" checked={settings.launchAtLogin} onChange={(v) => set({ launchAtLogin: v })} />
          <Toggle label="Reduce motion" checked={settings.reducedMotion} onChange={(v) => set({ reducedMotion: v })} />
        </div>
      </Card>

      <Card>
        <CardTitle>Storage</CardTitle>
        <div className="flex items-center justify-between">
          <p className="text-sm text-white/60">Voices, profiles, and history are stored in your user data folder.</p>
          <Button variant="secondary" onClick={() => void window.yapper.app.openDataFolder()}>
            <FolderOpen size={16} /> Open data folder
          </Button>
        </div>
      </Card>
    </div>
  )
}

function EngineBadge({ label, ok }: { label: string; ok: boolean }): React.JSX.Element {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1',
        ok ? 'bg-emerald-500/10 text-emerald-300' : 'bg-rose-500/10 text-rose-300'
      )}
    >
      {ok ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
      {label}
    </span>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs text-white/60">{label}</span>
      {children}
    </label>
  )
}

function Toggle({
  label,
  checked,
  onChange
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
}): React.JSX.Element {
  return (
    <label className="flex cursor-pointer items-center justify-between">
      <span className="text-sm text-white/80">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-6 w-11 rounded-full transition-colors',
          checked ? 'bg-emerald-500' : 'bg-white/15'
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform',
            checked ? 'translate-x-[22px]' : 'translate-x-0.5'
          )}
        />
      </button>
    </label>
  )
}
