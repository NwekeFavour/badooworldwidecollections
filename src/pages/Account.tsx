import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LoaderCircle, LogOut, PackageOpen } from 'lucide-react'
import { OrderStatusBadge } from '@/components/OrderStatusBadge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/context/AuthContext'
import { getOrders, type Order } from '@/lib/orders'
import { formatDate, formatNaira } from '@/lib/utils'

export default function Account() {
  const { user, logout, updateName } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState(user?.name ?? '')
  const [profileMessage, setProfileMessage] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [orders, setOrders] = useState<Order[]>([])
  const [ordersLoading, setOrdersLoading] = useState(true)
  const [ordersError, setOrdersError] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    getOrders().then((result) => { if (active) setOrders(result) })
      .catch((error: Error) => { if (active) setOrdersError(error.message) })
      .finally(() => { if (active) setOrdersLoading(false) })
    return () => { active = false }
  }, [user?.id])
  if (!user) return null

  async function signOut() {
    setSigningOut(true)
    await logout()
    navigate('/', { replace: true })
  }

  async function saveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setSaving(true)
    setProfileMessage(null)
    const result = await updateName(name)
    setSaving(false)
    setProfileMessage(result.ok ? 'Profile updated.' : result.error)
  }

  return (
    <div className="mx-auto max-w-3xl px-4 pb-8 pt-10 sm:px-6 sm:pt-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{user.email}</p>
          <h1 className="mt-1 font-display md:text-[30px] text-[26px] font-extrabold leading-none tracking-[-0.04em] sm:text-6xl">
            Hi, {user.name.split(' ')[0]}
          </h1>
        </div>
        <Button variant="outline" onClick={signOut} disabled={signingOut} aria-busy={signingOut}>
          {signingOut ? <LoaderCircle className="animate-spin" /> : <LogOut />}
          {signingOut ? 'Signing out…' : 'Sign out'}
        </Button>
      </div>

      <Tabs defaultValue="orders" className="mt-10">
        <TabsList>
          <TabsTrigger value="orders">Orders</TabsTrigger>
          <TabsTrigger value="profile">Profile</TabsTrigger>
        </TabsList>

        <TabsContent value="orders">
          {ordersError && <p role="alert" className="mb-4 text-sm text-destructive">{ordersError}</p>}
          {ordersLoading ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">Loading your orders…</Card>
          ) : orders.length === 0 ? (
            <Card className="flex flex-col items-center p-12 text-center">
              <PackageOpen className="size-10 text-muted-foreground" strokeWidth={1.5} />
              <h2 className="mt-4 font-sans text-lg font-bold tracking-normal">No orders yet</h2>
              <p className="mt-1 text-sm text-muted-foreground">When you place an order it will show up here.</p>
              <Button asChild className="mt-6">
                <Link to="/shop">Start shopping</Link>
              </Button>
            </Card>
          ) : (
            <div className="space-y-4">
              {orders.map((o) => (
                <Card key={o.id} className="p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold">{o.id}</p>
                      <p className="text-sm text-muted-foreground">Placed {formatDate(o.createdAt)}</p>
                    </div>
                    <OrderStatusBadge status={o.status} />
                  </div>
                  <ul className="mt-4 space-y-1.5 border-t pt-4 text-sm">
                    {o.items.map((i) => (
                      <li key={`${i.name}-${i.size}`} className="flex justify-between gap-4">
                        <span>
                          {i.qty} × {i.name} <span className="text-muted-foreground">({i.size})</span>
                        </span>
                        <span className="font-medium">{formatNaira(i.price * i.qty)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4 flex justify-between border-t pt-4 font-bold">
                    <span>Total</span>
                    <span>{formatNaira(o.total)}</span>
                  </p>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="profile">
          <Card className="p-6 sm:p-8">
            <form className="grid gap-4 sm:grid-cols-2" onSubmit={saveProfile}>
              <div className="space-y-2">
                <Label htmlFor="p-name">Full name</Label>
                <input id="p-name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={100} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="p-email">Email</Label>
                <input id="p-email" type="email" value={user.email} disabled className="flex h-10 w-full rounded-md border border-input bg-muted px-3 py-2 text-sm text-muted-foreground" />
              </div>
              {profileMessage && <p role="status" className="text-sm text-muted-foreground sm:col-span-2">{profileMessage}</p>}
              <div className="sm:col-span-2">
                <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</Button>
              </div>
            </form>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
