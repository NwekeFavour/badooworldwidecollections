import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth, type Role } from '@/context/AuthContext'

export function RequireAuth({ role }: { role: Role }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <div className="grid min-h-svh place-items-center text-sm text-muted-foreground">Checking your session…</div>
  if (!user) {
    const to = role === 'admin' ? '/admin/login' : '/login'
    return <Navigate to={to} replace state={{ from: location.pathname + location.search }} />
  }
  if (user.role !== role) {
    return <Navigate to={user.role === 'admin' ? '/admin' : '/account'} replace />
  }
  return <Outlet />
}
