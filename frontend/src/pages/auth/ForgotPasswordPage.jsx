import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Button, Card, Input } from '../../components/ui/index.jsx'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [submitted, setSubmitted] = useState(false)

  return (
    <section className="flex min-h-[calc(100vh-8rem)] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md p-7">
        <h1 className="text-2xl font-bold">Password assistance</h1>
        <p className="mt-2 text-sm text-slate-600">
          Enter your account email to see the current recovery status for this
          development build.
        </p>

        <form
          className="mt-6 space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            setSubmitted(true)
          }}
        >
          <Input
            label="Email address"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Button type="submit" className="w-full">
            Check recovery status
          </Button>
        </form>

        {submitted && (
          <div className="mt-5">
            <Alert tone="warning">
              Automated password reset email delivery is not configured in this build.
              No email was sent for <strong>{email}</strong>. Contact your system
              administrator or use a seeded development account.
            </Alert>
          </div>
        )}

        <p className="mt-5 text-center text-sm">
          <Link to="/login" className="font-semibold text-teal-700 hover:text-teal-800">
            Back to sign in
          </Link>
        </p>
      </Card>
    </section>
  )
}
