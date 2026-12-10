import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { CreditCard, Landmark, Lock } from 'lucide-react'
import { ProductArt } from '@/components/ProductArt'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input, NativeSelect } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/context/AuthContext'
import { useCart } from '@/context/CartContext'
import { addOrder } from '@/lib/orders'
import { cn, formatNaira } from '@/lib/utils'

type PayMethod = 'card' | 'transfer'

export default function Checkout() {
  const { user } = useAuth()
  const { lines, subtotal, shipping, total, clear } = useCart()
  const navigate = useNavigate()

  const [pay, setPay] = useState<PayMethod>('card')
  const [submitting, setSubmitting] = useState(false)

  if (lines.length === 0) return <Navigate to="/cart" replace />

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!user) return
    const data = new FormData(e.currentTarget)
    setSubmitting(true)
    // Preview only: a real build hands off to Paystack here and creates the order after payment succeeds.
    window.setTimeout(() => {
      const order = addOrder({
        customerName: String(data.get('name') ?? user.name),
        email: String(data.get('email') ?? user.email),
        city: String(data.get('city') ?? ''),
        total,
        items: lines.map((l) => ({
          name: l.product.name,
          size: l.size,
          qty: l.qty,
          price: l.product.price,
        })),
      })
      clear()
      navigate(`/order-confirmed/${order.id}`, { replace: true })
    }, 900)
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <h1 className="font-display text-3xl font-extrabold">Sign in to check out</h1>
        <p className="mt-2 text-muted-foreground">
          Create an account or sign in so you can track this order and check out faster next time.
        </p>
        <div className="mt-8 flex flex-col gap-3">
          <Button asChild size="lg">
            <Link to="/login" state={{ from: '/checkout' }}>
              Sign in
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link to="/register" state={{ from: '/checkout' }}>
              Create account
            </Link>
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pb-8 pt-10 sm:px-6 sm:pt-14">
      <h1 className="font-display text-[2.75rem] font-extrabold leading-none tracking-[-0.04em] sm:text-6xl">
        Checkout
      </h1>

      <form onSubmit={onSubmit} className="mt-8 grid gap-6 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-6">
          <Card className="p-6 sm:p-8">
            <h2 className="font-sans text-lg font-bold tracking-normal">Contact</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">Full name</Label>
                <Input id="name" name="name" defaultValue={user.name} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" defaultValue={user.email} required />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="phone">Phone</Label>
                <Input id="phone" name="phone" type="tel" placeholder="+234 801 234 5678" required />
              </div>
            </div>
          </Card>

          <Card className="p-6 sm:p-8">
            <h2 className="font-sans text-lg font-bold tracking-normal">Delivery address</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="address">Street address</Label>
                <Input id="address" name="address" autoComplete="street-address" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="city">City</Label>
                <Input id="city" name="city" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="state">State / region</Label>
                <Input id="state" name="state" required />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="country">Country</Label>
                <NativeSelect id="country" name="country" defaultValue="Nigeria">
                  {['Nigeria', 'Ghana', 'Kenya', 'South Africa', 'United Kingdom', 'United States', 'Canada', 'Other'].map(
                    (c) => (
                      <option key={c}>{c}</option>
                    ),
                  )}
                </NativeSelect>
              </div>
            </div>
          </Card>

          <Card className="p-6 sm:p-8">
            <h2 className="font-sans text-lg font-bold tracking-normal">Payment</h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Payment method">
              {(
                [
                  { id: 'card', label: 'Card', icon: CreditCard, hint: 'Visa, Mastercard, Verve' },
                  { id: 'transfer', label: 'Bank transfer', icon: Landmark, hint: 'Pay from your banking app' },
                ] as const
              ).map(({ id, label, icon: Icon, hint }) => (
                <button
                  type="button"
                  key={id}
                  role="radio"
                  aria-checked={pay === id}
                  onClick={() => setPay(id)}
                  className={cn(
                    'flex items-center gap-3 rounded-2xl p-4 text-left ring-1 transition-all',
                    pay === id ? 'bg-white ring-2 ring-ink' : 'bg-muted/50 ring-transparent hover:bg-muted',
                  )}
                >
                  <Icon className="size-5" />
                  <span>
                    <span className="block text-sm font-semibold">{label}</span>
                    <span className="block text-xs text-muted-foreground">{hint}</span>
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
              <Lock className="size-4" /> You&apos;ll complete payment securely after placing your order.
            </p>
          </Card>
        </div>

        <Card className="h-fit p-6 lg:sticky lg:top-24">
          <h2 className="font-sans text-lg font-bold tracking-normal">Your order</h2>
          <ul className="mt-5 space-y-4">
            {lines.map((l) => (
              <li key={`${l.productId}-${l.size}`} className="flex items-center gap-4">
                <div className="relative w-16 shrink-0">
                  <ProductArt product={l.product} className="rounded-xl" />
                  <span className="absolute -right-2 -top-2 grid size-5 place-items-center rounded-full bg-ink text-[0.65rem] font-bold text-white">
                    {l.qty}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{l.product.name}</p>
                  <p className="text-xs text-muted-foreground">Size {l.size}</p>
                </div>
                <p className="text-sm font-medium">{formatNaira(l.lineTotal)}</p>
              </li>
            ))}
          </ul>
          <dl className="mt-6 space-y-3 border-t pt-5 text-sm">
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
          <Button type="submit" size="lg" className="mt-6 w-full" disabled={submitting}>
            {submitting ? 'Placing order…' : `Place order · ${formatNaira(total)}`}
          </Button>
        </Card>
      </form>
    </div>
  )
}
