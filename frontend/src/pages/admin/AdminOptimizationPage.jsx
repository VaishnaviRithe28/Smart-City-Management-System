import { useEffect, useState } from 'react'
import { Cpu, Loader2, Play, RefreshCw } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  Input,
  Spinner,
} from '../../components/ui/index.jsx'
import { useToast } from '../../hooks/useToast.js'
import { getApiMessage } from '../../services/api.js'
import {
  createOptimizationRun,
  listOptimizationRuns,
} from '../../services/optimizationService.js'
import { formatDateTime } from '../../lib/complaintMeta.jsx'

const DEFAULT_FORM = {
  max_complaints: 12,
  max_officers: 12,
  include_qaoa: true,
}

function statusTone(status) {
  if (status === 'completed') return 'teal'
  if (status === 'failed') return 'rose'
  if (status === 'running') return 'amber'
  return 'slate'
}

function formatMs(value) {
  if (value === null || value === undefined) return '—'
  return `${Number(value).toFixed(1)} ms`
}

function formatCost(value) {
  if (value === null || value === undefined) return '—'
  return Number(value).toFixed(2)
}

function ResultPanel({ title, result }) {
  if (!result) {
    return (
      <Card className="p-4">
        <h3 className="font-bold text-navy-950">{title}</h3>
        <p className="mt-2 text-sm text-slate-500">No result.</p>
      </Card>
    )
  }

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-navy-950">{title}</h3>
        <Badge tone={statusTone(result.status)}>{result.status}</Badge>
      </div>

      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Objective cost</dt>
          <dd className="font-semibold text-navy-950">{formatCost(result.objective_cost)}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Runtime</dt>
          <dd className="font-semibold text-navy-950">{formatMs(result.runtime_ms)}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Assignments</dt>
          <dd className="font-semibold text-navy-950">{result.assigned_count ?? 0}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Feasible</dt>
          <dd className="font-semibold text-navy-950">{result.feasible ? 'Yes' : 'No'}</dd>
        </div>
      </dl>

      {result.problem && Object.keys(result.problem).length > 0 && (
        <div className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
          {Object.entries(result.problem).map(([key, value]) => (
            <div key={key} className="flex justify-between gap-3">
              <span className="capitalize">{key.replaceAll('_', ' ')}</span>
              <span className="font-medium text-slate-800">{String(value)}</span>
            </div>
          ))}
        </div>
      )}

      {result.error && (
        <p className="mt-3 rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{result.error}</p>
      )}

      {(result.notes ?? []).length > 0 && (
        <ul className="mt-3 space-y-1 text-xs text-slate-600">
          {result.notes.map((note) => (
            <li key={note} className="flex gap-2">
              <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500" />
              {note}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function AssignmentTable({ assignments }) {
  if (!assignments?.length) {
    return <p className="text-sm text-slate-500">No assignments produced.</p>
  }

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-2">Complaint</th>
            <th className="px-3 py-2">Officer</th>
            <th className="px-3 py-2">Priority</th>
            <th className="px-3 py-2">Cost</th>
            <th className="px-3 py-2">Distance</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {assignments.map((item) => (
            <tr key={`${item.complaint_id}-${item.officer_id}`}>
              <td className="px-3 py-2">
                <p className="font-medium text-navy-950">{item.complaint_public_id}</p>
                <p className="max-w-[260px] truncate text-xs text-slate-500">{item.complaint_title}</p>
              </td>
              <td className="px-3 py-2">
                <p className="font-medium text-slate-800">{item.officer_name}</p>
                <p className="text-xs text-slate-500">{item.officer_employee_code}</p>
              </td>
              <td className="px-3 py-2 capitalize text-slate-700">{item.priority}</td>
              <td className="px-3 py-2 text-slate-700">{formatCost(item.cost)}</td>
              <td className="px-3 py-2 text-slate-700">
                {item.distance_km === null || item.distance_km === undefined
                  ? '—'
                  : `${item.distance_km} km`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function AdminOptimizationPage() {
  const toast = useToast()
  const [form, setForm] = useState(DEFAULT_FORM)
  const [runs, setRuns] = useState([])
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')

  async function loadRuns(selectId) {
    setLoading(true)
    setError('')
    try {
      const data = await listOptimizationRuns({ page: 1, size: 10 })
      setRuns(data.items)
      const next =
        data.items.find((item) => item.id === selectId) ?? data.items[0] ?? null
      setSelected(next)
    } catch (requestError) {
      setError(getApiMessage(requestError, 'Could not load optimization runs.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadRuns()
  }, [])

  async function handleRun(event) {
    event.preventDefault()
    setRunning(true)
    setError('')
    try {
      const payload = {
        max_complaints: Number(form.max_complaints),
        max_officers: Number(form.max_officers),
        include_qaoa: Boolean(form.include_qaoa),
      }
      const run = await createOptimizationRun(payload)
      toast.success(`Optimization run #${run.id} completed.`)
      await loadRuns(run.id)
    } catch (requestError) {
      const message = getApiMessage(requestError, 'Could not run optimization.')
      setError(message)
      toast.error(message)
    } finally {
      setRunning(false)
    }
  }

  const comparison = selected?.comparison

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-950">Optimization Center</h1>
          <p className="mt-1 text-sm text-slate-600">
            Compare a classical Hungarian baseline with a small bounded QAOA
            demonstration for civic officer assignment. Women Safety SOS/reports are
            excluded.
          </p>
        </div>
        <Button variant="secondary" onClick={() => loadRuns(selected?.id)} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      <Alert tone="warning">
        QAOA is experimental here. It runs only on a tiny subproblem bounded by the
        configured qubit limit and <strong>may not outperform</strong> the classical
        baseline. Use the classical result as the operational reference.
      </Alert>

      {error && <Alert tone="error">{error}</Alert>}

      <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <Cpu className="h-5 w-5 text-teal-700" />
            <h2 className="font-bold text-navy-950">Run optimization</h2>
          </div>
          <form className="space-y-4" onSubmit={handleRun}>
            <Input
              label="Max complaints"
              type="number"
              min={1}
              max={100}
              value={form.max_complaints}
              onChange={(event) =>
                setForm((current) => ({ ...current, max_complaints: event.target.value }))
              }
            />
            <Input
              label="Max officers"
              type="number"
              min={1}
              max={100}
              value={form.max_officers}
              onChange={(event) =>
                setForm((current) => ({ ...current, max_officers: event.target.value }))
              }
            />
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.include_qaoa}
                onChange={(event) =>
                  setForm((current) => ({ ...current, include_qaoa: event.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              Include QAOA comparison (small subproblem)
            </label>
            <Button type="submit" disabled={running}>
              {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              {running ? 'Running...' : 'Run optimization'}
            </Button>
          </form>

          <div className="mt-6 border-t border-slate-200 pt-4">
            <h3 className="text-sm font-semibold text-navy-950">Recent runs</h3>
            {loading ? (
              <div className="py-6"><Spinner label="Loading runs" /></div>
            ) : runs.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No runs yet.</p>
            ) : (
              <div className="mt-2 space-y-2">
                {runs.map((run) => (
                  <button
                    key={run.id}
                    type="button"
                    onClick={() => setSelected(run)}
                    className={`w-full rounded-lg border px-3 py-2 text-left text-sm transition ${
                      selected?.id === run.id
                        ? 'border-teal-300 bg-teal-50'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-navy-950">Run #{run.id}</span>
                      <Badge tone={statusTone(run.status)}>{run.status}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatDateTime(run.created_at)} · {run.algorithm}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </Card>

        <div className="space-y-6">
          {!selected ? (
            <Card className="p-8 text-center text-sm text-slate-500">
              Run an optimization to see classical and QAOA comparison results.
            </Card>
          ) : (
            <>
              <Card className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-bold text-navy-950">Run #{selected.id} comparison</h2>
                  <Badge tone={statusTone(selected.status)}>{selected.status}</Badge>
                </div>
                <p className="mt-2 text-sm text-slate-700">
                  {comparison?.summary || 'No comparison summary available.'}
                </p>
                <div className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-xs uppercase tracking-wide text-slate-500">Winner</p>
                    <p className="font-semibold capitalize text-navy-950">{comparison?.winner ?? '—'}</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-xs uppercase tracking-wide text-slate-500">Same assignments</p>
                    <p className="font-semibold text-navy-950">{comparison?.same_assignment_count ?? '—'}</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-xs uppercase tracking-wide text-slate-500">Problem size</p>
                    <p className="font-semibold text-navy-950">{selected.problem_size}</p>
                  </div>
                </div>
              </Card>

              <div className="grid gap-6 lg:grid-cols-2">
                <ResultPanel title="Classical baseline" result={selected.classical_result} />
                <ResultPanel title="QAOA demonstration" result={selected.qaoa_result} />
              </div>

              <Card className="p-5">
                <h3 className="font-bold text-navy-950">Classical assignments</h3>
                <div className="mt-3">
                  <AssignmentTable assignments={selected.classical_result?.assignments} />
                </div>
              </Card>

              {selected.qaoa_result?.assignments?.length > 0 && (
                <Card className="p-5">
                  <h3 className="font-bold text-navy-950">QAOA subproblem assignments</h3>
                  <div className="mt-3">
                    <AssignmentTable assignments={selected.qaoa_result.assignments} />
                  </div>
                </Card>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
