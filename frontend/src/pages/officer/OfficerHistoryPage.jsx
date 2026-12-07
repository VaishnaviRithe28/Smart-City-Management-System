import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, ClipboardCheck, Clock, RefreshCw, Search } from 'lucide-react'
import { Alert, Card, Spinner } from '../../components/ui/index.jsx'
import ComplaintCard from '../../components/complaints/ComplaintCard.jsx'
import { getApiMessage } from '../../services/api.js'
import { listMyComplaints } from '../../services/complaintService.js'
import { SERVICE_OPTIONS } from '../../lib/complaintMeta.jsx'

function averageHours(items) {
  const durations = items
    .filter((item) => item.resolved_at)
    .map((item) => new Date(item.resolved_at).getTime() - new Date(item.created_at).getTime())
    .filter((value) => Number.isFinite(value) && value > 0)
  if (durations.length === 0) return null
  const avgMs = durations.reduce((sum, value) => sum + value, 0) / durations.length
  return Math.round((avgMs / 3600000) * 10) / 10
}

export default function OfficerHistoryPage() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [search, setSearch] = useState('')
  const [service, setService] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    listMyComplaints({ page: 1, size: 100, status: ['resolved', 'closed'] })
      .then((result) => {
        if (active) setItems(result.items ?? [])
      })
      .catch((requestError) => {
        if (active) setError(getApiMessage(requestError, 'Could not load task history.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadKey])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return items.filter((item) => {
      if (service && item.service_type !== service) return false
      if (!term) return true
      return [item.public_id, item.title, item.description, item.address]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term))
    })
  }, [items, search, service])

  const closed = items.filter((item) => item.status === 'closed').length
  const resolved = items.filter((item) => item.status === 'resolved').length
  const avg = averageHours(items)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-950">Task history</h1>
          <p className="mt-1 text-sm text-slate-600">
            Closed and resolved complaints assigned to you. Use this to review your completed
            work and resolution times.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setReloadKey((value) => value + 1)}
          className="focus-ring inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <section className="grid gap-4 sm:grid-cols-3">
        <Card className="flex items-center gap-4 p-5">
          <span className="grid h-11 w-11 place-items-center rounded-lg bg-teal-50 text-teal-700">
            <ClipboardCheck className="h-5 w-5" />
          </span>
          <div>
            <p className="text-2xl font-bold text-navy-950">{items.length}</p>
            <p className="text-sm text-slate-600">Completed tasks</p>
          </div>
        </Card>
        <Card className="flex items-center gap-4 p-5">
          <span className="grid h-11 w-11 place-items-center rounded-lg bg-blue-50 text-blue-700">
            <CheckCircle2 className="h-5 w-5" />
          </span>
          <div>
            <p className="text-2xl font-bold text-navy-950">
              {closed} / {resolved}
            </p>
            <p className="text-sm text-slate-600">Closed / resolved</p>
          </div>
        </Card>
        <Card className="flex items-center gap-4 p-5">
          <span className="grid h-11 w-11 place-items-center rounded-lg bg-amber-50 text-amber-700">
            <Clock className="h-5 w-5" />
          </span>
          <div>
            <p className="text-2xl font-bold text-navy-950">{avg == null ? '—' : `${avg} h`}</p>
            <p className="text-sm text-slate-600">Average time to resolve</p>
          </div>
        </Card>
      </section>

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Search</span>
            <span className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Reference, title, address"
                className="focus-ring w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm"
              />
            </span>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Service</span>
            <select
              value={service}
              onChange={(event) => setService(event.target.value)}
              className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="">All services</option>
              {SERVICE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="mt-3 text-sm text-slate-600">
          {filtered.length} of {items.length} completed task{items.length === 1 ? '' : 's'}
        </p>
      </Card>

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner label="Loading task history" />
        </div>
      ) : filtered.length === 0 ? (
        <Card className="p-10 text-center text-slate-500">
          {items.length === 0
            ? 'You have no resolved or closed tasks yet.'
            : 'No completed tasks match this search.'}
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((complaint) => (
            <ComplaintCard
              key={complaint.id}
              complaint={complaint}
              to={`/officer/tasks/${complaint.id}`}
            />
          ))}
        </div>
      )}
    </div>
  )
}
