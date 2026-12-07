import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Bot,
  Building2,
  CalendarClock,
  ClipboardList,
  MapPin,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { Alert, Card, Spinner } from '../../components/ui/index.jsx'
import AuthImage from '../../components/complaints/AuthImage.jsx'
import ComplaintTimeline from '../../components/complaints/ComplaintTimeline.jsx'
import { PriorityBadge, StatusBadge } from '../../components/complaints/ComplaintBadges.jsx'
import { getApiMessage } from '../../services/api.js'
import { getComplaint } from '../../services/complaintService.js'
import {
  formatDateTime,
  serviceMeta,
  slaLabel,
  timeAgo,
} from '../../lib/complaintMeta.jsx'

function DetailRow({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-navy-950">{children ?? '—'}</dd>
    </div>
  )
}

export default function ComplaintDetailPage() {
  const { complaintId } = useParams()
  const navigate = useNavigate()
  const [complaint, setComplaint] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    getComplaint(complaintId)
      .then((data) => {
        if (active) setComplaint(data)
      })
      .catch((requestError) => {
        if (!active) return
        const message = getApiMessage(requestError, 'Could not load this complaint.')
        setError(message)
        if (requestError?.response?.status === 403 || requestError?.response?.status === 404) {
          setComplaint(null)
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [complaintId])

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner label="Loading complaint" />
      </div>
    )
  }

  if (error || !complaint) {
    return (
      <div className="space-y-4">
        <Link
          to="/citizen/complaints"
          className="focus-ring inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-teal-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to complaints
        </Link>
        <Alert tone="error">{error || 'Complaint not found.'}</Alert>
      </div>
    )
  }

  const service = serviceMeta(complaint.service_type)
  const Icon = service.icon
  const prediction = complaint.ai_prediction

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="focus-ring inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-teal-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        <Link
          to="/citizen/complaints"
          className="text-sm font-semibold text-teal-700 hover:text-teal-800"
        >
          All complaints
        </Link>
      </div>

      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start gap-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700">
            <Icon className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={complaint.status} />
              <PriorityBadge priority={complaint.priority} />
              <span className="text-xs font-semibold text-slate-500">
                {complaint.public_id}
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-bold text-navy-950">{complaint.title}</h1>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-4 w-4 text-slate-400" />
                {complaint.address || 'No address provided'}
              </span>
              <span className="inline-flex items-center gap-1">
                <CalendarClock className="h-4 w-4 text-slate-400" />
                {slaLabel(complaint)}
              </span>
              <span>Submitted {timeAgo(complaint.created_at)}</span>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Card className="p-5 sm:p-6">
            <h2 className="text-lg font-bold text-navy-950">Description</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-700">
              {complaint.description}
            </p>
          </Card>

          {complaint.images?.length > 0 && (
            <Card className="p-5 sm:p-6">
              <h2 className="text-lg font-bold text-navy-950">
                Photographs ({complaint.images.length})
              </h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {complaint.images.map((image) => (
                  <figure key={image.id} className="overflow-hidden rounded-lg border border-slate-200">
                    <AuthImage
                      complaintId={complaint.id}
                      image={image}
                      className="h-48 w-full object-cover"
                      placeholderClassName="h-48 w-full"
                    />
                    <figcaption className="truncate bg-slate-50 px-3 py-2 text-xs text-slate-500">
                      {image.kind === 'evidence' ? 'Completion evidence · ' : ''}
                      {image.original_name}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </Card>
          )}

          <Card className="p-5 sm:p-6">
            <h2 className="text-lg font-bold text-navy-950">Status timeline</h2>
            <p className="mt-1 text-sm text-slate-500">
              Every workflow transition recorded by the shared complaint service.
            </p>
            <div className="mt-4">
              <ComplaintTimeline history={complaint.status_history} />
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-navy-950">
              <ClipboardList className="h-4 w-4 text-teal-600" />
              Reference details
            </h2>
            <dl className="mt-2 divide-y divide-slate-100">
              <DetailRow label="Reference">{complaint.public_id}</DetailRow>
              <DetailRow label="Service">{service.label}</DetailRow>
              <DetailRow label="Category">
                {complaint.category?.name || complaint.issue_type || 'Auto-detected'}
              </DetailRow>
              <DetailRow label="Department">
                <span className="inline-flex items-center gap-1">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" />
                  {complaint.department_name || 'Not assigned'}
                </span>
              </DetailRow>
              <DetailRow label="Officer">
                <span className="inline-flex items-center gap-1">
                  <UserRound className="h-3.5 w-3.5 text-slate-400" />
                  {complaint.assigned_officer?.full_name || 'Awaiting assignment'}
                </span>
              </DetailRow>
              <DetailRow label="Priority score">{complaint.priority_score}/100</DetailRow>
              <DetailRow label="Severity">{complaint.severity}/5</DetailRow>
              <DetailRow label="SLA deadline">{formatDateTime(complaint.sla_deadline)}</DetailRow>
              <DetailRow label="Created">{formatDateTime(complaint.created_at)}</DetailRow>
              {complaint.resolved_at && (
                <DetailRow label="Resolved">{formatDateTime(complaint.resolved_at)}</DetailRow>
              )}
              {complaint.closed_at && (
                <DetailRow label="Closed">{formatDateTime(complaint.closed_at)}</DetailRow>
              )}
            </dl>
          </Card>

          {prediction && (
            <Card className="p-5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-navy-950">
                <Bot className="h-4 w-4 text-teal-600" />
                AI triage result
              </h2>
              <dl className="mt-2 divide-y divide-slate-100">
                <DetailRow label="Predicted category">
                  {prediction.predicted_category}
                </DetailRow>
                <DetailRow label="Suggested priority">
                  {prediction.suggested_priority}
                </DetailRow>
                <DetailRow label="Severity">{prediction.severity}/5</DetailRow>
                <DetailRow label="Confidence">
                  {Math.round((prediction.confidence ?? 0) * 100)}%
                </DetailRow>
                <DetailRow label="Model">
                  {prediction.provider} · {prediction.model_name}
                </DetailRow>
              </dl>
              {prediction.explanation && (
                <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-600">
                  {prediction.explanation}
                </p>
              )}
            </Card>
          )}

          {complaint.resolution_notes && (
            <Card className="border-teal-200 bg-teal-50 p-5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-teal-900">
                <ShieldCheck className="h-4 w-4" />
                Resolution notes
              </h2>
              <p className="mt-2 text-sm text-teal-900">{complaint.resolution_notes}</p>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
