import type * as React from 'react'
import { cn } from '@/lib/utils'

const field =
  'w-full min-w-0 rounded-2xl border border-transparent bg-muted/70 px-4 text-[15px] outline-none transition-all placeholder:text-muted-foreground/80 focus-visible:border-ink/25 focus-visible:bg-white focus-visible:ring-4 focus-visible:ring-black/5 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive'

export function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return <input type={type} className={cn('h-12', field, className)} {...props} />
}

export function NativeSelect({ className, children, ...props }: React.ComponentProps<'select'>) {
  return (
    <select className={cn('h-12', field, className)} {...props}>
      {children}
    </select>
  )
}
