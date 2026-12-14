import { apiRequest } from '@/context/AuthContext'

export type OrderStatus = 'Pending' | 'Paid' | 'Shipped' | 'Delivered' | 'Cancelled'
export const orderStatuses: OrderStatus[] = ['Pending', 'Paid', 'Shipped', 'Delivered', 'Cancelled']
export const adminOrderStatuses: OrderStatus[] = ['Shipped', 'Delivered', 'Cancelled']

export interface OrderItem {
  productId: string
  slug: string
  name: string
  size: string
  color?: string
  qty: number
  price: number
  image?: string | null
}

export interface Order {
  id: string
  customerName: string
  email: string
  phone: string
  items: OrderItem[]
  subtotal: number
  shipping: number
  total: number
  cashbackUsed?: number
  status: OrderStatus
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded'
  inventoryIssue: boolean
  createdAt: string
  city: string
  address: { address: string; city: string; region: string; country: string }
}

export function getOrders() {
  return apiRequest<{ orders: Order[] }>('/api/orders').then(({ orders }) => orders)
}

export function getAdminOrders() {
  return apiRequest<{ orders: Order[] }>('/api/admin/orders').then(({ orders }) => orders)
}

export function getOrder(id: string) {
  return apiRequest<{ order: Order }>(`/api/orders/${encodeURIComponent(id)}`).then(({ order }) => order)
}

export function updateOrderStatus(id: string, status: OrderStatus) {
  return apiRequest<{ order: Order }>(`/api/admin/orders/${encodeURIComponent(id)}`, {
    method: 'PATCH', body: JSON.stringify({ status }),
  }).then(({ order }) => order)
}

export function recordOrderRefund(id: string, refundReference: string) {
  return apiRequest<{ order: Order }>(`/api/admin/orders/${encodeURIComponent(id)}/refund`, {
    method: 'POST', body: JSON.stringify({ refundReference }),
  }).then(({ order }) => order)
}
