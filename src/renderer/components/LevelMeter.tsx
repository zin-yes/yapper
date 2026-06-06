import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '../lib/cn'

interface LevelMeterProps {
  level: number // 0..1
  active: boolean
  bars?: number
  className?: string
}

// Per-bar weights so the centre bars react more strongly, like a real visualizer.
const weight = (i: number, n: number): number => {
  const center = (n - 1) / 2
  const dist = Math.abs(i - center) / center
  return 0.45 + 0.55 * (1 - dist)
}

export function LevelMeter({
  level,
  active,
  bars = 13,
  className
}: LevelMeterProps): React.JSX.Element {
  const reduce = useReducedMotion()
  const arr = Array.from({ length: bars }, (_, i) => i)
  return (
    <div
      className={cn('flex h-12 items-center justify-center gap-1', className)}
      role="img"
      aria-label={active ? 'Audio level meter' : 'Idle audio meter'}
    >
      {arr.map((i) => {
        const target = active ? Math.max(0.06, level * weight(i, bars)) : 0.06
        return (
          <motion.span
            key={i}
            className="w-1.5 rounded-full bg-emerald-400"
            style={{ height: `${target * 100}%` }}
            animate={reduce ? undefined : { height: `${target * 100}%` }}
            transition={{ type: 'spring', stiffness: 320, damping: 22 }}
          />
        )
      })}
    </div>
  )
}
