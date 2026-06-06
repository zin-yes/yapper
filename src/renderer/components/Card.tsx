import type { ReactNode } from 'react'
import { cn } from '../lib/cn'

export function Card({
  children,
  className
}: {
  children: ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <div
      className={cn(
        'rounded-2xl border border-white/10 bg-white/[0.03] p-5 shadow-lg shadow-black/20',
        className
      )}
    >
      {children}
    </div>
  )
}

export function CardTitle({
  children,
  subtitle
}: {
  children: ReactNode
  subtitle?: ReactNode
}): React.JSX.Element {
  return (
    <div className="mb-4">
      <h2 className="text-base font-semibold text-white">{children}</h2>
      {subtitle && <p className="mt-1 text-sm text-white/50">{subtitle}</p>}
    </div>
  )
}
