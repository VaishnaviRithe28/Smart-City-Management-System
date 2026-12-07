import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Clock,
  Cpu,
  Map,
  ShieldAlert,
  Users,
} from 'lucide-react'
import { Alert, Badge, Button, Card, Spinner } from '../../components/ui/index.jsx'
import ComplaintCard from '../../components/complaints/ComplaintCard.jsx'
import { useAuth } from '../../hooks/useAuth.js'
import { getApiMessage } from '../../services/api.js'
import { getComplaintSummary, listComplaints } from '../../services/complaintService.js'

const QUICK_LINKS = [
  { label: 'Complaints', to: '/admin/complaints', icon: ClipboardList },
  { label: 'User management', to: '/admin/users', icon: Users },
  { label: 'Analytics', to: '/admin/analytics', icon: BarChart3 },
  { label: 'City map', to: '/admin/map', icon: Map },
  { label: 'Optimization center', to: '/admin/optimization', icon: Cpu },
]

export default function AdminDashboard() {
  const { user } = useAuth()
  const [summary, setSummary] = useState(null)
  const [queues, setQueues] = useState({
    pendingAssignment: { items: [], total: 0 },
    verification: { items: [], total: 0 },
    overdue: { items: [], total: 0 },
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    Promise.all([
      getComplaintSummary(),
      listComplaints({ status: ['pending_assignment'], sort: 'priority', size: 4 }),
      listComplaints({ status: ['verification_pending'], sort: 'sla', size: 4 }),
      listComplaints({ overdue: true, sort: 'sla', size: 4 }),
    ])
      .then(([summaryData, pendingAssignment, verification, overdue]) => {
        if (!active) return
        setSummary(summaryData)
        setQueues({ pendingAssignment, verification, overdue })
      })
      .catch((requestError) => {
        if (active) setError(getApiMessage(requestError, 'Could not load the command center.'))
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
        {
          label: 'Active complaints',
          value: summary.active,
          tone: 'text-navy-950',
          to: '/admin/complaints',
        },
        {
          label: 'Pending assignment',
          value: summary.pending_assignment,
          tone: 'text-amber-600',
          to: '/admin/complaints?status=pending_assignment',
        },
        {
          label: 'Verification pending',
          value: summary.verification_pending,
          tone: 'text-blue-600',
          to: '/admin/complaints?status=verification_pending',
        },
        {
          label: 'Overdue',
          value: summary.overdue,
          tone: 'text-rose-600',
          to: '/admin/complaints?overdue=1',
        },
        {
          label: 'Escalated',
          value: summary.escalated,
          tone: 'text-rose-600',
          to: '/admin/complaints?status=escalated',
        },
        {
          label: 'High priority',
          value: summary.high_priority,
          tone: 'text-amber-600',
          to: '/admin/complaints?priority=high',
        },
      ]
    : []

  return (
    <div className="space-y-8">
      <section className="rounded-xl bg-navy-900 p-7 text-white">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-teal-200">
              Administration command center
            </p>
            <h1 className="mt-2 text-3xl font-bold">Welcome, {user?.full_name}</h1>
            <p className="mt-2 max-w-3xl text-slate-300">
              Live operational view of the shared complaint workflow: triage, assignment,
              verification, SLA breaches, and escalations across every civic module.
            </p>
          </div>
          <Link to="/admin/complaints">
            <Button>
              <ClipboardList className="h-4 w-4" />
              Open complaint management
            </Button>
          </Link>
        </div>
      </section>

      {error && <Alert tone="error">{error}</Alert>}

      {loading ? (
        <div className="flex justify-center py-10">
          <Spinner label="Loading command center" />
        </div>
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {stats.map((stat) => (
              <Link key={stat.label} to={stat.to}>
                <Card className="h-full p-5 transition hover:-translate-y-0.5 hover:border-teal-300">
                  <p className={`text-3xl font-bold ${stat.tone}`}>{stat.value}</p>
                  <p className="mt-1 text-xs font-medium text-slate-500">{stat.label}</p>
                </Card>
              </Link>
            ))}
          </section>

          <section className="grid gap-6 lg:grid-cols-2">
            <Card className="p-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-lg font-bold text-navy-950">
                  <Clock className="h-5 w-5 text-amber-600" />
                  Awaiting assignment
                </h2>
                <Link
                  to="/admin/complaints?status=pending_assignment"
                  className="text-xs font-semibold text-teal-700 hover:text-teal-800"
                >
                  View all <ArrowRight className="inline h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="mt-4 space-y-3">
                {queues.pendingAssignment.items.length === 0 ? (
                  <EmptyQueue text="No complaints are waiting for assignment." />
                ) : (
                  queues.pendingAssignment.items.map((complaint) => (
                    <ComplaintCard
                      key={complaint.id}
                      complaint={complaint}
                      to={`/admin/complaints/${complaint.id}`}
                    />
                  ))
                )}
              </div>
            </Card>

            <Card className="p-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-lg font-bold text-navy-950">
                  <CheckCircle2 className="h-5 w-5 text-blue-600" />
                  Verification queue
                </h2>
                <Link
                  to="/admin/complaints?status=verification_pending"
                  className="text-xs font-semibold text-teal-700 hover:text-teal-800"
                >
                  View all <ArrowRight className="inline h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="mt-4 space-y-3">
                {queues.verification.items.length === 0 ? (
                  <EmptyQueue text="No completed work is waiting for verification." />
                ) : (
                  queues.verification.items.map((complaint) => (
                    <ComplaintCard
                      key={complaint.id}
                      complaint={complaint}
                      to={`/admin/complaints/${complaint.id}`}
                    />
                  ))
                )}
              </div>
            </Card>
          </section>

          <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
            <Card className="p-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-lg font-bold text-navy-950">
                  <AlertTriangle className="h-5 w-5 text-rose-600" />
                  SLA breaches
                </h2>
                <Link
                  to="/admin/complaints?overdue=1"
                  className="text-xs font-semibold text-teal-700 hover:text-teal-800"
                >
                  View all <ArrowRight className="inline h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="mt-4 space-y-3">
                {queues.overdue.items.length === 0 ? (
                  <EmptyQueue text="No active complaint has breached its SLA." />
                ) : (
                  queues.overdue.items.map((complaint) => (
                    <ComplaintCard
                      key={complaint.id}
                      complaint={complaint}
                      to={`/admin/complaints/${complaint.id}`}
                    />
                  ))
                )}
              </div>
            </Card>

            <div className="space-y-4">
              <Card className="p-5">
                <h2 className="text-sm font-bold text-navy-950">Recent complaints</h2>
                <div className="mt-3 space-y-3">
                  {summary?.recent?.length ? (
                    summary.recent.slice(0, 3).map((complaint) => (
                      <ComplaintCard
                        key={complaint.id}
                        complaint={complaint}
                        to={`/admin/complaints/${complaint.id}`}
                      />
                    ))
                  ) : (
                    <p className="text-sm text-slate-600">No complaints recorded yet.</p>
                  )}
                </div>
              </Card>

              <Card className="p-5">
                <h2 className="text-sm font-bold text-navy-950">Quick links</h2>
                <div className="mt-3 grid gap-2">
                  {QUICK_LINKS.map(({ label, to, icon: Icon }) => (
                    <Link
                      key={to}
                      to={to}
                      className="focus-ring flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:border-teal-300 hover:bg-teal-50"
                    >
                      <Icon className="h-4 w-4 text-teal-600" />
                      {label}
                    </Link>
                  ))}
                </div>
              </Card>

              <Card className="p-5">
                <h2 className="flex items-center gap-2 text-sm font-bold text-navy-950">
                  <ShieldAlert className="h-4 w-4 text-rose-600" />
                  Safety data handling
                </h2>
                <p className="mt-2 text-xs leading-5 text-slate-600">
                  Women Safety SOS events are handled by a separate emergency workflow and
                  are excluded from officer workload optimization. Exact SOS locations are
                  visible only to authorised safety staff and never published.
                </p>
                <Badge tone="rose" className="mt-3">
                  Restricted module
                </Badge>
              </Card>
            </div>
          </section>
        </>
      )}
    </div>
  )
}

function EmptyQueue({ text }) {
  return (
    <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-4 text-sm text-slate-600">
      <CheckCircle2 className="h-4 w-4 text-teal-600" />
      {text}
    </div>
  )
}
