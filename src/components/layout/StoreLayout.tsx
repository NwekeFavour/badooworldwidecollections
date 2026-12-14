import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router-dom'
import { Home, MessageCircle, Search, ShoppingBag, Store, User, type LucideIcon } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { useAuth } from '@/context/AuthContext'
import { useCart } from '@/context/CartContext'
import { categories, categoryLabel } from '@/data/products'
import { cn } from '@/lib/utils'

function CartBubble({ count }: { count: number }) {
  if (count === 0) return null
  return (
    <span className="absolute -right-1 -top-1 grid min-w-[1.1rem] place-items-center rounded-full bg-brand px-1 text-[0.65rem] font-bold leading-[1.1rem] text-white">
      {count}
    </span>
  )
}

// Floating glass pill (desktop + a slim version on phones)
function Navbar() {
  const { count } = useCart()
  const { user } = useAuth()
  const accountTo = user ? (user.role === 'admin' ? '/admin' : '/account') : '/login'

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6">
      <div className="glass mx-auto flex h-14 max-w-5xl items-center justify-between rounded-full pl-4 pr-2">
        <Logo />

        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {[{ to: '/shop', label: 'Shop T-Shirts' }, ...categories.map((c) => ({ to: `/shop?category=${c.name}`, label: categoryLabel[c.name] }))].map(
            (l) => (
              <Link
                key={l.label}
                to={l.to}
                className="rounded-full px-3 py-1.5 text-[13px] font-medium text-foreground/65 transition-colors hover:bg-black/5 hover:text-foreground"
              >
                {l.label}
              </Link>
            ),
          )}
        </nav>

        <div className="flex items-center">
          <Link
            to="/shop#search"
            className="grid size-10 place-items-center rounded-full transition-colors hover:bg-black/5"
            aria-label="Search"
          >
            <Search className="size-[1.15rem]" />
          </Link>
          <Link
            to={accountTo}
            className="hidden size-10 place-items-center rounded-full transition-colors hover:bg-black/5 lg:grid"
            aria-label={user ? 'My account' : 'Sign in'}
          >
            <User className="size-[1.15rem]" />
          </Link>
          <Link
            to="/cart"
            className="relative hidden size-10 place-items-center rounded-full transition-colors hover:bg-black/5 lg:grid"
            aria-label={`Cart, ${count} products`}
          >
            <ShoppingBag className="size-[1.15rem]" />
            <CartBubble count={count} />
          </Link>
        </div>
      </div>
    </header>
  )
}

// iOS-style floating tab bar for phones
function TabBar() {
  const { count } = useCart()
  const { user } = useAuth()
  const tabs: { to: string; label: string; icon: LucideIcon; end?: boolean; badge?: number }[] = [
    { to: '/', label: 'Home', icon: Home, end: true },
    { to: '/shop', label: 'Shop', icon: Store },
    { to: '/cart', label: 'Cart', icon: ShoppingBag, badge: count },
    { to: user ? (user.role === 'admin' ? '/admin' : '/account') : '/login', label: user ? 'Account' : 'Sign in', icon: User },
  ]

  return (
    <nav
      className="glass fixed inset-x-3 bottom-3 z-40 grid h-16 grid-cols-4 rounded-[26px] lg:hidden"
      style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
      aria-label="Tabs"
    >
      {tabs.map(({ to, label, icon: Icon, end, badge }) => (
        <NavLink
          key={label}
          to={to}
          end={end}
          className={({ isActive }) =>
            cn(
              'flex flex-col items-center justify-center gap-0.5 text-[0.68rem] font-semibold transition-colors',
              isActive ? 'text-brand' : 'text-muted-foreground',
            )
          }
        >
          <span className="relative">
            <Icon className="size-[1.4rem]" strokeWidth={2} />
            {badge ? <CartBubble count={badge} /> : null}
          </span>
          {label}
        </NavLink>
      ))}
    </nav>
  )
}

function Footer() {
  return (
    <footer className="mx-auto mt-24 w-full max-w-5xl px-6 pb-32 lg:pb-12">
      <div className="flex flex-col gap-8 border-t pt-10 md:flex-row md:justify-between">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs text-sm text-muted-foreground">
            T-shirts made for everyday wear. Shipped worldwide.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-x-16 gap-y-3 text-sm sm:grid-cols-3">
          <div className="space-y-2.5">
            <p className="font-semibold">Shop</p>
            {categories.map((c) => (
              <Link key={c.name} to={`/shop?category=${c.name}`} className="block text-muted-foreground hover:text-foreground">
                {categoryLabel[c.name]}
              </Link>
            ))}
          </div>
          <div className="space-y-2.5">
            <p className="font-semibold">Support</p>
            <p className="text-muted-foreground">Shipping</p>
            <p className="text-muted-foreground">Returns</p>
            <p className="text-muted-foreground">Size guide</p>
          </div>
          <div className="space-y-2.5">
            <p className="font-semibold">Account</p>
            <Link to="/login" className="block text-muted-foreground hover:text-foreground">
              Sign in
            </Link>
            <Link to="/register" className="block text-muted-foreground hover:text-foreground">
              Create account
            </Link>
            <Link to="/admin/login" className="block text-muted-foreground hover:text-foreground">
              Admin
            </Link>
          </div>
        </div>
      </div>
      <p className="mt-10 text-xs text-muted-foreground">
        © {new Date().getFullYear()} badooworldwide. All rights reserved.
      </p>
    </footer>
  )
}

function WhatsAppSupportButton() {
  const phone = '2349129174867'
  const message = encodeURIComponent('Hello, I need help with Badoo Worldwide.')

  return (
    <a
      href={`https://wa.me/${phone}?text=${message}`}
      target="_blank"
      rel="noopener noreferrer"
      className="fixed bottom-24 right-4 z-40 inline-flex h-12 items-center gap-2 rounded-full bg-[#25D366] px-4 text-sm font-bold text-white shadow-lg transition-transform hover:-translate-y-0.5 lg:bottom-6 lg:right-6"
      aria-label="Contact admin on WhatsApp"
    >
      <MessageCircle className="size-5" />
      <span className="hidden sm:inline">Need help?</span>
    </a>
  )
}

export function StoreLayout() {
  return (
    <div className="flex min-h-svh flex-col">
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <TabBar />
      <WhatsAppSupportButton />
      <ScrollRestoration />
    </div>
  )
}
