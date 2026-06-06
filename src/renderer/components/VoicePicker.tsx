import type { VoiceProfile } from '@shared/types'
import { cn } from '../lib/cn'

interface VoicePickerProps {
  voices: VoiceProfile[]
  value: string | undefined
  onChange: (id: string) => void
  className?: string
}

export function VoicePicker({
  voices,
  value,
  onChange,
  className
}: VoicePickerProps): React.JSX.Element {
  return (
    <select
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Voice"
      className={cn(
        'rounded-lg bg-white/5 px-3 py-2 text-sm text-white ring-1 ring-white/10',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70',
        className
      )}
    >
      {voices.length === 0 && <option value="">Built-in voice</option>}
      {voices.map((v) => (
        <option key={v.id} value={v.id}>
          {v.name}
          {v.kind === 'clone' ? ' (your voice)' : ''}
          {v.isDefault ? ' • default' : ''}
        </option>
      ))}
    </select>
  )
}
