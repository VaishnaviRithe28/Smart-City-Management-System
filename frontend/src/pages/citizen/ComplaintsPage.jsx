import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ClipboardList, Plus, SearchX } from 'lucide-react'
import { Alert, Button, Card, Input, Spinner } from '../../components/ui/index.jsx'
import ComplaintCard from '../../components/complaints/ComplaintCard.jsx'
import { getApiMessage } from '../../services/api.js'
import { listComplaints } from '../../services/complaintService.js'
import {
  CITIZEN_SORT_OPTIONS,
  SERVICE_OPTIONS,
  STATUS_OPTIONS,
  serviceMeta,
} from '../../lib/complaintMeta.jsx'

const PAGE_SIZE = 10

export default function ComplaintsPage() {
  const [searchParams] = useSearchParams()
  const initialService = searchParams.get('service') ?? ''
  const initialStatus = searchParams.get('status') ?? ''

  const [filters, setFilters] = useState({
    service_type: SERVICE_OPTIONS.some((item) => item.value === initialService)
      ? initialService
      : '',
    status: STATUS_OPTIONS.some((item) => item.value === initialStatus)
      ? initialStatus
      : '',
    search: '',
    sort: 'recent',
  })
  const [page, setPage] = useState(1)
  const [data, setData] = useState({ items: [], total: 0, page: 1, size: PAGE_SIZE })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const timer = setTimeout(
      () => {
        setLoading(true)
        setError('')
        const params = { page, size: PAGE_SIZE, sort: filters.sort }
        if (filters.service_type) params.service_type = filters.service_type
        if (filters.status) params.status = [filters.status]
        if (filters.search.trim()) params.search = filters.search.trim()

        listComplaints(params)
          .then((result) => {
            if (active) setData(result)
          })
          .catch((requestError) => {
            if (active) setError(getApiMessage(requestError, 'Could not load complaints.'))
          })
          .finally(() => {
            if (active) setLoading(false)
          })
      },
      filters.search ? 350 : 0,
    )

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [filters, page])

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }))
    setPage(1)
  }

  function clearFilters() {
    setFilters({ service_type: '', status: '', search: '', sort: 'recent' })
    setPage(1)
  }

  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE))
  const hasFilters =
    filters.service_type || filters.status || filters.search.trim() || filters.sort !== 'recent'
  const newComplaintLink = filters.service_type
    ? `/citizen/complaints/new?service=${filters.service_type}`
    : '/citizen/complaints/new'

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-950">My complaints</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track every civic report from submission through resolution. All entries are
            loaded from the live database.
          </p>
        </div>
        <Link to={newComplaintLink}>
          <Button>
            <Plus className="h-4 w-4" />
            New complaint
          </Button>
        </Link>
      </div>

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            label="Search"
            placeholder="Title, reference, or address"
            value={filters.search}
            onChange={(event) => updateFilter('search', event.target.value)}
            maxLength={120}
          />
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Service</span>
            <select
              value={filters.service_type}
              onChange={(event) => updateFilter('service_type', event.target.value)}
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
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Status</span>
            <select
              value={filters.status}
              onChange={(event) => updateFilter('status', event.target.value)}
              className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="">All statuses</option>
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Sort</span>
            <select
              value={filters.sort}
              onChange={(event) => updateFilter('sort', event.target.value)}
              className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              {CITIZEN_SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {hasFilters && (
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={clearFilters}
              className="focus-ring text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              Clear filters
            </button>
          </div>
        )}
      </Card>

      <div className="flex items-center justify-between text-sm text-slate-600">
        <span>
          {data.total} complaint{data.total === 1 ? '' : 's'}
          {filters.service_type && ` in ${serviceMeta(filters.service_type).label}`}
        </span>
        {loading && <Spinner label="Refreshing" />}
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {!loading && !error && data.items.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-10 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-400">
            {hasFilters ? <SearchX className="h-6 w-6" /> : <ClipboardList className="h-6 w-6" />}
          </span>
          <div>
            <p className="font-bold text-navy-950">
              {hasFilters ? 'No complaints match these filters' : 'No complaints yet'}
            </p>
            <p className="mt-1 text-sm text-slate-600">
              {hasFilters
                ? 'Try clearing the filters or searching for a different reference.'
                : 'Submit your first civic complaint and it will appear here with a live status timeline.'}
            </p>
          </div>
          {hasFilters ? (
            <Button variant="secondary" onClick={clearFilters}>
              Clear filters
            </Button>
          ) : (
            <Link to={newComplaintLink}>
              <Button>
                <Plus className="h-4 w-4" />
                Report an issue
              </Button>
            </Link>
          )}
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

      {data.total > PAGE_SIZE && (
        <div className="flex items-center justify-between">
          <Button
            variant="secondary"
            disabled={page <= 1}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            Previous
          </Button>
          <span className="text-sm text-slate-600">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="secondary"
            disabled={page >= totalPages}
            onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  )
}
