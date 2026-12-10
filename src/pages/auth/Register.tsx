import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { AlertCircle } from 'lucide-react'
import { AuthShell } from '@/components/auth/AuthShell'
import { PasswordInput } from '@/components/auth/PasswordInput'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/context/AuthContext'

export default function Register() {
  const { register, resendVerification } = useAuth()
  const location = useLocation()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null)
  const [resendMessage, setResendMessage] = useState<string | null>(null)
  const [resending, setResending] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < 8) return setError('Password must be at least 8 characters.')
    if (password !== confirm) return setError('Passwords do not match.')
    if (!agreed) return setError('Please accept the terms to continue.')
    setSubmitting(true)
    const result = await register(name, email, password)
    setSubmitting(false)
    if (!result.ok) return setError(result.error)
    setRegisteredEmail(email.trim())
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Create an account and verify your email to get started."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" state={location.state} className="font-semibold text-primary hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {registeredEmail ? (
        <div className="space-y-4" role="status">
          <p className="text-sm text-muted-foreground">We sent a verification link to <strong className="text-foreground">{registeredEmail}</strong>. Open it to verify your address and sign in.</p>
          <Button type="button" variant="outline" className="w-full" disabled={resending} onClick={async () => {
            setResending(true)
            setResendMessage(null)
            const result = await resendVerification(registeredEmail)
            setResending(false)
            setResendMessage(result.ok ? result.message : result.error)
          }}>{resending ? 'Sending…' : 'Resend verification email'}</Button>
          {resendMessage && <p className="text-sm text-muted-foreground">{resendMessage}</p>}
          <Link to="/login" className="block text-center text-sm font-semibold text-primary hover:underline">Back to sign in</Link>
        </div>
      ) : (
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
          <Label htmlFor="name">Full name</Label>
          <Input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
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
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <PasswordInput
              id="password"
              autoComplete="new-password"
              placeholder="8+ characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm">Confirm password</Label>
            <PasswordInput
              id="confirm"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
            />
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <Checkbox id="terms" checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} className="mt-0.5" />
          <Label htmlFor="terms" className="font-normal leading-snug text-muted-foreground">
            I agree to the Terms of Service and Privacy Policy.
          </Label>
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={submitting || !name || !email || !password || !confirm}>
          {submitting ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
      )}
    </AuthShell>
  )
}
