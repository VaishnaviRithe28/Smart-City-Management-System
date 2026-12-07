import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, LockKeyhole, Mail } from 'lucide-react'
import { Alert, Button, Card, Input } from '../../components/ui/index.jsx'
import { useAuth } from '../../hooks/useAuth.js'
import { useToast } from '../../hooks/useToast.js'
import { getApiMessage } from '../../services/api.js'

const HOME_BY_ROLE = {
  citizen: '/citizen',
  officer: '/officer',
  admin: '/admin',
}

export default function LoginPage() {
  const { login } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      const user = await login(form)
      toast.success(`Welcome back, ${user.full_name}.`)
const roleHome = HOME_BY_ROLE[user.role] || '/'
const requestedPath = location.state?.from
const rolePrefix = `/${user.role}`

const destination =
  requestedPath === roleHome ||
  requestedPath?.startsWith(`${rolePrefix}/`)
    ? requestedPath
    : roleHome

navigate(destination, { replace: true })    } catch (requestError) {
      const message = getApiMessage(requestError, 'Unable to log in.')
      setError(message)
      toast.error(message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="flex min-h-[calc(100vh-8rem)] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md p-7">
        <h1 className="text-2xl font-bold">Sign in to UrbanOS</h1>
        <p className="mt-2 text-sm text-slate-600">
          Use your citizen, officer, or administrator account.
        </p>

        {error && (
          <div className="mt-5">
            <Alert tone="error">{error}</Alert>
          </div>
        )}

        <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
          <div className="relative">
            <Mail className="absolute left-3 top-9 h-4 w-4 text-slate-400" />
            <Input
              label="Email address"
              type="email"
              autoComplete="email"
              required
              className="pl-9"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
          </div>

          <div className="relative">
            <LockKeyhole className="absolute left-3 top-9 h-4 w-4 text-slate-400" />
            <Input
              label="Password"
              type="password"
              autoComplete="current-password"
              required
              className="pl-9"
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
            />
          </div>

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign in'}
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </Button>
        </form>

        <div className="mt-5 flex items-center justify-between text-sm">
          <Link to="/forgot-password" className="font-medium text-teal-700 hover:text-teal-800">
            Forgot password?
          </Link>
          <Link to="/register" className="font-medium text-slate-700 hover:text-navy-900">
            Create account
          </Link>
        </div>

        <div className="mt-6 rounded-lg bg-slate-50 p-4 text-xs leading-5 text-slate-600">
          <p className="font-semibold text-slate-800">Development demo accounts</p>
          <p>admin@urbanos.dev / Admin@12345</p>
          <p>officer.lights@urbanos.dev / Officer@12345</p>
          <p>citizen@urbanos.dev / Citizen@12345</p>
        </div>
      </Card>
    </section>
  )
}
