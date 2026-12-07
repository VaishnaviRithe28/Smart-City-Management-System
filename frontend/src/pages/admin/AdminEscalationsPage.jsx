import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Clock, RefreshCw, ShieldAlert } from 'lucide-react'
import { Alert, Badge, Button, Card, Spinner } from '../../components/ui/index.jsx'
import ComplaintCard from '../../components/complaints/ComplaintCard.jsx'
import { getApiMessage } from '../../services/api.js'
import { listComplaints } from '../../services/complaintService.js'

export default function AdminEscalationsPage() {
  const [escalated, setEscalated] = useState({ items: [], total: 0 })
  const [overdue, setOverdue] = useState({ items: [], total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    Promise.all([
      listComplaints({ status: ['escalated'], sort: 'priority', size: 50 }),
      listComplaints({ overdue: true, sort: 'sla', size: 50 }),
    ])
      .then(([escalatedResult, overdueResult]) => {
        if (!active) return
        setEscalated(escalatedResult)
        setOverdue(overdueResult)
      })
      .catch((requestError) => {
        if (active) setError(getApiMessage(requestError, 'Could not load escalations.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadKey])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-950">Escalations & SLA</h1>
          <p className="mt-1 text-sm text-slate-600">
            Complaints explicitly escalated or past their SLA deadline. Open a complaint to
            reassign, escalate further, or close with verification.
          </p>
        </div>
        <Button variant="secondary" onClick={() => setReloadKey((value) => value + 1)}>
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="flex items-center gap-4 p-5">
          <span className="grid h-11 w-11 place-items-center rounded-lg bg-rose-50 text-rose-700">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <div>
            <p className="text-2xl font-bold text-navy-950">{escalated.total}</p>
            <p className="text-sm text-slate-600">Escalated complaints</p>
          </div>
        </Card>
        <Card className="flex items-center gap-4 p-5">
          <span className="grid h-11 w-11 place-items-center rounded-lg bg-amber-50 text-amber-700">
            <Clock className="h-5 w-5" />
          </span>
          <div>
            <p className="text-2xl font-bold text-navy-950">{overdue.total}</p>
            <p className="text-sm text-slate-600">Overdue active complaints</p>
          </div>
        </Card>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner label="Loading escalations" />
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          <Card className="p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-bold text-navy-950">
                <ShieldAlert className="h-4.5 w-4.5 text-rose-600" />
                Escalated
              </h2>
              <Badge tone="rose">{escalated.total}</Badge>
            </div>
            <div className="mt-4 space-y-3">
              {escalated.items.length === 0 ? (
                <EmptyState text="No complaints are currently escalated." />
              ) : (
                escalated.items.map((complaint) => (
                  <ComplaintCard
                    key={complaint.id}
                    complaint={complaint}
                    to={`/admin/complaints/${complaint.id}`}
                  />
                ))
              )}
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-bold text-navy-950">
                <AlertTriangle className="h-4.5 w-4.5 text-amber-600" />
                Past SLA
              </h2>
              <Badge tone="amber">{overdue.total}</Badge>
            </div>
            <div className="mt-4 space-y-3">
              {overdue.items.length === 0 ? (
                <EmptyState text="No active complaint has breached its SLA." />
              ) : (
                overdue.items.map((complaint) => (
                  <ComplaintCard
                    key={complaint.id}
                    complaint={complaint}
                    to={`/admin/complaints/${complaint.id}`}
                  />
                ))
              )}
            </div>
          </Card>
        </div>
      )}

      <Card className="p-5">
        <h2 className="font-bold text-navy-950">Escalation policy</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          The shared workflow lets an administrator escalate a civic complaint from any active
          state. Escalated complaints stay visible to their assigned officer and the admin
          command center. Women Safety incidents follow a separate emergency workflow and are
          excluded from civic escalation queues.
        </p>
        <Link
          to="/admin/complaints?status=escalated"
          className="mt-3 inline-block text-sm font-semibold text-teal-700 hover:text-teal-800"
        >
          Open filtered complaint workspace
        </Link>
      </Card>
    </div>
  )
}

function EmptyState({ text }) {
  return (
    <div className="rounded-lg bg-slate-50 px-4 py-6 text-sm text-slate-600">{text}</div>
  )
}
