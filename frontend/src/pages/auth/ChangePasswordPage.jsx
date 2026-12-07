import { useState } from 'react'
import { Alert, Button, Card, Input } from '../../components/ui/index.jsx'
import { useAuth } from '../../hooks/useAuth.js'
import { useToast } from '../../hooks/useToast.js'
import { getApiMessage } from '../../services/api.js'

export default function ChangePasswordPage() {
  const { changePassword } = useAuth()
  const toast = useToast()
  const [form, setForm] = useState({ current_password: '', new_password: '' })
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setMessage('')
    setError('')
    setSubmitting(true)

    try {
      const result = await changePassword(form)
      setMessage(result.message)
      setForm({ current_password: '', new_password: '' })
      toast.success('Password updated.')
    } catch (requestError) {
      const text = getApiMessage(requestError, 'Unable to change password.')
      setError(text)
      toast.error(text)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Card className="max-w-xl p-7">
      <h1 className="text-2xl font-bold">Change password</h1>
      <p className="mt-2 text-sm text-slate-600">
        Seeded demo accounts require a password change before real deployment.
      </p>

      {message && (
        <div className="mt-5">
          <Alert>{message}</Alert>
        </div>
      )}
      {error && (
        <div className="mt-5">
          <Alert tone="error">{error}</Alert>
        </div>
      )}

      <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
        <Input
          label="Current password"
          type="password"
          required
          autoComplete="current-password"
          value={form.current_password}
          onChange={(event) =>
            setForm({ ...form, current_password: event.target.value })
          }
        />
        <Input
          label="New password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          hint="At least 8 characters and no more than 72 bytes."
          value={form.new_password}
          onChange={(event) => setForm({ ...form, new_password: event.target.value })}
        />
        <Button type="submit" disabled={submitting}>
          {submitting ? 'Updating...' : 'Update password'}
        </Button>
      </form>
    </Card>
  )
}
