/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { userFriendlyError } from '@/lib/errors'

export type Role = 'admin' | 'customer'
export interface SessionUser { id: string; name: string; email: string; role: Role; createdAt: string }
type AuthResult = { ok: true; user: SessionUser } | { ok: false; error: string }
type VerifyResult = { ok: true; user?: SessionUser; message?: string } | { ok: false; error: string }
type MessageResult = { ok: true; message: string } | { ok: false; error: string }

export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
const SESSION_EXPIRED_EVENT = 'badoo:session-expired'
export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...options.headers },
    })
  } catch {
    throw new Error(userFriendlyError(null, 'We couldn’t connect. Check your internet connection and try again.'))
  }
  const result = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 401 && !['/api/auth/login', '/api/auth/register', '/api/auth/verify-email', '/api/auth/me'].includes(path)) {
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
    }
    throw new Error(userFriendlyError(result.error))
  }
  return result as T
}

interface AuthContextValue {
  user: SessionUser | null
  loading: boolean
  login: (email: string, password: string, role: Role, remember?: boolean) => Promise<AuthResult>
  register: (name: string, email: string, password: string) => Promise<MessageResult>
  verifyEmail: (token: string) => Promise<VerifyResult>
  resendVerification: (email: string) => Promise<MessageResult>
  requestPasswordReset: (email: string) => Promise<MessageResult>
  resetPassword: (token: string, password: string) => Promise<MessageResult>
  updateName: (name: string) => Promise<AuthResult>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [sessionExpiresAt, setSessionExpiresAt] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const sessionRevision = useRef(0)

  useEffect(() => {
    let active = true
    const revision = sessionRevision.current
    apiRequest<{ user: SessionUser; expiresAt: string }>('/api/auth/me')
      .then(({ user: current, expiresAt }) => {
        if (active && revision === sessionRevision.current) { setUser(current); setSessionExpiresAt(expiresAt) }
      })
      .catch(() => { if (active && revision === sessionRevision.current) { setUser(null); setSessionExpiresAt(null) } })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const expireSession = () => { sessionRevision.current += 1; setUser(null); setSessionExpiresAt(null) }
    window.addEventListener(SESSION_EXPIRED_EVENT, expireSession)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, expireSession)
  }, [])

  useEffect(() => {
    if (!sessionExpiresAt) return
    let timer: number | undefined
    const expireWhenDue = () => {
      const remaining = Date.parse(sessionExpiresAt) - Date.now()
      if (!Number.isFinite(remaining) || remaining <= 0) {
        sessionRevision.current += 1
        setUser(null)
        setSessionExpiresAt(null)
        void apiRequest('/api/auth/logout', { method: 'POST', body: '{}' }).catch(() => {})
        return
      }
      timer = window.setTimeout(expireWhenDue, Math.min(remaining, 2_147_000_000))
    }
    expireWhenDue()
    return () => { if (timer !== undefined) window.clearTimeout(timer) }
  }, [sessionExpiresAt])

  const login = useCallback<AuthContextValue['login']>(async (email, password, role, remember = true) => {
    try {
      const result = await apiRequest<{ user: SessionUser; expiresAt: string }>('/api/auth/login', {
        method: 'POST', body: JSON.stringify({ email, password, role, remember }),
      })
      sessionRevision.current += 1
      setUser(result.user)
      setSessionExpiresAt(result.expiresAt)
      return { ok: true, user: result.user }
    } catch (error) { return { ok: false, error: error instanceof Error ? error.message : 'Sign in failed.' } }
  }, [])

  const register = useCallback<AuthContextValue['register']>(async (name, email, password) => {
    try {
      const result = await apiRequest<{ message: string }>('/api/auth/register', {
        method: 'POST', body: JSON.stringify({ name, email, password }),
      })
      return { ok: true, message: result.message }
    } catch (error) { return { ok: false, error: error instanceof Error ? error.message : 'Registration failed.' } }
  }, [])

  const verifyEmail = useCallback<AuthContextValue['verifyEmail']>(async (token) => {
    try {
      const result = await apiRequest<{ user?: SessionUser; message?: string; expiresAt?: string }>('/api/auth/verify-email', {
        method: 'POST', body: JSON.stringify({ token }),
      })
      if (result.user) { sessionRevision.current += 1; setUser(result.user); setSessionExpiresAt(result.expiresAt ?? null) }
      return { ok: true, user: result.user, message: result.message }
    } catch (error) { return { ok: false, error: error instanceof Error ? error.message : 'Email verification failed.' } }
  }, [])

  const resendVerification = useCallback<AuthContextValue['resendVerification']>(async (email) => {
    try {
      const result = await apiRequest<{ message: string }>('/api/auth/resend-verification', {
        method: 'POST', body: JSON.stringify({ email }),
      })
      return { ok: true, message: result.message }
    } catch (error) { return { ok: false, error: error instanceof Error ? error.message : 'Could not resend verification email.' } }
  }, [])

  const requestPasswordReset = useCallback<AuthContextValue['requestPasswordReset']>(async (email) => {
    try {
      const result = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST', body: JSON.stringify({ email }),
      })
      return { ok: true, message: result.message }
    } catch (error) { return { ok: false, error: error instanceof Error ? error.message : 'Could not request a password reset.' } }
  }, [])

  const resetPassword = useCallback<AuthContextValue['resetPassword']>(async (token, password) => {
    try {
      const result = await apiRequest<{ ok: true }>('/api/auth/reset-password', {
        method: 'POST', body: JSON.stringify({ token, password }),
      })
      return { ok: true, message: result.ok ? 'Your password has been reset. You can sign in now.' : 'Password reset failed.' }
    } catch (error) { return { ok: false, error: error instanceof Error ? error.message : 'Password reset failed.' } }
  }, [])

  const updateName = useCallback<AuthContextValue['updateName']>(async (name) => {
    try {
      const result = await apiRequest<{ user: SessionUser }>('/api/auth/profile', {
        method: 'PATCH', body: JSON.stringify({ name }),
      })
      setUser(result.user)
      return { ok: true, user: result.user }
    } catch (error) { return { ok: false, error: error instanceof Error ? error.message : 'Could not update your profile.' } }
  }, [])

  const logout = useCallback(async () => {
    sessionRevision.current += 1
    try { await apiRequest('/api/auth/logout', { method: 'POST', body: '{}' }) } catch { /* Clear local UI state even if the API is unreachable. */ }
    finally { setUser(null); setSessionExpiresAt(null) }
  }, [])

  const value = useMemo(() => ({ user, loading, login, register, verifyEmail, resendVerification, requestPasswordReset, resetPassword, updateName, logout }), [user, loading, login, register, verifyEmail, resendVerification, requestPasswordReset, resetPassword, updateName, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
