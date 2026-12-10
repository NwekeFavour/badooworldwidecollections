import { useEffect, useMemo, useRef } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { Search, SearchX } from 'lucide-react'
import { ProductCard } from '@/components/ProductCard'
import { Button } from '@/components/ui/button'
import { Input, NativeSelect } from '@/components/ui/input'
import { categoryLabel, type Category } from '@/data/products'
import { useProducts } from '@/context/ProductContext'

type Sort = 'featured' | 'price-asc' | 'price-desc' | 'rating'

export default function Shop() {
  const [params, setParams] = useSearchParams()
  const { products } = useProducts()
  const { hash } = useLocation()
  const searchRef = useRef<HTMLInputElement>(null)

  const category = params.get('category') as Category | null
  const q = params.get('q') ?? ''
  const sort = (params.get('sort') as Sort | null) ?? 'featured'

  useEffect(() => {
    if (hash === '#search') searchRef.current?.focus()
  }, [hash])

  function update(next: Record<string, string | null>) {
    const copy = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) {
      if (v) copy.set(k, v)
      else copy.delete(k)
    }
    setParams(copy, { replace: true })
  }

  const results = useMemo(() => {
    const term = q.trim().toLowerCase()
    let list = products.filter(
      (p) =>
        (!category || p.category === category) &&
        (!term || `${p.name} ${p.category} ${p.description}`.toLowerCase().includes(term)),
    )
    if (sort === 'price-asc') list = [...list].sort((a, b) => a.price - b.price)
    if (sort === 'price-desc') list = [...list].sort((a, b) => b.price - a.price)
    if (sort === 'rating') list = [...list].sort((a, b) => b.rating - a.rating)
    return list
  }, [category, q, sort])

  return (
    <div className="mx-auto max-w-6xl px-4 pb-8 pt-10 sm:px-6 sm:pt-14">
      {/* iOS "large title" */}
      <header>
        <h1 className="font-display text-[2.75rem] font-extrabold leading-none tracking-[-0.04em] sm:text-6xl">
          {category ? categoryLabel[category] : 'Shop T-Shirts'}
        </h1>
        <p className="mt-2 text-muted-foreground">
          {results.length} {results.length === 1 ? 'item' : 'items'}
        </p>
      </header>

      <div className="relative mt-6 max-w-md">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          ref={searchRef}
          type="search"
          value={q}
          onChange={(e) => update({ q: e.target.value || null })}
          placeholder="Search"
          aria-label="Search products"
          className="rounded-full bg-black/[0.06] pl-11"
        />
      </div>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm font-medium text-emerald-800">T-shirts, polos, and everyday tops</p>
        <NativeSelect
          value={sort}
          onChange={(e) => update({ sort: e.target.value === 'featured' ? null : e.target.value })}
          className="h-10 rounded-full bg-black/[0.05] text-sm font-medium sm:w-52"
          aria-label="Sort products"
        >
          <option value="featured">Featured</option>
          <option value="price-asc">Price: low to high</option>
          <option value="price-desc">Price: high to low</option>
          <option value="rating">Top rated</option>
        </NativeSelect>
      </div>

      {results.length === 0 ? (
        <div className="mt-24 flex flex-col items-center text-center">
          <span className="grid size-16 place-items-center rounded-full bg-black/[0.05]">
            <SearchX className="size-7 text-muted-foreground" />
          </span>
          <h2 className="mt-5 text-xl font-bold">No results</h2>
          <p className="mt-1 text-muted-foreground">Try a different keyword or clear your filters.</p>
          <Button className="mt-6" variant="outline" onClick={() => setParams({}, { replace: true })}>
            Clear filters
          </Button>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-x-3.5 gap-y-8 ls:grid-cols-3 xl:grid-cols-4">
          {results.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  )
}
