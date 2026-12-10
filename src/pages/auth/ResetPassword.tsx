import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertCircle } from 'lucide-react'
import { AuthShell } from '@/components/auth/AuthShell'
import { PasswordInput } from '@/components/auth/PasswordInput'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/context/AuthContext'

export default function ResetPassword() {
  const [params] = useSearchParams()
  const { resetPassword } = useAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (!params.get('token')) return setError('This reset link is missing its token.')
    if (password.length < 8) return setError('Password must be at least 8 characters.')
    if (password !== confirm) return setError('Passwords do not match.')
    setLoading(true)
    const result = await resetPassword(params.get('token')!, password)
    setLoading(false)
    if (result.ok) setMessage(result.message)
    else setError(result.error)
  }

  return (
    <AuthShell title="Choose a new password" subtitle="Use at least 8 characters for your new password.">
      {message ? <div role="status" className="space-y-4 text-center"><p className="text-sm text-muted-foreground">{message}</p><Button asChild className="w-full"><Link to="/login">Sign in</Link></Button></div> : (
        <form onSubmit={onSubmit} className="space-y-5" noValidate>
          {error && <div role="alert" className="flex gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"><AlertCircle className="size-4 shrink-0" />{error}</div>}
          <div className="space-y-2"><Label htmlFor="password">New password</Label><PasswordInput id="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></div>
          <div className="space-y-2"><Label htmlFor="confirm">Confirm password</Label><PasswordInput id="confirm" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} required /></div>
          <Button className="w-full" size="lg" disabled={loading || !password || !confirm}>{loading ? 'Saving…' : 'Reset password'}</Button>
        </form>
      )}
    </AuthShell>
  )
}
