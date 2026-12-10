/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Product } from '@/data/products'
import { resolveProduct, useProducts } from '@/context/ProductContext'

export interface CartLine {
  productId: string
  size: string
  color?: string
  qty: number
}

export interface DetailedCartLine extends CartLine {
  product: Product
  lineTotal: number
}

const CART_KEY = 'badoo.cart'
export const FREE_SHIPPING_THRESHOLD = 100000
const FLAT_SHIPPING = 3500

function readCart(): CartLine[] {
  try {
    const raw = localStorage.getItem(CART_KEY)
    return raw ? (JSON.parse(raw) as CartLine[]) : []
  } catch {
    return []
  }
}

interface CartContextValue {
  lines: DetailedCartLine[]
  count: number
  subtotal: number
  shipping: number
  total: number
  addItem: (productId: string, size: string, qty?: number, color?: string) => void
  setQty: (productId: string, size: string, qty: number, color?: string) => void
  removeItem: (productId: string, size: string, color?: string) => void
  clear: () => void
}

const CartContext = createContext<CartContextValue | null>(null)

export function CartProvider({ children }: { children: ReactNode }) {
  const { products } = useProducts()
  const [raw, setRaw] = useState<CartLine[]>(readCart)

  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(raw))
    } catch {
      // ignore
    }
  }, [raw])

  const addItem = useCallback<CartContextValue['addItem']>((productId, size, qty = 1, color = '') => {
    setRaw((prev) => {
      const existing = prev.find((l) => l.productId === productId && l.size === size && (l.color || '') === color)
      if (existing) {
        return prev.map((l) => (l === existing ? { ...l, qty: Math.min(l.qty + qty, 10) } : l))
      }
      return [...prev, { productId, size, color, qty: Math.min(qty, 10) }]
    })
  }, [])

  const setQty = useCallback<CartContextValue['setQty']>((productId, size, qty, color = '') => {
    setRaw((prev) =>
      prev
        .map((l) => (l.productId === productId && l.size === size && (l.color || '') === color ? { ...l, qty: Math.min(qty, 10) } : l))
        .filter((l) => l.qty > 0),
    )
  }, [])

  const removeItem = useCallback<CartContextValue['removeItem']>((productId, size, color = '') => {
    setRaw((prev) => prev.filter((l) => !(l.productId === productId && l.size === size && (l.color || '') === color)))
  }, [])

  const clear = useCallback(() => setRaw([]), [])

  const value = useMemo<CartContextValue>(() => {
    const lines: DetailedCartLine[] = raw.flatMap((l) => {
      const product = resolveProduct(l.productId, products)
      return product ? [{ ...l, product, lineTotal: product.price * l.qty }] : []
    })
    const subtotal = lines.reduce((sum, l) => sum + l.lineTotal, 0)
    const count = lines.reduce((sum, l) => sum + l.qty, 0)
    const shipping = subtotal === 0 || subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING
    return {
      lines,
      count,
      subtotal,
      shipping,
      total: subtotal + shipping,
      addItem,
      setQty,
      removeItem,
      clear,
    }
  }, [raw, products, addItem, setQty, removeItem, clear])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>')
  return ctx
}
