import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Copy, Gift, LoaderCircle, LogOut, PackageOpen, Users, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { OrderStatusBadge } from '@/components/OrderStatusBadge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { apiRequest, useAuth } from '@/context/AuthContext'
import { getOrders, type Order } from '@/lib/orders'
import { formatDate, formatNaira } from '@/lib/utils'

interface WalletData {
  balance: number
  transactions: { id: string; type: string; amount: number; description: string; createdAt: string }[]
}

interface ReferralData {
  partner: { referralCode: string; referralLink: string; commissionPercent: number; signupCashback: number }
  referredCustomers: { id: string; name: string; createdAt: string }[]
  orders: { id: string; orderNumber: string; paymentStatus: string; orderStatus: string; commissionPercent: number; commissionBase: number; commissionAmount: number; commissionStatus: string; createdAt: string }[]
}

export default function Account() {
  const { user, logout, updateName } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState(user?.name ?? '')
  const [contactPhone, setContactPhone] = useState(user?.contactPhone ?? '')
  const [profileMessage, setProfileMessage] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [orders, setOrders] = useState<Order[]>([])
  const [ordersLoading, setOrdersLoading] = useState(true)
  const [ordersError, setOrdersError] = useState<string | null>(null)
  const [wallet, setWallet] = useState<WalletData | null>(null)
  const [walletError, setWalletError] = useState<string | null>(null)
  const [referral, setReferral] = useState<ReferralData | null>(null)
  const [referralError, setReferralError] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    getOrders().then((result) => { if (active) setOrders(result) })
      .catch((error: Error) => { if (active) setOrdersError(error.message) })
      .finally(() => { if (active) setOrdersLoading(false) })
    return () => { active = false }
  }, [user?.id])
  useEffect(() => {
    if (!user?.hasReferralWallet) return
    let active = true
    apiRequest<WalletData>('/api/wallet')
      .then((data) => { if (active) setWallet(data) })
      .catch((error: Error) => { if (active) setWalletError(error.message) })
    return () => { active = false }
  }, [user?.id, user?.hasReferralWallet])
  useEffect(() => {
    if (!user?.isReferralPartner) return
    let active = true
    apiRequest<ReferralData>('/api/referrals/me')
      .then((data) => { if (active) setReferral(data) })
      .catch((error: Error) => { if (active) setReferralError(error.message) })
    return () => { active = false }
  }, [user?.id, user?.isReferralPartner])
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
    const result = await updateName(name, contactPhone)
    setSaving(false)
    setProfileMessage(result.ok ? 'Profile updated.' : result.error)
  }

  async function copyReferralLink() {
    if (!referral?.partner.referralLink) return
    try {
      await navigator.clipboard.writeText(referral.partner.referralLink)
      toast.success('Referral link copied')
    } catch {
      toast.error('Could not copy link', { description: 'Select and copy the link manually.' })
    }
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
          {user.hasReferralWallet && <TabsTrigger value="wallet">Wallet</TabsTrigger>}
          {user.isReferralPartner && <TabsTrigger value="referrals">Referrals</TabsTrigger>}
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
                  {!!o.cashbackUsed && <p className="mt-3 flex justify-between text-sm text-emerald-700"><span>Cashback used</span><span>−{formatNaira(o.cashbackUsed)}</span></p>}
                  <p className="mt-4 flex justify-between border-t pt-4 font-bold">
                    <span>Total</span>
                    <span>{formatNaira(o.total)}</span>
                  </p>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {user.hasReferralWallet && <TabsContent value="wallet">
          {walletError && <p role="alert" className="text-sm text-destructive">{walletError}</p>}
          <Card className="overflow-hidden border-0 bg-gradient-to-br from-neutral-500 to-neutral-700 p-6 text-white shadow-lg sm:p-8">
            <div className="flex items-center gap-3 text-white/80"><Wallet className="size-5" /><span className="text-sm font-semibold">Cashback wallet</span></div>
            <p className="mt-5 text-sm text-white/80">Available balance</p>
            <p className="mt-1 text-4xl font-extrabold tracking-tight">{wallet ? formatNaira(wallet.balance) : 'Loading…'}</p>
            <p className="mt-3 max-w-md text-sm text-white/80">Use your cashback at checkout to reduce your order total.</p>
          </Card>
          <Card className="mt-5 p-5 sm:p-6">
            <h2 className="font-sans text-lg font-bold tracking-normal">Wallet activity</h2>
            {!wallet?.transactions.length ? <p className="mt-4 text-sm text-muted-foreground">Your cashback rewards and spending will appear here.</p> : (
              <ul className="mt-3 divide-y">
                {wallet.transactions.map((transaction) => (
                  <li key={transaction.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <span><span className="block font-semibold">{transaction.description}</span><span className="text-xs text-muted-foreground">{formatDate(transaction.createdAt)}</span></span>
                    <span className={transaction.amount > 0 ? 'font-bold text-emerald-700' : 'font-bold text-foreground'}>{transaction.amount > 0 ? '+' : '−'}{formatNaira(Math.abs(transaction.amount))}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </TabsContent>}

        {user.isReferralPartner && <TabsContent value="referrals">
          {referralError && <p role="alert" className="mb-4 text-sm text-destructive">{referralError}</p>}
          {referral && <div className="space-y-5">
            <Card className="p-5 sm:p-6">
              <div className="flex items-center gap-3"><Gift className="size-5 text-brand" /><div><h2 className="font-sans text-lg font-bold tracking-normal">Your referral link</h2><p className="text-sm text-muted-foreground">You earn {referral.partner.commissionPercent}% on every paid order from customers who sign up through your link.</p></div></div>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                <input readOnly value={referral.partner.referralLink} className="h-11 min-w-0 flex-1 rounded-xl bg-muted px-3 text-sm" aria-label="Your referral link" />
                <Button type="button" variant="outline" onClick={copyReferralLink}><Copy /> Copy link</Button>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">New customers receive {formatNaira(referral.partner.signupCashback)} cashback in their wallet after verifying their email.</p>
            </Card>
            <div className="grid gap-4 sm:grid-cols-2">
              <Card className="p-5"><p className="flex items-center gap-2 text-sm text-muted-foreground"><Users className="size-4" /> Referred customers</p><p className="mt-2 text-3xl font-extrabold">{referral.referredCustomers.length}</p></Card>
              <Card className="p-5"><p className="text-sm text-muted-foreground">Commission from paid orders</p><p className="mt-2 text-3xl font-extrabold">{formatNaira(referral.orders.filter((entry) => entry.paymentStatus === 'paid' && entry.commissionStatus !== 'void').reduce((sum, entry) => sum + entry.commissionAmount, 0))}</p></Card>
            </div>
            <Card className="p-5 sm:p-6">
              <h2 className="font-sans text-lg font-bold tracking-normal">Referred customers</h2>
              {!referral.referredCustomers.length ? <p className="mt-4 text-sm text-muted-foreground">Customers who register through your link will appear here.</p> : <ul className="mt-3 divide-y">{referral.referredCustomers.map((customer) => <li key={customer.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><strong>{customer.name}</strong><span className="text-xs text-muted-foreground">Joined {formatDate(customer.createdAt)}</span></li>)}</ul>}
            </Card>
            <Card className="p-5 sm:p-6">
              <h2 className="font-sans text-lg font-bold tracking-normal">Referred customer orders</h2>
              {!referral.orders.length ? <p className="mt-4 text-sm text-muted-foreground">Orders from your referred customers will appear here.</p> : <div className="mt-3 divide-y">{referral.orders.map((order) => <div key={order.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span><strong>{order.orderNumber}</strong><span className="ml-2 text-muted-foreground">{order.commissionPercent}% of {formatNaira(order.commissionBase)}</span><span className="ml-2 text-xs capitalize text-muted-foreground">{order.paymentStatus === 'paid' ? 'Paid' : order.paymentStatus === 'pending' ? 'Awaiting payment' : order.paymentStatus}</span></span><span className="text-right"><strong>{formatNaira(order.commissionAmount)}</strong><span className="ml-2 text-xs capitalize text-muted-foreground">{order.commissionStatus === 'pending' ? 'Awaiting admin settlement' : order.commissionStatus === 'awaiting_payment' ? 'Estimated commission' : order.commissionStatus === 'not_earned' ? 'No commission' : order.commissionStatus}</span></span></div>)}</div>}
            </Card>
          </div>}
        </TabsContent>}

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
              <div className="space-y-2">
                <Label htmlFor="p-phone">Phone number</Label>
                <input id="p-phone" type="tel" autoComplete="tel" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="e.g. 08012345678" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
                <p className="text-xs text-muted-foreground">Referral partner accounts need a unique phone number to activate their link.</p>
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
