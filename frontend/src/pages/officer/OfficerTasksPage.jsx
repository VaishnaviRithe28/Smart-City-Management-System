import { useEffect, useState } from 'react'
import { ClipboardList, SearchX } from 'lucide-react'
import { Alert, Button, Card, Input, Spinner } from '../../components/ui/index.jsx'
import ComplaintCard from '../../components/complaints/ComplaintCard.jsx'
import { getApiMessage } from '../../services/api.js'
import { listComplaints } from '../../services/complaintService.js'

const PAGE_SIZE = 10

const STATUS_FILTERS = [
  { value: '', label: 'All tasks' },
  { value: 'assigned', label: 'Awaiting response' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'verification_pending', label: 'Verification pending' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
]

export default function OfficerTasksPage() {
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('sla')
  const [page, setPage] = useState(1)
  const [data, setData] = useState({ items: [], total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const timer = setTimeout(
      () => {
        setLoading(true)
        setError('')
        const params = { page, size: PAGE_SIZE, sort }
        if (status) params.status = [status]
        if (search.trim()) params.search = search.trim()

        listComplaints(params)
          .then((result) => {
            if (active) setData(result)
          })
          .catch((requestError) => {
            if (active) setError(getApiMessage(requestError, 'Could not load your tasks.'))
          })
          .finally(() => {
            if (active) setLoading(false)
          })
      },
      search ? 350 : 0,
    )
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [status, search, sort, page])

  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-950">Assigned tasks</h1>
        <p className="mt-1 text-sm text-slate-600">
          Only complaints assigned directly to you are shown here.
        </p>
      </div>

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            label="Search"
            placeholder="Reference, title, or address"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
          />
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Status</span>
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value)
                setPage(1)
              }}
              className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              {STATUS_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Sort</span>
            <select
              value={sort}
              onChange={(event) => {
                setSort(event.target.value)
                setPage(1)
              }}
              className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="sla">SLA deadline</option>
              <option value="priority">Highest priority</option>
              <option value="recent">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </label>
        </div>
      </Card>

      <div className="flex items-center justify-between text-sm text-slate-600">
        <span>{data.total} task{data.total === 1 ? '' : 's'}</span>
        {loading && <Spinner label="Refreshing" />}
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {!loading && !error && data.items.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-10 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-400">
            {status || search ? <SearchX className="h-6 w-6" /> : <ClipboardList className="h-6 w-6" />}
          </span>
          <div>
            <p className="font-bold text-navy-950">
              {status || search ? 'No tasks match these filters' : 'No tasks assigned yet'}
            </p>
            <p className="mt-1 text-sm text-slate-600">
              Administrators assign complaints from the command center. New assignments
              also appear in your notifications.
            </p>
          </div>
          {(status || search) && (
            <Button
              variant="secondary"
              onClick={() => {
                setStatus('')
                setSearch('')
              }}
            >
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
              to={`/officer/tasks/${complaint.id}`}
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
