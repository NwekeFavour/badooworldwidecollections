import { Badge } from '@/components/ui/badge'
import type { OrderStatus } from '@/lib/orders'

const variants: Record<OrderStatus, 'warning' | 'info' | 'dark' | 'success' | 'danger'> = {
  Pending: 'warning',
  Paid: 'info',
  Shipped: 'dark',
  Delivered: 'success',
  Cancelled: 'danger',
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge variant={variants[status]}>{status}</Badge>
}
