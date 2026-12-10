import type * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

// iOS-style tinted pills
const badgeVariants = cva('inline-flex items-center rounded-full px-2.5 py-1 text-[0.7rem] font-semibold leading-none', {
  variants: {
    variant: {
      default: 'bg-brand text-white',
      dark: 'bg-ink text-white',
      muted: 'bg-black/[0.06] text-muted-foreground',
      success: 'bg-[#34c759]/15 text-[#1c7a3a]',
      warning: 'bg-[#ff9f0a]/15 text-[#96560a]',
      info: 'bg-[#0a84ff]/12 text-[#0a5fc4]',
      danger: 'bg-[#ff3b30]/12 text-[#c1281e]',
    },
  },
  defaultVariants: { variant: 'default' },
})

export function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}
