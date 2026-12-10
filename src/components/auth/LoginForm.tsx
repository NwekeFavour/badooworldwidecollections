import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle } from 'lucide-react'
import { PasswordInput } from '@/components/auth/PasswordInput'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth, type Role } from '@/context/AuthContext'

export function LoginForm({ role }: { role: Role }) {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const result = await login(email, password, role, remember)
    setLoading(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    navigate(from ?? (role === 'admin' ? '/admin' : '/account'), { replace: true })
  }

  return (
    <div>
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="password">Password</Label>
          <Link to="/forgot-password" className="text-xs font-semibold text-primary hover:underline">Forgot password?</Link>
        </div>
        <PasswordInput
          id="password"
          autoComplete="current-password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </div>
      <div className="flex items-center gap-2.5">
        <Checkbox id="remember" checked={remember} onCheckedChange={(value) => setRemember(value === true)} />
        <Label htmlFor="remember" className="font-normal text-muted-foreground">
          Keep me signed in
        </Label>
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={loading || !email || !password}>
        {loading ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>
    {role === 'customer' && <Link to="/resend-verification" className="mt-4 block text-center text-sm font-medium text-muted-foreground hover:text-foreground">Need another verification email?</Link>}
    </div>
  )
}
