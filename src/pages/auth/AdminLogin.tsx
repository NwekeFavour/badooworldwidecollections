import { Link } from 'react-router-dom'
import { AuthShell } from '@/components/auth/AuthShell'
import { LoginForm } from '@/components/auth/LoginForm'

export default function AdminLogin() {
  return (
    <AuthShell
      variant="admin"
      title="Admin sign in"
      subtitle="Authorised badoo worldwide staff only."
      footer={
        <Link to="/" className="font-semibold text-primary hover:underline">
          ← Back to storefront
        </Link>
      }
    >
      <LoginForm role="admin" />
    </AuthShell>
  )
}
