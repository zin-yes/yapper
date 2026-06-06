import { motion, useReducedMotion } from 'framer-motion'
import type { ReactNode } from 'react'
import { cn } from '../lib/cn'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-emerald-500 text-black hover:bg-emerald-400',
  secondary: 'bg-white/10 text-white hover:bg-white/15 ring-1 ring-white/10',
  ghost: 'text-white/70 hover:bg-white/5',
  danger: 'bg-rose-500 text-black hover:bg-rose-400'
}

interface ButtonProps {
  children: ReactNode
  onClick?: () => void
  variant?: Variant
  disabled?: boolean
  type?: 'button' | 'submit'
  className?: string
  title?: string
  ariaLabel?: string
}

export function Button({
  children,
  onClick,
  variant = 'secondary',
  disabled,
  type = 'button',
  className,
  title,
  ariaLabel
}: ButtonProps): React.JSX.Element {
  const reduce = useReducedMotion()
  return (
    <motion.button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
      whileTap={reduce || disabled ? undefined : { scale: 0.96 }}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70',
        'disabled:cursor-not-allowed disabled:opacity-40',
        VARIANTS[variant],
        className
      )}
    >
      {children}
    </motion.button>
  )
}
