import { cn } from '../lib/cn'

interface SliderProps {
  label: string
  value: number
  min: number
  max: number
  step: number
  onChange: (v: number) => void
  format?: (v: number) => string
  className?: string
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
  className
}: SliderProps): React.JSX.Element {
  return (
    <label className={cn('block', className)}>
      <div className="mb-1 flex items-center justify-between text-xs text-white/60">
        <span>{label}</span>
        <span className="tabular-nums text-white/80">{format ? format(value) : value}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
        className="h-2 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
      />
    </label>
  )
}
