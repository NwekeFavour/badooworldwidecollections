import { Link } from 'react-router-dom'
import { Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react'
import { ProductArt } from '@/components/ProductArt'
import { categoryLabel } from '@/data/products'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FREE_SHIPPING_THRESHOLD, useCart } from '@/context/CartContext'
import { formatNaira } from '@/lib/utils'

export default function Cart() {
  const { lines, subtotal, shipping, total, setQty, removeItem } = useCart()

  if (lines.length === 0) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-4 py-28 text-center">
        <span className="grid size-20 place-items-center rounded-full bg-black/[0.05]">
          <ShoppingBag className="size-9 text-muted-foreground" />
        </span>
        <h1 className="mt-6 font-display text-3xl font-extrabold">Your cart is empty</h1>
        <p className="mt-2 text-muted-foreground">Add something you love and it will show up here.</p>
        <Button asChild size="lg" className="mt-8">
          <Link to="/shop">Start shopping</Link>
        </Button>
      </div>
    )
  }

  const remaining = FREE_SHIPPING_THRESHOLD - subtotal

  return (
    <div className="mx-auto max-w-6xl px-4 pb-8 pt-10 sm:px-6 sm:pt-14">
      <h1 className="font-display text-[2.75rem] font-extrabold leading-none tracking-[-0.04em] sm:text-6xl">Cart</h1>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div>
          <Card className="mb-4  px-5 py-4 text-sm ">
            {remaining > 0 ? (
              <>
                Add <span className="font-semibold">{formatNaira(remaining)}</span> more for free delivery.
              </>
            ) : (
              <span className="font-semibold text-accent">You&apos;ve unlocked free delivery</span>
            )}
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-black/[0.07]">
              <div
                className="h-full rounded-full bg-ink transition-all duration-500"
                style={{ width: `${Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100)}%` }}
              />
            </div>
          </Card>

          <Card className="divide-y overflow-hidden w-full!">
            {lines.map((l) => (
              <div key={`${l.productId}-${l.size}-${l.color || ''}`} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3 p-3 sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-5 sm:p-5">
                <Link to={`/product/${l.product.slug}`} className="w-[4.5rem] shrink-0 sm:w-28">
                  <ProductArt product={l.product} className="rounded-2xl" />
                </Link>
                <div className="flex min-w-0 flex-col justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:justify-between sm:gap-4">
                    <div className="min-w-0">
                      <Link to={`/product/${l.product.slug}`} className="break-words font-semibold hover:opacity-70">
                        {l.product.name}
                      </Link>
                      <p className="mt-0.5 break-words text-sm text-muted-foreground">
                        {categoryLabel[l.product.category]} · Size {l.size}{l.color ? ` · ${l.color}` : ''}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold sm:text-base">{formatNaira(l.lineTotal)}</p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center rounded-full bg-black/[0.06]">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-9"
                        onClick={() => setQty(l.productId, l.size, l.qty - 1, l.color)}
                        aria-label="Decrease quantity"
                      >
                        <Minus />
                      </Button>
                      <span className="w-7 text-center text-sm font-semibold">{l.qty}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-9"
                        onClick={() => setQty(l.productId, l.size, l.qty + 1, l.color)}
                        aria-label="Increase quantity"
                      >
                        <Plus />
                      </Button>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="shrink-0 px-2 text-muted-foreground hover:text-destructive sm:px-3"
                      onClick={() => removeItem(l.productId, l.size, l.color)}
                      aria-label={`Remove ${l.product.name} from cart`}
                    >
                      <Trash2 /><span className="hidden sm:inline">Remove</span>
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </Card>
        </div>

        <Card className="h-fit p-6 lg:sticky lg:top-24">
          <h2 className="font-sans text-lg font-bold tracking-normal">Summary</h2>
          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd className="font-medium">{formatNaira(subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Delivery</dt>
              <dd className="font-medium">{shipping === 0 ? 'Free' : formatNaira(shipping)}</dd>
            </div>
            <div className="flex justify-between border-t pt-4 text-base">
              <dt className="font-semibold">Total</dt>
              <dd className="font-bold">{formatNaira(total)}</dd>
            </div>
          </dl>
          <Button asChild size="lg" className="mt-6 w-full">
            <Link to="/checkout">Checkout</Link>
          </Button>
          <Button asChild variant="ghost" className="mt-2 w-full">
            <Link to="/shop">Continue shopping</Link>
          </Button>
        </Card>
      </div>
    </div>
  )
}
