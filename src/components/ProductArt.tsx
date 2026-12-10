import { Footprints, Gem, Glasses, ShoppingBag, Shirt, Watch, type LucideIcon } from 'lucide-react'
import type { Product, ProductIcon } from '@/data/products'
import { cn } from '@/lib/utils'

export const productIcons: Record<ProductIcon, LucideIcon> = {
  shirt: Shirt,
  footprints: Footprints,
  bag: ShoppingBag,
  watch: Watch,
  glasses: Glasses,
  gem: Gem,
}

// Product visual. Uses the real photo when there is one, otherwise a soft tinted tile with a line icon.
// Swap for real photography (Cloudinary) once the backend exists.
export function ProductArt({ product, className }: { product: Product; className?: string }) {
  const Icon = productIcons[product.icon]
  return (
    <div
      className={cn('relative aspect-[4/5] overflow-hidden rounded-[28px] bg-white', className)}
      style={{ backgroundImage: `linear-gradient(165deg, ${product.colors[0]}1f, ${product.colors[0]}0a)` }}
      role="img"
      aria-label={product.name}
    >
      {product.image ? (
        <img
          src={product.image}
          alt=""
          loading="lazy"
          className="absolute inset-0 size-full object-contain p-[6%] drop-shadow-[0_12px_20px_rgba(0,0,0,0.12)]"
        />
      ) : (
        <>
          <div className="absolute left-1/2 top-1/2 aspect-square w-[62%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/70 blur-[1px]" />
          <Icon
            className="absolute left-1/2 top-1/2 size-[28%] -translate-x-1/2 -translate-y-1/2"
            style={{ color: product.colors[1] }}
            strokeWidth={1.25}
          />
        </>
      )}
    </div>
  )
}
