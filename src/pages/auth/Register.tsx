import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { AlertCircle } from 'lucide-react'
import { AuthShell } from '@/components/auth/AuthShell'
import { PasswordInput } from '@/components/auth/PasswordInput'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { apiRequest, useAuth } from '@/context/AuthContext'

export default function Register() {
  const { register, resendVerification } = useAuth()
  const location = useLocation()
  const { referralCode } = useParams()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null)
  const [resendMessage, setResendMessage] = useState<string | null>(null)
  const [resending, setResending] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [referral, setReferral] = useState<{ referrerName: string; signupCashback: number } | null>(null)
  const [referralError, setReferralError] = useState<string | null>(null)

  useEffect(() => {
    if (!referralCode) { setReferral(null); setReferralError(null); return }
    apiRequest<{ referrerName: string; signupCashback: number }>(`/api/referrals/${encodeURIComponent(referralCode)}`)
      .then((data) => { setReferral(data); setReferralError(null) })
      .catch((error: Error) => { setReferral(null); setReferralError(error.message) })
  }, [referralCode])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < 8) return setError('Password must be at least 8 characters.')
    if (password !== confirm) return setError('Passwords do not match.')
    if (!agreed) return setError('Please accept the terms to continue.')
    setSubmitting(true)
    const result = await register(name, email, password, referralCode, contactPhone)
    setSubmitting(false)
    if (!result.ok) return setError(result.error)
    setRegisteredEmail(email.trim())
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle={referralCode ? 'Create your account through a referral invitation.' : 'Create an account and verify your email to get started.'}
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" state={location.state} className="font-semibold text-primary hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {referral && (
        <div className="mb-5 rounded-2xl bg-brand/10 p-4 text-sm" role="status">
          <p className="font-semibold">You were invited by {referral.referrerName}.</p>
          {referral.signupCashback > 0 && <p className="mt-1 text-muted-foreground">You’ll receive {new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(referral.signupCashback)} cashback in your wallet after verifying your email.</p>}
        </div>
      )}
      {referralError && (
        <div className="mb-5 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm" role="alert">
          <p>{referralError}</p>
          <Link to="/register" className="mt-2 inline-block font-semibold text-primary hover:underline">Continue without a referral</Link>
        </div>
      )}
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
        {referralCode && <div className="space-y-2">
          <Label htmlFor="contact-phone">Phone number</Label>
          <Input id="contact-phone" type="tel" autoComplete="tel" placeholder="e.g. 08012345678" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} required />
          <p className="text-xs text-muted-foreground">A phone number can only be used for one account receiving referral cashback.</p>
        </div>}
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
