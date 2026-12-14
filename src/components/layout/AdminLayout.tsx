import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { LayoutDashboard, LoaderCircle, LogOut, Package, Percent, ShoppingCart, Store, Users, type LucideIcon } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/context/AuthContext'
import { cn } from '@/lib/utils'

// Each destination gets a coloured squircle icon, like iOS Settings.
const links: { to: string; label: string; icon: LucideIcon; tint: string; end?: boolean }[] = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, tint: 'bg-[#1d1d1f]', end: true },
  { to: '/admin/products', label: 'Products', icon: Package, tint: 'bg-[#ff9f0a]' },
  { to: '/admin/orders', label: 'Orders', icon: ShoppingCart, tint: 'bg-[#ff3b30]' },
  { to: '/admin/customers', label: 'Customers', icon: Users, tint: 'bg-[#0a84ff]' },
  { to: '/admin/referrals', label: 'Referrals', icon: Percent, tint: 'bg-[#34c759]' },
]

function Squircle({ icon: Icon, tint }: { icon: LucideIcon; tint: string }) {
  return (
    <span className={cn('grid size-7 place-items-center rounded-[8px] text-white', tint)}>
      <Icon className="size-4" />
    </span>
  )
}

export function AdminLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)

  async function signOut() {
    setSigningOut(true)
    await logout()
    navigate('/admin/login', { replace: true })
  }

  return (
    <div className="min-h-svh lg:grid lg:grid-cols-[16rem_1fr]">
      <aside className="hidden flex-col border-r bg-white/60 p-4 backdrop-blur-xl lg:sticky lg:top-0 lg:flex lg:h-svh">
        <Logo to="/admin" className="px-2 pt-2" />
        <p className="mt-8 px-3 text-xs font-semibold text-muted-foreground">Manage</p>
        <nav className="mt-2 flex flex-1 flex-col gap-0.5" aria-label="Admin">
          {links.map(({ to, label, icon, tint, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2 text-[15px] font-medium transition-colors hover:bg-black/[0.04]',
                  isActive && 'bg-black/[0.07] font-semibold hover:bg-black/[0.07]',
                )
              }
            >
              <Squircle icon={icon} tint={tint} />
              {label}
            </NavLink>
          ))}
        </nav>
        <Link
          to="/"
          className="flex items-center gap-3 rounded-xl px-3 py-2 text-[15px] font-medium transition-colors hover:bg-black/[0.04]"
        >
          <Squircle icon={Store} tint="bg-[#34c759]" /> Storefront
        </Link>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="glass sticky top-0 z-30 flex h-16 items-center justify-between gap-4 rounded-none border-x-0 border-t-0 px-4 shadow-none sm:px-8">
          <div className="lg:hidden">
            <Logo to="/admin" />
          </div>
          <p className="hidden text-sm text-muted-foreground lg:block">
            Signed in as <span className="font-semibold text-foreground">{user?.name}</span>
          </p>
          <Button variant="outline" size="sm" onClick={signOut} disabled={signingOut} aria-busy={signingOut}>
            {signingOut ? <LoaderCircle className="animate-spin" /> : <LogOut />}
            {signingOut ? 'Signing out…' : 'Sign out'}
          </Button>
        </header>

        <nav className="no-scrollbar flex gap-1 overflow-x-auto px-4 py-3 lg:hidden" aria-label="Admin">
          {links.map(({ to, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold',
                  isActive ? 'bg-ink text-white' : 'bg-black/[0.05] text-foreground',
                )
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>

        <main className="flex-1 p-4 sm:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
