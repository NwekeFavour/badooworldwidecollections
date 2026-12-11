import { useEffect, useState } from 'react'
import { Card } from '@/components/ui/card'
import { apiRequest } from '@/context/AuthContext'
import { getAdminOrders, type Order } from '@/lib/orders'
import { formatDate, formatNaira } from '@/lib/utils'

interface CustomerRow {
  name: string
  email: string
  joined: string
}

export default function AdminCustomers() {
  const [rows, setRows] = useState<CustomerRow[]>([])
  const [error, setError] = useState<string | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  useEffect(() => {
    apiRequest<{ customers: { name: string; email: string; createdAt: string }[] }>('/api/admin/customers')
      .then(({ customers }) => setRows(customers.map((u) => ({ ...u, joined: u.createdAt }))))
      .catch((cause: Error) => setError(cause.message))
  }, [])
  useEffect(() => {
    getAdminOrders().then(setOrders).catch((cause: Error) => setError(cause.message))
  }, [])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-[22px] xl:text-[30px] md:text-[26px] font-extrabold tracking-[-0.04em]">Customers</h1>
        <p className="mt-1 text-muted-foreground">{rows.length} customers.</p>
      </div>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="border-b text-xs font-medium text-muted-foreground">
              <tr>
                <th className="px-5 py-3 font-semibold">Customer</th>
                <th className="px-5 py-3 font-semibold">Joined</th>
                <th className="px-5 py-3 font-semibold">Orders</th>
                <th className="px-5 py-3 font-semibold">Spent</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.length === 0 && <tr><td colSpan={4} className="px-5 py-10 text-center text-muted-foreground">{error ? 'Could not load customers.' : 'No registered customers yet.'}</td></tr>}
              {rows.map((c) => {
                const mine = orders.filter((o) => o.email.toLowerCase() === c.email.toLowerCase() && o.status !== 'Cancelled')
                return (
                  <tr key={c.email} className="hover:bg-black/[0.02]">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <span className="grid size-9 place-items-center rounded-full bg-black/[0.06] text-sm font-bold text-foreground">
                          {c.name.charAt(0).toUpperCase()}
                        </span>
                        <div>
                          <p className="font-semibold">{c.name}</p>
                          <p className="text-xs text-muted-foreground">{c.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-muted-foreground">{formatDate(c.joined)}</td>
                    <td className="px-5 py-3">{mine.length}</td>
                    <td className="px-5 py-3 font-semibold">{formatNaira(mine.filter((o) => o.paymentStatus === 'paid').reduce((s, o) => s + o.total, 0))}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
