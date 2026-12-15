import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { OrderStatusBadge } from '@/components/OrderStatusBadge'
import { Card } from '@/components/ui/card'
import { NativeSelect } from '@/components/ui/input'
import { adminOrderStatuses, getAdminOrders, orderStatuses, recordOrderRefund, updateOrderStatus, type Order, type OrderStatus } from '@/lib/orders'
import { cn, formatDate, formatNaira } from '@/lib/utils'

export default function AdminOrders() {
  const [orders, setOrders] = useState<Order[]>([])
  const [filter, setFilter] = useState<OrderStatus | 'All'>('All')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    getAdminOrders().then(setOrders).catch((error: Error) => toast.error('Could not load orders', { description: error.message }))
      .finally(() => setLoading(false))
  }, [])

  async function changeStatus(id: string, status: OrderStatus) {
    try {
      const order = await updateOrderStatus(id, status)
      setOrders((current) => current.map((item) => item.id === id ? order : item))
      toast.success('Order updated')
    } catch (error) {
      toast.error('Could not update order', { description: error instanceof Error ? error.message : 'Please try again.' })
    }
  }

  async function recordRefund(order: Order) {
    const refundReference = window.prompt('Enter the payment provider refund reference after you have refunded this payment:')?.trim()
    if (!refundReference) return
    try {
      const updated = await recordOrderRefund(order.id, refundReference)
      setOrders((current) => current.map((item) => item.id === order.id ? updated : item))
      toast.success('Refund recorded. Related referral commission and cashback were adjusted.')
    } catch (error) {
      toast.error('Could not record refund', { description: error instanceof Error ? error.message : 'Please try again.' })
    }
  }

  const shown = filter === 'All' ? orders : orders.filter((o) => o.status === filter)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-[22px] xl:text-[30px] md:text-[26px] font-extrabold tracking-[-0.04em]">Orders</h1>
        <p className="mt-1 text-muted-foreground">{orders.length} orders in total.</p>
      </div>

      <div
        className="no-scrollbar flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-full bg-black/[0.06] p-1"
        role="group"
        aria-label="Filter by status"
      >
        {(['All', ...orderStatuses] as const).map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            aria-pressed={filter === s}
            className={cn(
              'shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition-all',
              filter === s ? 'bg-white text-foreground shadow-[0_1px_4px_rgba(0,0,0,0.12)]' : 'text-muted-foreground',
            )}
          >
            {s}
          </button>
        ))}
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <thead className="border-b text-xs font-medium text-muted-foreground">
              <tr>
                <th className="px-5 py-3 font-semibold">Order</th>
                <th className="px-5 py-3 font-semibold">Customer</th>
                <th className="px-5 py-3 font-semibold">Date</th>
                <th className="px-5 py-3 font-semibold">Total</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold">Update</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {shown.map((o) => (
                <tr key={o.id} className="hover:bg-black/[0.02]">
                  <td className="px-5 py-3 font-semibold">{o.id}</td>
                  <td className="px-5 py-3">
                    <p className="font-medium">{o.customerName}</p>
                    <p className="text-xs text-muted-foreground">
                      {o.email} · {o.city}
                    </p>
                  </td>
                  <td className="px-5 py-3 text-muted-foreground">{formatDate(o.createdAt)}</td>
                  <td className="px-5 py-3 font-semibold">{formatNaira(o.total)}</td>
                  <td className="px-5 py-3">
                    <OrderStatusBadge status={o.status} />
                    {o.inventoryIssue && <p className="mt-1 max-w-36 text-xs font-medium text-destructive">Stock needs review</p>}
                  </td>
                  <td className="px-5 py-3">
                    <NativeSelect
                      value={o.status}
                      onChange={(e) => changeStatus(o.id, e.target.value as OrderStatus)}
                      className="h-9 w-36 text-xs"
                      aria-label={`Update status for ${o.id}`}
                    >
                      <option value={o.status} disabled>{o.status}</option>
                      {adminOrderStatuses.filter((status) => status !== o.status).map((s) => {
                        const canSelect = s === 'Cancelled'
                          ? !['Delivered', 'Cancelled'].includes(o.status)
                          : s === 'Shipped'
                            ? o.paymentStatus === 'paid' && ['Paid', 'Shipped'].includes(o.status)
                            : o.paymentStatus === 'paid' && o.status === 'Shipped'
                        return <option key={s} value={s} disabled={!canSelect}>{s}</option>
                      })}
                    </NativeSelect>
                    {o.paymentStatus === 'paid' && <button type="button" onClick={() => void recordRefund(o)} className="mt-2 block text-xs font-semibold text-destructive hover:underline">Mark payment as refunded</button>}
                  </td>
                </tr>
              ))}
              {(loading || shown.length === 0) && (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-muted-foreground">
                    {loading ? 'Loading orders…' : `No ${filter.toLowerCase()} orders.`}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
