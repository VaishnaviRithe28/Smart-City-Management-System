import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight, Plus } from 'lucide-react'
import { Alert, Button, Card, Spinner } from '../../components/ui/index.jsx'
import ComplaintCard from '../../components/complaints/ComplaintCard.jsx'
import { getApiMessage } from '../../services/api.js'
import { listComplaints } from '../../services/complaintService.js'
import { serviceMeta } from '../../lib/complaintMeta.jsx'

export default function ServiceWorkspacePage({ serviceType }) {
  const meta = serviceMeta(serviceType)
  const Icon = meta.icon
  const [data, setData] = useState({ items: [], total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    listComplaints({ service_type: serviceType, sort: 'recent', size: 6 })
      .then((result) => {
        if (active) setData(result)
      })
      .catch((requestError) => {
        if (active) setError(getApiMessage(requestError, 'Could not load this service.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [serviceType])

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-navy-900 p-6 text-white sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex items-start gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white/10 text-teal-200">
              <Icon className="h-6 w-6" />
            </span>
            <div>
              <h1 className="text-2xl font-bold">{meta.label}</h1>
              <p className="mt-1 max-w-2xl text-sm text-slate-300">{meta.description}</p>
            </div>
          </div>
          <Link to={`/citizen/complaints/new?service=${serviceType}`}>
            <Button>
              <Plus className="h-4 w-4" />
              Report a {meta.singular}
            </Button>
          </Link>
        </div>
      </section>

      {serviceType === 'safety' && (
        <Alert tone="warning">
          <span className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              This form is for non-emergency safety reports that need municipal follow-up.
              For an immediate emergency, contact local emergency services. Exact report
              locations are visible only to authorised Women Safety Cell staff.
            </span>
          </span>
        </Alert>
      )}

      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-navy-950">Recent {meta.label.toLowerCase()} reports</h2>
          <p className="mt-1 text-sm text-slate-600">
            {data.total} report{data.total === 1 ? '' : 's'} visible on your account.
          </p>
        </div>
        <Link
          to={`/citizen/complaints?service=${serviceType}`}
          className="text-sm font-semibold text-teal-700 hover:text-teal-800"
        >
          View all <ArrowRight className="inline h-4 w-4" />
        </Link>
      </div>

      {error && <Alert tone="error">{error}</Alert>}
      {loading ? (
        <div className="flex justify-center py-10">
          <Spinner label="Loading reports" />
        </div>
      ) : data.items.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-10 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-400">
            <Icon className="h-6 w-6" />
          </span>
          <div>
            <p className="font-bold text-navy-950">No {meta.label.toLowerCase()} reports yet</p>
            <p className="mt-1 text-sm text-slate-600">
              Submit a report and it will appear here with live AI triage and status tracking.
            </p>
          </div>
          <Link to={`/citizen/complaints/new?service=${serviceType}`}>
            <Button>
              <Plus className="h-4 w-4" />
              Report a {meta.singular}
            </Button>
          </Link>
        </Card>
      ) : (
        <div className="space-y-3">
          {data.items.map((complaint) => (
            <ComplaintCard
              key={complaint.id}
              complaint={complaint}
              to={`/citizen/complaints/${complaint.id}`}
            />
          ))}
        </div>
      )}
    </div>
  )
}
