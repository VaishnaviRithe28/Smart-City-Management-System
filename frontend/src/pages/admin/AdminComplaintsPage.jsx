import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertTriangle, ClipboardList, SearchX } from 'lucide-react'
import { Alert, Button, Card, Input, Spinner } from '../../components/ui/index.jsx'
import ComplaintCard from '../../components/complaints/ComplaintCard.jsx'
import { getApiMessage } from '../../services/api.js'
import { listComplaints } from '../../services/complaintService.js'
import { listDepartments } from '../../services/officerService.js'
import {
  CITIZEN_SORT_OPTIONS,
  PRIORITY_OPTIONS,
  SERVICE_OPTIONS,
  STATUS_OPTIONS,
} from '../../lib/complaintMeta.jsx'

const PAGE_SIZE = 10

export default function AdminComplaintsPage() {
  const [searchParams] = useSearchParams()
  const initialStatus = searchParams.get('status') ?? ''
  const initialPriority = searchParams.get('priority') ?? ''
  const initialOverdue = searchParams.get('overdue') === '1'

  const [filters, setFilters] = useState({
    search: '',
    service_type: '',
    status: STATUS_OPTIONS.some((option) => option.value === initialStatus)
      ? initialStatus
      : '',
    priority: PRIORITY_OPTIONS.some((option) => option.value === initialPriority)
      ? initialPriority
      : '',
    department_id: '',
    overdue: initialOverdue,
    sort: 'priority',
  })
  const [departments, setDepartments] = useState([])
  const [page, setPage] = useState(1)
  const [data, setData] = useState({ items: [], total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    listDepartments()
      .then((rows) => {
        if (active) setDepartments(rows)
      })
      .catch(() => {
        if (active) setDepartments([])
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    const timer = setTimeout(
      () => {
        setLoading(true)
        setError('')
        const params = { page, size: PAGE_SIZE, sort: filters.sort }
        if (filters.search.trim()) params.search = filters.search.trim()
        if (filters.service_type) params.service_type = filters.service_type
        if (filters.status) params.status = [filters.status]
        if (filters.priority) params.priority = filters.priority
        if (filters.department_id) params.department_id = Number(filters.department_id)
        if (filters.overdue) params.overdue = true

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
    setFilters({
      search: '',
      service_type: '',
      status: '',
      priority: '',
      department_id: '',
      overdue: false,
      sort: 'priority',
    })
    setPage(1)
  }

  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE))
  const hasFilters =
    filters.search.trim() ||
    filters.service_type ||
    filters.status ||
    filters.priority ||
    filters.department_id ||
    filters.overdue ||
    filters.sort !== 'priority'

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-950">Complaint management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Every complaint across all modules, with assignment and SLA visibility.
          </p>
        </div>
        <Link to="/admin/complaints">
          <Button variant="secondary">
            <ClipboardList className="h-4 w-4" />
            Refresh workspace
          </Button>
        </Link>
      </div>

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            label="Search"
            placeholder="Reference, title, description, address"
            value={filters.search}
            onChange={(event) => updateFilter('search', event.target.value)}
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
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Priority</span>
            <select
              value={filters.priority}
              onChange={(event) => updateFilter('priority', event.target.value)}
              className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="">All priorities</option>
              {PRIORITY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Department</span>
            <select
              value={filters.department_id}
              onChange={(event) => updateFilter('department_id', event.target.value)}
              className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="">All departments</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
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
          <label className="flex items-center gap-2 self-end pb-2.5 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={filters.overdue}
              onChange={(event) => updateFilter('overdue', event.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            Overdue only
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
        <span>{data.total} complaint{data.total === 1 ? '' : 's'}</span>
        {loading && <Spinner label="Refreshing" />}
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {!loading && !error && data.items.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-10 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-400">
            {hasFilters ? <SearchX className="h-6 w-6" /> : <AlertTriangle className="h-6 w-6" />}
          </span>
          <div>
            <p className="font-bold text-navy-950">
              {hasFilters ? 'No complaints match these filters' : 'No complaints in the system'}
            </p>
            <p className="mt-1 text-sm text-slate-600">
              {hasFilters
                ? 'Try widening the filters.'
                : 'Citizen submissions will appear here as soon as they are triaged.'}
            </p>
          </div>
          {hasFilters && (
            <Button variant="secondary" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </Card>
      ) : (
        <div className="space-y-3">
          {data.items.map((complaint) => (
            <ComplaintCard
              key={complaint.id}
              complaint={complaint}
              to={`/admin/complaints/${complaint.id}`}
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
