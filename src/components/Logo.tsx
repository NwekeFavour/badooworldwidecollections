import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

// "BW" app-icon mark (echoes the BW embroidery on the shirts) + a two-weight wordmark.
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'grid size-8 place-items-center rounded-[10px] bg-ink font-display text-[0.7rem] font-extrabold tracking-tight text-white',
        className,
      )}
    >
      BW
    </span>
  )
}

export function Logo({ className, to = '/' }: { className?: string; to?: string }) {
  return (
    <Link to={to} className={cn('inline-flex items-center gap-2', className)} aria-label="badooworldwide home">
      <LogoMark />
      <span className="font-display text-[1.05rem] font-extrabold tracking-tight">
        badoo<span className="font-medium text-muted-foreground">worldwide</span>
      </span>
    </Link>
  )
}
