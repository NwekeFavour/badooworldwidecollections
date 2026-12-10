import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle } from 'lucide-react'
import { AuthShell } from '@/components/auth/AuthShell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/context/AuthContext'

export default function ForgotPassword() {
  const { requestPasswordReset } = useAuth()
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setLoading(true)
    const result = await requestPasswordReset(email)
    setLoading(false)
    if (result.ok) setMessage(result.message)
    else setError(result.error)
  }

  return (
    <AuthShell title="Reset your password" subtitle="Enter your account email and we’ll send a reset link.">
      {message ? <p role="status" className="text-sm text-muted-foreground">{message}</p> : (
        <form onSubmit={onSubmit} className="space-y-5" noValidate>
          {error && <div role="alert" className="flex gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"><AlertCircle className="size-4 shrink-0" />{error}</div>}
          <div className="space-y-2"><Label htmlFor="email">Email</Label><Input id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></div>
          <Button className="w-full" size="lg" disabled={loading || !email}>{loading ? 'Sending…' : 'Send reset link'}</Button>
        </form>
      )}
      <Link to="/login" className="mt-5 block text-center text-sm font-semibold text-primary hover:underline">Back to sign in</Link>
    </AuthShell>
  )
}
