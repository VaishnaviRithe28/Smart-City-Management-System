import { useEffect, useState } from 'react'
import {
  Bot,
  BrainCircuit,
  Eye,
  Image,
  RefreshCw,
  ScanSearch,
  Sparkles,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  Spinner,
} from '../../components/ui/index.jsx'
import { getApiMessage } from '../../services/api.js'
import { getAiStatus, listAiPredictions } from '../../services/aiService.js'
import { formatDateTime } from '../../lib/complaintMeta.jsx'

const PAGE_SIZE = 20
const PROVIDERS = [
  { value: '', label: 'All providers' },
  { value: 'rule_based', label: 'Rule based' },
  { value: 'vision', label: 'Vision' },
  { value: 'ml', label: 'ML model' },
  { value: 'llm', label: 'LLM fallback' },
]

function StatusPill({ available, label }) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold ${
        available ? 'bg-teal-50 text-teal-700' : 'bg-slate-100 text-slate-600'
      }`}
    >
      <span
        className={`h-2 w-2 rounded-full ${available ? 'bg-teal-500' : 'bg-slate-400'}`}
      />
      {label}
    </span>
  )
}

export default function AdminAiPage() {
  const [status, setStatus] = useState(null)
  const [predictions, setPredictions] = useState({ items: [], total: 0 })
  const [provider, setProvider] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    getAiStatus()
      .then((result) => {
        if (active) setStatus(result)
      })
      .catch(() => {
        if (active) setStatus(null)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    const params = { page, size: PAGE_SIZE }
    if (provider) params.provider = provider
    listAiPredictions(params)
      .then((result) => {
        if (active) setPredictions(result)
      })
      .catch((requestError) => {
        if (active) setError(getApiMessage(requestError, 'Could not load AI predictions.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [provider, page, reloadKey])

  const totalPages = Math.max(1, Math.ceil(predictions.total / PAGE_SIZE))
  const vision = status?.vision
  const llm = status?.llm

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-950">AI results</h1>
          <p className="mt-1 text-sm text-slate-600">
            Explainable complaint classification history. Rules are always available; vision and
            LLM are optional local integrations.
          </p>
        </div>
        <Button variant="secondary" onClick={() => setReloadKey((value) => value + 1)}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-center gap-2">
            <BrainCircuit className="h-5 w-5 text-teal-700" />
            <h2 className="font-bold text-navy-950">Rule classifier</h2>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Always on. Transparent keyword and taxonomy matching with a confidence score and
            explanation.
          </p>
          <StatusPill available label="Available" />
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2">
            <Eye className="h-5 w-5 text-teal-700" />
            <h2 className="font-bold text-navy-950">Computer vision</h2>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            OpenCV image-quality analysis is always available. YOLO object detection requires a
            local <code className="rounded bg-slate-100 px-1">.pt</code> model file.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <StatusPill
              available={Boolean(vision?.quality_analysis)}
              label="Quality analysis"
            />
            <StatusPill
              available={Boolean(vision?.object_detection?.available)}
              label="Object detection"
            />
          </div>
          {vision?.object_detection?.reason && (
            <p className="mt-2 text-xs text-slate-500">{vision.object_detection.reason}</p>
          )}
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-teal-700" />
            <h2 className="font-bold text-navy-950">LLM fallback</h2>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Optional. Used only when local rule confidence is below the configured threshold.
            API keys stay on the backend and are never sent to the browser.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusPill available={Boolean(llm?.available)} label="Available" />
            <Badge tone="slate">
              Provider: {llm?.provider ?? 'none'}
            </Badge>
          </div>
          {llm?.min_rule_confidence != null && (
            <p className="mt-2 text-xs text-slate-500">
              LLM is consulted when rule confidence &lt; {llm.min_rule_confidence}.
            </p>
          )}
        </Card>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <label className="block min-w-[220px]">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Provider</span>
            <select
              value={provider}
              onChange={(event) => {
                setProvider(event.target.value)
                setPage(1)
              }}
              className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              {PROVIDERS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <ScanSearch className="h-4 w-4" />
            {predictions.total} prediction{predictions.total === 1 ? '' : 's'}
            {loading && <Spinner label="Refreshing" />}
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Complaint</th>
                <th className="px-4 py-3">Prediction</th>
                <th className="px-4 py-3">Provider</th>
                <th className="px-4 py-3">Confidence</th>
                <th className="px-4 py-3">Explanation</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!loading && predictions.items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    No AI predictions recorded yet. Submit a complaint to generate one.
                  </td>
                </tr>
              ) : (
                predictions.items.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-navy-950">
                        {row.complaint_public_id ?? `Complaint #${row.complaint_id ?? '—'}`}
                      </p>
                      <p className="max-w-[240px] truncate text-xs text-slate-500">
                        {row.complaint_title ?? 'No linked complaint'}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">
                        {row.predicted_issue_type ?? row.predicted_category ?? '—'}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {row.suggested_priority && (
                          <Badge tone="amber" className="capitalize">
                            {row.suggested_priority}
                          </Badge>
                        )}
                        {row.severity != null && (
                          <Badge tone="slate">Severity {row.severity}/5</Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone="blue">{row.provider}</Badge>
                      {row.model_name && (
                        <p className="mt-1 text-xs text-slate-500">{row.model_name}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-navy-950">
                        {Math.round((row.confidence ?? 0) * 100)}%
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="max-w-[320px] text-xs text-slate-600">
                        {row.explanation ?? 'No explanation recorded.'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(row.created_at)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {predictions.total > PAGE_SIZE && (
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

      <Alert tone="info">
        <span className="inline-flex flex-wrap items-center gap-2">
          <Bot className="h-4 w-4" />
          The classifier is hybrid: deterministic rules first, optional ML/vision signals, then an
          optional LLM fallback only for low-confidence cases. It never invents data and every
          prediction is stored with its explanation.
        </span>
      </Alert>

      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Image className="h-4 w-4" />
        No API keys are stored or exposed in the frontend.
      </div>
    </div>
  )
}
