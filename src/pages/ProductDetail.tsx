import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Check, ChevronLeft, Minus, Plus, RotateCcw, ShieldCheck, Star, Truck } from 'lucide-react'
import { toast } from 'sonner'
import { ProductArt } from '@/components/ProductArt'
import { ProductCard } from '@/components/ProductCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useCart } from '@/context/CartContext'
import { useProducts } from '@/context/ProductContext'
import { colorSwatch } from '@/lib/colors'
import { categoryLabel } from '@/data/products'
import { cn, formatNaira } from '@/lib/utils'

export default function ProductDetail() {
  const { slug = '' } = useParams()
  const { products, loading } = useProducts()
  const product = products.find((item) => item.slug === slug)
  const { addItem } = useCart()
  const navigate = useNavigate()

  const [size, setSize] = useState<string | null>(null)
  const [color, setColor] = useState<string | null>(null)
  const [qty, setQty] = useState(1)
  const [added, setAdded] = useState(false)
  const [sizeError, setSizeError] = useState(false)
  const [colorError, setColorError] = useState(false)

  useEffect(() => {
    setSize(null)
    setColor(null)
    setQty(1)
    setSizeError(false)
    setColorError(false)
  }, [slug])

  if (!product && loading) {
    return <div className="mx-auto max-w-6xl px-4 py-24 text-center text-sm text-muted-foreground">Loading product…</div>
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="font-display text-3xl font-extrabold">Product not found</h1>
        <p className="mt-2 text-muted-foreground">That item may have sold out or moved.</p>
        <Button asChild className="mt-6">
          <Link to="/shop">Back to shop</Link>
        </Button>
      </div>
    )
  }

  const onlyOneSize = product.sizes.length === 1
  const selectedSize = onlyOneSize ? product.sizes[0] : size
  const selectedColor = product.availableColors?.length === 1 ? product.availableColors[0] : color
  const related = products.filter((p) => p.category === product.category && p.id !== product.id).slice(0, 4)

  function handleAdd() {
    if (!product) return
    if (!selectedSize) {
      setSizeError(true)
      return
    }
    if ((product.availableColors?.length ?? 0) > 1 && !selectedColor) {
      setColorError(true)
      return
    }
    if (!addItem(product.id, selectedSize, qty, selectedColor ?? '')) {
      toast.error('Could not add to cart', { description: 'This option is no longer available. Please refresh and try again.' })
      return
    }
    setAdded(true)
    window.setTimeout(() => setAdded(false), 1800)
    toast.success('Added to cart', {
      description: `${product.name} · ${selectedSize}${selectedColor ? ` · ${selectedColor}` : ''}`,
      action: { label: 'View cart', onClick: () => navigate('/cart') },
    })
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pb-8 pt-6 sm:px-6 sm:pt-10">
      <Link
        to={`/shop?category=${product.category}`}
        className="inline-flex items-center gap-0.5 text-[15px] font-medium text-brand hover:opacity-70"
      >
        <ChevronLeft className="size-5" /> {categoryLabel[product.category]}
      </Link>

      <div className="mt-5 grid gap-8 lg:grid-cols-2 lg:gap-14">
        <div className="relative lg:sticky lg:top-24 lg:self-start">
          <ProductArt product={product} className="aspect-[4/5]" />
          {product.badge && (
            <Badge variant={product.badge === 'Sale' ? 'default' : 'dark'} className="absolute left-4 top-4">
              {product.badge}
            </Badge>
          )}
        </div>

        <div className="lg:pt-6">
          <h1 className="font-display text-4xl font-extrabold leading-tight tracking-[-0.035em] sm:text-5xl">
            {product.name}
          </h1>
          <p className="mt-3 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Star className="size-4 fill-[#ffb100] text-[#ffb100]" />
            <span className="font-semibold text-foreground">{product.rating}</span> · {product.reviews} reviews
          </p>

          <div className="mt-6 flex items-baseline gap-3">
            <span className="text-3xl font-bold tracking-tight">{formatNaira(product.price)}</span>
            {product.compareAt && (
              <span className="text-lg text-muted-foreground line-through">{formatNaira(product.compareAt)}</span>
            )}
          </div>

          <p className="mt-5 leading-relaxed text-muted-foreground">{product.description}</p>

          {!!product.availableColors?.length && (
            <div className="mt-8 rounded-2xl border border-neutral-200 bg-neutral-50/60 p-4">
              <div className="flex items-center justify-between">
                <h2 className="font-sans text-[15px] font-semibold tracking-normal text-neutral-950">Color</h2>
                {selectedColor && <span className="text-sm font-medium text-neutral-800">{selectedColor}</span>}
              </div>
              <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Color">
                {product.availableColors.map((option) => (
                  <button key={option} type="button" role="radio" aria-checked={selectedColor === option}
                    onClick={() => { setColor(option); setColorError(false) }}
                    className={cn('rounded-full border px-4 py-2 text-sm font-semibold transition-colors', selectedColor === option ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-200 bg-white text-neutral-950 hover:border-neutral-400')}>
                    <span className="mr-2 inline-block size-3 rounded-full border border-black/15 align-[-1px]" style={{ background: colorSwatch(option) }} />{option}
                  </button>
                ))}
              </div>
              {colorError && <p role="alert" className="mt-2 text-sm font-medium text-destructive">Please choose a color.</p>}
            </div>
          )}

          {!onlyOneSize && (
            <div className="mt-5 rounded-2xl border border-neutral-200 bg-neutral-50/60 p-4">
              <div className="flex items-center justify-between">
                <h2 className="font-sans text-[15px] font-semibold tracking-normal text-neutral-950">Size</h2>
                <button className="text-sm font-medium text-brand hover:opacity-70">Size guide</button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Size">
                {product.sizes.map((s) => (
                  <button
                    key={s}
                    role="radio"
                    aria-checked={size === s}
                    onClick={() => {
                      setSize(s)
                      setSizeError(false)
                    }}
                    disabled={product.stock < 1}
                    className={cn(
                      'h-12 min-w-14 rounded-2xl px-4 text-[15px] font-semibold transition-all',
                      size === s ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-950 ring-1 ring-neutral-200 hover:ring-neutral-400',
                    )}
                  >
                    {s}
                  </button>
                ))}
              </div>
              {sizeError && (
                <p role="alert" className="mt-2 text-sm font-medium text-destructive">
                  Please choose a size.
                </p>
              )}
            </div>
          )}

          <div className="mt-8 flex gap-3">
            <div className="flex h-12 items-center rounded-full bg-black/[0.06] px-1">
              <Button variant="ghost" size="icon" className="size-10" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Decrease quantity">
                <Minus />
              </Button>
              <span className="w-7 text-center font-semibold" aria-live="polite">
                {qty}
              </span>
              <Button variant="ghost" size="icon" className="size-10" onClick={() => setQty((q) => Math.min(Math.min(10, product.stock), q + 1))} disabled={qty >= Math.min(10, product.stock)} aria-label="Increase quantity">
                <Plus />
              </Button>
            </div>
            <Button size="lg" className="flex-1" onClick={handleAdd} disabled={product.stock < 1}>
              {added ? (
                <>
                  <Check /> Added
                </>
              ) : (
                product.stock < 1 ? 'Sold out' : 'Add to cart'
              )}
            </Button>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            {product.stock <= 12 ? `Only ${product.stock} left in stock` : 'In stock, ready to ship'}
          </p>

          <Card className="mt-8 divide-y">
            {[
              { icon: Truck, text: 'Free delivery on orders over ₦100,000' },
              { icon: RotateCcw, text: 'Free returns within 14 days' },
              { icon: ShieldCheck, text: 'Secure checkout' },
            ].map(({ icon: Icon, text }) => (
              <div key={text} className="flex items-center gap-3 px-5 py-3.5 text-sm">
                <Icon className="size-[1.1rem] text-muted-foreground" />
                {text}
              </div>
            ))}
          </Card>
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-24">
          <h2 className="font-display text-3xl font-extrabold tracking-tight">You may also like.</h2>
          <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-9 sm:gap-x-4 lg:grid-cols-4">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
