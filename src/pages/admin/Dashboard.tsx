import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Package, ShoppingCart, Users, Wallet, type LucideIcon } from 'lucide-react'
import { OrderStatusBadge } from '@/components/OrderStatusBadge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { apiRequest } from '@/context/AuthContext'
import { useProducts } from '@/context/ProductContext'
import { getOrders } from '@/lib/orders'
import { formatDate, formatNaira } from '@/lib/utils'

const weekly = [
  { day: 'Mon', value: 120000 },
  { day: 'Tue', value: 86000 },
  { day: 'Wed', value: 154000 },
  { day: 'Thu', value: 98000 },
  { day: 'Fri', value: 212000 },
  { day: 'Sat', value: 187000 },
  { day: 'Sun', value: 143000 },
]

function Stat({ icon: Icon, label, value, hint }: { icon: LucideIcon; label: string; value: string; hint: string }) {
  return (
    <Card className="p-6">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <span className="grid size-10 place-items-center rounded-xl bg-black/[0.05] text-foreground">
          <Icon className="size-5" />
        </span>
      </div>
      <p className="mt-4 font-display text-3xl font-extrabold">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </Card>
  )
}

export default function Dashboard() {
  const orders = getOrders()
  const { products } = useProducts()
  const [customers, setCustomers] = useState(0)
  useEffect(() => {
    apiRequest<{ customers: unknown[] }>('/api/admin/customers')
      .then(({ customers: list }) => setCustomers(list.length))
      .catch(() => setCustomers(0))
  }, [])
  const revenue = orders.filter((o) => o.status !== 'Cancelled').reduce((sum, o) => sum + o.total, 0)
  const max = Math.max(...weekly.map((w) => w.value))

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-[22px] xl:text-[30px] md:text-[26px] font-extrabold tracking-[-0.04em]">Dashboard</h1>
        <p className="mt-1 text-muted-foreground">A quick look at how the store is doing.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={Wallet} label="Revenue" value={formatNaira(revenue)} hint="Excludes cancelled orders" />
        <Stat icon={ShoppingCart} label="Orders" value={String(orders.length)} hint="All time" />
        <Stat icon={Users} label="Customers" value={String(customers)} hint="Registered accounts" />
        <Stat icon={Package} label="Products" value={String(products.length)} hint="Active in catalogue" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Sales this week</CardTitle>
            <p className="text-sm text-muted-foreground">Sample data — will be driven by real orders.</p>
          </CardHeader>
          <CardContent>
            <div className="flex h-56 items-end gap-3">
              {weekly.map((w) => (
                <div key={w.day} className="flex flex-1 flex-col items-center gap-2">
                  <div className="flex w-full flex-1 items-end">
                    <div
                      className={`w-full rounded-t-xl transition-colors hover:bg-brand ${w.value === max ? 'bg-brand' : 'bg-black/10'}`}
                      style={{ height: `${Math.round((w.value / max) * 180)}px` }}
                      title={formatNaira(w.value)}
                    />
                  </div>
                  <span className="text-xs text-muted-foreground">{w.day}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Recent orders</CardTitle>
            <Link to="/admin/orders" className="text-sm font-semibold text-brand hover:opacity-70">
              View all
            </Link>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {orders.slice(0, 5).map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{o.customerName}</p>
                    <p className="text-xs text-muted-foreground">
                      {o.id} · {formatDate(o.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold">{formatNaira(o.total)}</span>
                    <OrderStatusBadge status={o.status} />
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
