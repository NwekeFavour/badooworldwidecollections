import type * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full text-[15px] font-semibold outline-none transition-all duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        // filled
        default: 'bg-primary text-primary-foreground hover:opacity-85 active:scale-[0.97]',
        dark: 'bg-primary text-primary-foreground hover:opacity-85 active:scale-[0.97]',
        brand: 'bg-brand text-white hover:opacity-90 active:scale-[0.97]',
        // iOS "tinted" button
        outline: 'bg-black/[0.06] text-foreground hover:bg-black/10 active:scale-[0.97]',
        ghost: 'text-foreground hover:bg-black/[0.06]',
        link: 'rounded-none px-0 text-foreground hover:opacity-60',
        destructive: 'bg-destructive text-white hover:opacity-90',
      },
      size: {
        default: 'h-11 px-6',
        sm: 'h-9 px-4 text-[13px]',
        lg: 'h-12 px-8 text-base',
        icon: 'size-10',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : 'button'
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />
}
