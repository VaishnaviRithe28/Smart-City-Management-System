import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Bell,
  ClipboardList,
  Flower2,
  Lightbulb,
  MapPin,
  ParkingCircle,
  Plus,
  ShieldAlert,
} from 'lucide-react'
import { Alert, Badge, Button, Card, Spinner } from '../../components/ui/index.jsx'
import ComplaintCard from '../../components/complaints/ComplaintCard.jsx'
import { useAuth } from '../../hooks/useAuth.js'
import { getApiMessage } from '../../services/api.js'
import { getComplaintSummary } from '../../services/complaintService.js'

const SERVICE_LINKS = [
  { label: 'Street Lights', to: '/citizen/street-lights', icon: Lightbulb, tone: 'amber' },
  { label: 'Gardens', to: '/citizen/gardens', icon: Flower2, tone: 'teal' },
  { label: 'Parking', to: '/citizen/parking', icon: ParkingCircle, tone: 'blue' },
  { label: 'Women Safety', to: '/citizen/safety', icon: ShieldAlert, tone: 'rose' },
]

const STAT_TONES = {
  navy: 'text-navy-950',
  amber: 'text-amber-600',
  blue: 'text-blue-600',
  teal: 'text-teal-600',
  rose: 'text-rose-600',
}

export default function CitizenDashboard() {
  const { user } = useAuth()
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    getComplaintSummary()
      .then((data) => {
        if (active) setSummary(data)
      })
      .catch((requestError) => {
        if (active) setError(getApiMessage(requestError, 'Could not load your dashboard.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const stats = summary
    ? [
        { label: 'Total reports', value: summary.total, tone: 'navy' },
        { label: 'Pending assignment', value: summary.pending, tone: 'amber' },
        { label: 'In progress', value: summary.in_progress, tone: 'blue' },
        { label: 'Resolved / closed', value: summary.resolved, tone: 'teal' },
        { label: 'High priority active', value: summary.high_priority, tone: 'rose' },
      ]
    : []

  return (
    <div className="space-y-8">
      <section className="rounded-xl bg-navy-900 p-7 text-white">
        <Badge tone="teal" className="bg-teal-500/15 text-teal-200">
          Citizen portal
        </Badge>
        <h1 className="mt-4 text-3xl font-bold">Welcome, {user?.full_name}</h1>
        <p className="mt-2 max-w-2xl text-slate-300">
          Report civic issues, follow AI triage, and track every step from assignment to
          resolution.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link to="/citizen/complaints/new">
            <Button>
              <Plus className="h-4 w-4" />
              Report an issue
            </Button>
          </Link>
          <Link to="/citizen/complaints">
            <Button variant="secondary">
              <ClipboardList className="h-4 w-4" />
              My complaints
            </Button>
          </Link>
          <Link to="/citizen/notifications">
            <Button variant="secondary">
              <Bell className="h-4 w-4" />
              Notifications
              {summary?.unread_notifications > 0 && (
                <span className="ml-1 rounded-full bg-rose-500 px-1.5 py-0.5 text-xs font-bold text-white">
                  {summary.unread_notifications}
                </span>
              )}
            </Button>
          </Link>
        </div>
      </section>

      {error && <Alert tone="error">{error}</Alert>}

      {loading ? (
        <div className="flex justify-center py-8">
          <Spinner label="Loading your statistics" />
        </div>
      ) : (
        summary && (
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {stats.map((stat) => (
              <Card key={stat.label} className="p-5">
                <p className={`text-3xl font-bold ${STAT_TONES[stat.tone]}`}>{stat.value}</p>
                <p className="mt-1 text-xs font-medium text-slate-500">{stat.label}</p>
              </Card>
            ))}
          </section>
        )
      )}

      <section>
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-navy-950">City services</h2>
          <Link
            to="/citizen/complaints"
            className="text-sm font-semibold text-teal-700 hover:text-teal-800"
          >
            View my complaints <ArrowRight className="inline h-4 w-4" />
          </Link>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SERVICE_LINKS.map(({ label, to, icon: Icon, tone }) => (
            <Link key={to} to={to}>
              <Card className="h-full p-5 transition hover:-translate-y-0.5 hover:border-teal-300">
                <span
                  className={`mb-3 grid h-10 w-10 place-items-center rounded-lg ${
                    tone === 'amber'
                      ? 'bg-amber-50 text-amber-700'
                      : tone === 'blue'
                        ? 'bg-blue-50 text-blue-700'
                        : tone === 'rose'
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-teal-50 text-teal-700'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <p className="font-bold">{label}</p>
                <p className="mt-1 text-xs text-slate-500">Open service workspace</p>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-navy-950">Recent activity</h2>
            <Link
              to="/citizen/complaints"
              className="text-xs font-semibold text-teal-700 hover:text-teal-800"
            >
              See all
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            {summary?.recent?.length ? (
              summary.recent.slice(0, 3).map((complaint) => (
                <ComplaintCard
                  key={complaint.id}
                  complaint={complaint}
                  to={`/citizen/complaints/${complaint.id}`}
                />
              ))
            ) : (
              <p className="text-sm text-slate-600">
                No complaints yet. Submit your first report to start tracking progress.
              </p>
            )}
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-bold text-navy-950">Account & privacy</h2>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <dt className="text-slate-500">Role</dt>
            <dd className="font-semibold capitalize">{user?.role}</dd>
            <dt className="text-slate-500">Verified</dt>
            <dd className="font-semibold">{user?.is_verified ? 'Yes' : 'No'}</dd>
            <dt className="text-slate-500">Password change</dt>
            <dd className="font-semibold">
              {user?.must_change_password ? 'Required' : 'Not required'}
            </dd>
            <dt className="text-slate-500">Unread notifications</dt>
            <dd className="font-semibold">{summary?.unread_notifications ?? 0}</dd>
          </dl>
          <div className="mt-4 flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
            Exact location coordinates on safety reports are restricted to authorised
            officers and are never shown on public pages.
          </div>
        </Card>
      </section>
    </div>
  )
}
