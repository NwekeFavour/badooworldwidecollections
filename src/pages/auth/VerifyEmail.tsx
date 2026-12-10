import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AuthShell } from '@/components/auth/AuthShell'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/context/AuthContext'

export default function VerifyEmail() {
  const [params] = useSearchParams()
  const { verifyEmail } = useAuth()
  const request = useRef<{ token: string; promise: ReturnType<typeof verifyEmail> } | null>(null)
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading')
  const [message, setMessage] = useState('Verifying your email address…')
  const [signedIn, setSignedIn] = useState(false)

  useEffect(() => {
    const token = params.get('token')
    if (!token) {
      setStatus('error')
      setMessage('This verification link is missing its token.')
      return
    }
    if (!request.current || request.current.token !== token) request.current = { token, promise: verifyEmail(token) }
    const activeRequest = request.current
    if (!activeRequest) return
    let active = true
    activeRequest.promise.then((result) => {
      if (!active) return
      setStatus(result.ok ? 'success' : 'error')
      setSignedIn(result.ok && Boolean(result.user))
      setMessage(result.ok ? (result.message || 'Your email is verified. You are signed in.') : result.error)
    })
    return () => { active = false }
  }, [params, verifyEmail])

  return (
    <AuthShell title={status === 'success' ? 'Email verified' : 'Verify your email'} subtitle={message}>
      {status === 'loading' ? <p className="text-center text-sm text-muted-foreground">Please wait…</p> : (
        <Button asChild className="w-full"><Link to={status === 'success' && signedIn ? '/account' : '/login'}>{status === 'success' && signedIn ? 'Continue to your account' : 'Back to sign in'}</Link></Button>
      )}
    </AuthShell>
  )
}
