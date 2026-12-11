/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { apiRequest, useAuth } from '@/context/AuthContext'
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
const PENDING_ORDER_KEY = 'badoo.pending-order'
export const FREE_SHIPPING_THRESHOLD = 100000
const FLAT_SHIPPING = 3500

export function rememberPendingOrder(orderId: string) {
  try { localStorage.setItem(PENDING_ORDER_KEY, orderId) } catch { /* Browser storage may be unavailable. */ }
}

export function forgetPendingOrder() {
  try { localStorage.removeItem(PENDING_ORDER_KEY) } catch { /* Browser storage may be unavailable. */ }
}

function readPendingOrder() {
  try { return localStorage.getItem(PENDING_ORDER_KEY) } catch { return null }
}

function normalizeLine(line: CartLine, products: Product[]): CartLine | null {
  if (!line || typeof line.productId !== 'string' || typeof line.size !== 'string'
    || !Number.isInteger(line.qty) || line.qty < 1) return null
  const product = resolveProduct(line.productId, products)
  if (!product || product.stock < 1 || !product.sizes.includes(line.size)) return null
  const colors = product.availableColors ?? []
  const color = colors.length ? (colors.includes(line.color || '') ? line.color! : colors[0]) : ''
  return {
    productId: product.id,
    size: line.size,
    ...(color ? { color } : {}),
    qty: Math.min(10, product.stock, Math.max(1, Math.floor(line.qty))),
  }
}

function mergeCartLines(accountLines: CartLine[], guestLines: CartLine[], products: Product[]) {
  const merged = new Map<string, CartLine>()
  for (const candidate of [...accountLines, ...guestLines]) {
    const line = normalizeLine(candidate, products)
    if (!line) continue
    const key = `${line.productId}|${line.size}|${line.color || ''}`
    const previous = merged.get(key)
    if (!previous) merged.set(key, line)
    else {
      const product = resolveProduct(line.productId, products)
      merged.set(key, { ...line, qty: Math.min(10, product?.stock ?? 10, previous.qty + line.qty) })
    }
  }
  return [...merged.values()]
}

function readCart(): CartLine[] {
  try {
    const raw = localStorage.getItem(CART_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((line): line is CartLine => Boolean(line)
      && typeof line === 'object'
      && typeof line.productId === 'string'
      && typeof line.size === 'string'
      && Number.isInteger(line.qty)
      && line.qty > 0) : []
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
  addItem: (productId: string, size: string, qty?: number, color?: string) => boolean
  setQty: (productId: string, size: string, qty: number, color?: string) => void
  removeItem: (productId: string, size: string, color?: string) => void
  clear: () => void
}

const CartContext = createContext<CartContextValue | null>(null)

export function CartProvider({ children }: { children: ReactNode }) {
  const { products, loading: productsLoading } = useProducts()
  const { user, loading: authLoading } = useAuth()
  const [raw, setRaw] = useState<CartLine[]>(readCart)
  const [syncAttempt, setSyncAttempt] = useState(0)
  const rawRef = useRef(raw)
  const syncedUserId = useRef<string | null>(null)
  const syncingUserId = useRef<string | null>(null)
  const previousCustomerId = useRef<string | null>(null)
  const suppressGuestWrite = useRef(false)
  const lastStoredCart = useRef('')
  rawRef.current = raw

  useEffect(() => {
    if (authLoading || productsLoading) return
    if (user?.role !== 'customer') {
      if (previousCustomerId.current) {
        previousCustomerId.current = null
        syncedUserId.current = null
        syncingUserId.current = null
        suppressGuestWrite.current = true
        localStorage.removeItem(CART_KEY)
        setRaw([])
      }
      return
    }

    const userId = user.id
    let guestCart = rawRef.current
    if (previousCustomerId.current && previousCustomerId.current !== userId) {
      previousCustomerId.current = null
      syncedUserId.current = null
      suppressGuestWrite.current = true
      localStorage.removeItem(CART_KEY)
      setRaw([])
      guestCart = []
      rawRef.current = []
    }
    if (syncedUserId.current === userId || syncingUserId.current === userId) return

    let active = true
    syncingUserId.current = userId
    void (async () => {
      const pendingOrderId = readPendingOrder()
      if (pendingOrderId) {
        try {
          const { order } = await apiRequest<{ order: { paymentStatus: string } }>(`/api/orders/${encodeURIComponent(pendingOrderId)}`)
          if (order.paymentStatus === 'paid') {
            guestCart = []
            rawRef.current = []
            localStorage.removeItem(CART_KEY)
            setRaw([])
            forgetPendingOrder()
          } else if (order.paymentStatus === 'failed') {
            forgetPendingOrder()
          }
        } catch { /* Continue syncing the saved cart if the order status is temporarily unavailable. */ }
      }
      const { items: accountItems } = await apiRequest<{ items: CartLine[] }>('/api/cart')
      const merged = mergeCartLines(accountItems, guestCart, products)
      await apiRequest('/api/cart', { method: 'PUT', body: JSON.stringify({ items: merged }) })
      if (!active) return
      syncingUserId.current = null
      syncedUserId.current = userId
      previousCustomerId.current = userId
      lastStoredCart.current = JSON.stringify(merged)
      localStorage.removeItem(CART_KEY)
      setRaw(merged)
    })().catch((error) => {
      if (!active) return
      syncingUserId.current = null
      toast.error('Could not sync your cart', {
        description: error instanceof Error ? error.message : 'Your guest cart is still saved on this device. Please try again.',
        action: { label: 'Retry', onClick: () => setSyncAttempt((attempt) => attempt + 1) },
      })
    })

    return () => {
      active = false
      if (syncingUserId.current === userId) syncingUserId.current = null
    }
  }, [user, authLoading, productsLoading, products, syncAttempt])

  useEffect(() => {
    if (authLoading || user?.role !== 'customer') return
    let active = true
    let timer: number | undefined
    const checkPendingPayment = async () => {
      const orderId = readPendingOrder()
      if (!orderId) return
      try {
        const { order } = await apiRequest<{ order: { paymentStatus: string } }>(`/api/orders/${encodeURIComponent(orderId)}`)
        if (!active) return
        if (order.paymentStatus === 'paid') {
          forgetPendingOrder()
          localStorage.removeItem(CART_KEY)
          rawRef.current = []
          lastStoredCart.current = '[]'
          setRaw([])
          void apiRequest('/api/cart', { method: 'PUT', body: JSON.stringify({ items: [] }) }).catch(() => {})
          return
        }
        if (order.paymentStatus === 'failed') {
          forgetPendingOrder()
          return
        }
      } catch { /* Retry while the payment is being confirmed. */ }
      if (active) timer = window.setTimeout(checkPendingPayment, 3000)
    }
    void checkPendingPayment()
    return () => { active = false; if (timer !== undefined) window.clearTimeout(timer) }
  }, [user?.id, user?.role, authLoading])

  useEffect(() => {
    if (authLoading) return
    if (user?.role === 'customer') {
      if (syncedUserId.current !== user.id) return
      const snapshot = JSON.stringify(raw)
      if (snapshot === lastStoredCart.current) return
      const timeout = window.setTimeout(() => {
        void apiRequest('/api/cart', { method: 'PUT', body: JSON.stringify({ items: raw }) })
          .then(() => { lastStoredCart.current = snapshot })
          .catch((error) => toast.error('Could not save your cart', {
            description: error instanceof Error ? error.message : 'Your changes could not be synced.',
            action: { label: 'Retry', onClick: () => {
              void apiRequest('/api/cart', { method: 'PUT', body: JSON.stringify({ items: raw }) })
                .then(() => { lastStoredCart.current = snapshot })
                .catch(() => toast.error('Cart sync failed again', { description: 'Please check your connection and try once more.' }))
            } },
          }))
      }, 250)
      return () => window.clearTimeout(timeout)
    }
    if (suppressGuestWrite.current) {
      suppressGuestWrite.current = false
      return
    }
    try { localStorage.setItem(CART_KEY, JSON.stringify(raw)) } catch { /* ignore storage failures */ }
  }, [raw, user, authLoading])

  const addItem = useCallback<CartContextValue['addItem']>((productId, size, qty = 1, color = '') => {
    const product = resolveProduct(productId, products)
    if (!product || product.stock < 1 || !product.sizes.includes(size)) return false
    if (product.availableColors?.length && !product.availableColors.includes(color)) return false
    const maxQty = Math.min(10, product.stock)
    const requestedQty = Math.max(1, Math.floor(qty))
    setRaw((prev) => {
      const existing = prev.find((l) => l.productId === productId && l.size === size && (l.color || '') === color)
      if (existing) {
        return prev.map((l) => (l === existing ? { ...l, qty: Math.min(l.qty + requestedQty, maxQty) } : l))
      }
      return [...prev, { productId, size, color, qty: Math.min(requestedQty, maxQty) }]
    })
    return true
  }, [products])

  const setQty = useCallback<CartContextValue['setQty']>((productId, size, qty, color = '') => {
    const product = resolveProduct(productId, products)
    const maxQty = Math.min(10, product?.stock ?? 0)
    setRaw((prev) =>
      prev
        .map((l) => (l.productId === productId && l.size === size && (l.color || '') === color ? { ...l, qty: Math.min(qty, maxQty) } : l))
        .filter((l) => l.qty > 0),
    )
  }, [products])

  const removeItem = useCallback<CartContextValue['removeItem']>((productId, size, color = '') => {
    setRaw((prev) => prev.filter((l) => !(l.productId === productId && l.size === size && (l.color || '') === color)))
  }, [])

  const clear = useCallback(() => { forgetPendingOrder(); setRaw([]) }, [])

  const value = useMemo<CartContextValue>(() => {
    const lines: DetailedCartLine[] = raw.flatMap((l) => {
      const product = resolveProduct(l.productId, products)
      return product ? [{ ...l, product, lineTotal: product.price * l.qty }] : []
    })
    const subtotal = lines.reduce((sum, l) => sum + l.lineTotal, 0)
    const count = new Set(lines.map((line) => line.productId)).size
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
