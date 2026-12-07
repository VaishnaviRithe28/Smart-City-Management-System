import { useEffect, useState } from 'react'
import { ClipboardList, RefreshCw, Search } from 'lucide-react'
import { Alert, Badge, Button, Card, Input, Spinner } from '../../components/ui/index.jsx'
import { getApiMessage } from '../../services/api.js'
import { listAuditLogs } from '../../services/auditService.js'
import { formatDateTime } from '../../lib/complaintMeta.jsx'

const PAGE_SIZE = 20

export default function AdminAuditPage() {
  const [filters, setFilters] = useState({ action: '', entity_type: '' })
  const [page, setPage] = useState(1)
  const [data, setData] = useState({ items: [], total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    const timer = setTimeout(
      () => {
        setLoading(true)
        setError('')
        const params = { page, size: PAGE_SIZE }
        if (filters.action.trim()) params.action = filters.action.trim()
        if (filters.entity_type.trim()) params.entity_type = filters.entity_type.trim()
        listAuditLogs(params)
          .then((result) => {
            if (active) setData(result)
          })
          .catch((requestError) => {
            if (active) setError(getApiMessage(requestError, 'Could not load audit logs.'))
          })
          .finally(() => {
            if (active) setLoading(false)
          })
      },
      filters.action || filters.entity_type ? 300 : 0,
    )
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [filters, page, reloadKey])

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }))
    setPage(1)
  }

  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-950">Audit logs</h1>
          <p className="mt-1 text-sm text-slate-600">
            Immutable record of sensitive actions across complaints, assets, departments,
            officers, and optimization runs.
          </p>
        </div>
        <Button variant="secondary" onClick={() => setReloadKey((value) => value + 1)}>
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Action</span>
            <span className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={filters.action}
                onChange={(event) => updateFilter('action', event.target.value)}
                placeholder="For example complaint.assign or optimization.run"
                className="focus-ring w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm"
              />
            </span>
          </label>
          <Input
            label="Entity type"
            placeholder="complaint, department, officer, optimization_run"
            value={filters.entity_type}
            onChange={(event) => updateFilter('entity_type', event.target.value)}
          />
        </div>
        <div className="mt-3 flex items-center justify-between text-sm text-slate-600">
          <span className="inline-flex items-center gap-2">
            <ClipboardList className="h-4 w-4" />
            {data.total} entr{data.total === 1 ? 'y' : 'ies'}
          </span>
          {loading && <Spinner label="Refreshing" />}
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">When</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!loading && data.items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                    No audit entries match these filters.
                  </td>
                </tr>
              ) : (
                data.items.map((entry) => (
                  <tr key={entry.id} className="align-top hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(entry.created_at)}
                      <p className="mt-0.5 text-slate-400">#{entry.id}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-navy-950">
                        {entry.actor_name ?? 'System'}
                      </p>
                      <p className="text-xs text-slate-500">
                        {entry.actor_user_id ? `User #${entry.actor_user_id}` : 'Automated'}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone="blue">{entry.action}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium capitalize text-slate-700">
                        {entry.entity_type.replaceAll('_', ' ')}
                      </p>
                      {entry.entity_id && (
                        <p className="text-xs text-slate-500">#{entry.entity_id}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {entry.details && Object.keys(entry.details).length > 0 ? (
                        <details className="max-w-[320px]">
                          <summary className="cursor-pointer text-xs font-semibold text-teal-700">
                            View details
                          </summary>
                          <pre className="mt-1 overflow-x-auto rounded bg-slate-50 p-2 text-xs text-slate-600">
                            {JSON.stringify(entry.details, null, 2)}
                          </pre>
                        </details>
                      ) : (
                        <span className="text-xs text-slate-400">No extra details</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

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
