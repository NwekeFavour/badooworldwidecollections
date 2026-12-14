/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { apiRequest } from '@/context/AuthContext'
import { products as previewProducts, type Product } from '@/data/products'

interface ApiProduct {
  id: string
  slug: string
  name: string
  description: string
  category: Product['category']
  price: number
  compareAt: number | null
  sizes: string[]
  availableColors: string[]
  images: string[]
  image: string | null
  stock: number
  badge: Product['badge'] | null
  status: Product['status']
  createdAt: string
  updatedAt: string
}

const categoryColors: Record<Product['category'], [string, string]> = {
  Apparel: ['#64748b', '#334155'],
  Cap: ['#f97316', '#c2410c'],
  Tops: ['#ec4899', '#be185d'],
  Jerseys: ['#14b8a6', '#0f766e'],
  Footwear: ['#3b82f6', '#1d4ed8'],
  Bags: ['#22c55e', '#15803d'],
  Accessories: ['#f59e0b', '#b45309'],
}

export function productFromApi(row: ApiProduct): Product {
  const preview = previewProducts.find((product) => product.slug === row.slug)
  const icon = preview?.icon ?? ({ Apparel: 'shirt', Cap: 'shirt', Tops: 'shirt', Jerseys: 'shirt', Footwear: 'footprints', Bags: 'bag', Accessories: 'gem' } as const)[row.category]
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category,
    price: row.price,
    ...(row.compareAt == null ? {} : { compareAt: row.compareAt }),
    description: row.description,
    sizes: row.sizes,
    availableColors: row.availableColors ?? [],
    colors: preview?.colors ?? categoryColors[row.category],
    icon,
    ...(row.badge ? { badge: row.badge } : {}),
    image: row.image || preview?.image,
    images: row.images ?? [],
    stock: row.stock,
    rating: preview?.rating ?? 0,
    reviews: preview?.reviews ?? 0,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

interface ProductContextValue { products: Product[]; loading: boolean; refresh: () => Promise<void> }
const ProductContext = createContext<ProductContextValue | null>(null)

export function ProductProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>(previewProducts.filter((product) => product.category === 'Apparel'))
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const { products: rows } = await apiRequest<{ products: ApiProduct[] }>('/api/products?limit=100')
      setProducts(rows.filter((row) => ['Apparel', 'Cap', 'Tops', 'Jerseys'].includes(row.category)).map(productFromApi))
    } catch {
      // Keep the preview catalogue visible while the API or database is being configured.
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  const value = useMemo(() => ({ products, loading, refresh }), [products, loading, refresh])
  return <ProductContext.Provider value={value}>{children}</ProductContext.Provider>
}

export function useProducts() {
  const value = useContext(ProductContext)
  if (!value) throw new Error('useProducts must be used inside <ProductProvider>')
  return value
}

export function resolveProduct(id: string, products: Product[]) {
  const exact = products.find((product) => product.id === id)
  if (exact) return exact
  const legacy = previewProducts.find((product) => product.id === id)
  return legacy?.category === 'Apparel' ? products.find((product) => product.slug === legacy.slug) ?? legacy : undefined
}
