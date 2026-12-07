import SatelliteComplaintMap from '../../components/complaints/SatelliteComplaintMap.jsx'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Bot,
  Building2,
  CalendarClock,
  ClipboardList,
  Loader2,
  MapPin,
  Send,
  ShieldCheck,
  UserRound,
  UserRoundCheck,
} from 'lucide-react'
import {
  Alert,
  Button,
  Card,
  Spinner,
  Textarea,
} from '../../components/ui/index.jsx'
import AuthImage from '../../components/complaints/AuthImage.jsx'
import ComplaintTimeline from '../../components/complaints/ComplaintTimeline.jsx'
import { PriorityBadge, StatusBadge } from '../../components/complaints/ComplaintBadges.jsx'
import { getApiMessage } from '../../services/api.js'
import {
  assignComplaint,
  getComplaint,
  updateComplaintStatus,
} from '../../services/complaintService.js'
import { listDepartments, listOfficers } from '../../services/officerService.js'
import {
  formatDateTime,
  serviceMeta,
  slaLabel,
  statusMeta,
  timeAgo,
} from '../../lib/complaintMeta.jsx'
import { useToast } from '../../hooks/useToast.js'

// Mirrors the backend STATUS_TRANSITIONS map. Assignment is handled through the
// dedicated assign endpoint, so it is intentionally excluded from this list.
const STATUS_TRANSITIONS = {
  submitted: ['ai_processing', 'pending_assignment'],
  ai_processing: ['pending_assignment'],
  pending_assignment: ['rejected', 'escalated'],
  assigned: ['pending_assignment', 'escalated'],
  accepted: ['in_progress', 'rejected', 'escalated'],
  in_progress: ['verification_pending', 'resolved', 'escalated'],
  verification_pending: ['resolved', 'closed', 'in_progress', 'escalated'],
  resolved: ['closed', 'verification_pending', 'escalated'],
  escalated: ['pending_assignment', 'in_progress', 'verification_pending', 'closed'],
  rejected: ['pending_assignment', 'closed'],
  closed: [],
}

function DetailRow({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-navy-950">{children ?? '—'}</dd>
    </div>
  )
}

export default function AdminComplaintDetailPage() {
  const { complaintId } = useParams()
  const navigate = useNavigate()
  const toast = useToast()

  const [complaint, setComplaint] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [departments, setDepartments] = useState([])
  const [officers, setOfficers] = useState([])
  const [officerLoading, setOfficerLoading] = useState(false)
  const [departmentFilter, setDepartmentFilter] = useState('')
  const [officerId, setOfficerId] = useState('')
  const [assignNote, setAssignNote] = useState('')
  const [assigning, setAssigning] = useState(false)
  const [assignError, setAssignError] = useState('')

  const [targetStatus, setTargetStatus] = useState('')
  const [statusNote, setStatusNote] = useState('')
  const [updatingStatus, setUpdatingStatus] = useState(false)
  const [statusError, setStatusError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await getComplaint(complaintId)
      setComplaint(data)
      setDepartmentFilter(data.department_id ? String(data.department_id) : '')
    } catch (requestError) {
      setError(getApiMessage(requestError, 'Could not load this complaint.'))
    } finally {
      setLoading(false)
    }
  }, [complaintId])

  useEffect(() => {
    load()
  }, [load])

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
    setOfficerLoading(true)
    const params = {}
    if (departmentFilter) params.department_id = Number(departmentFilter)
    listOfficers(params)
      .then((result) => {
        if (!active) return
        setOfficers(result.items ?? [])
        setOfficerId((current) => {
          const stillThere = (result.items ?? []).some(
            (officer) => String(officer.id) === current,
          )
          return stillThere ? current : ''
        })
      })
      .catch(() => {
        if (active) setOfficers([])
      })
      .finally(() => {
        if (active) setOfficerLoading(false)
      })
    return () => {
      active = false
    }
  }, [departmentFilter])

  const allowedStatuses = useMemo(() => {
    if (!complaint) return []
    return STATUS_TRANSITIONS[complaint.status] ?? []
  }, [complaint])

  async function handleAssign(event) {
    event.preventDefault()
    setAssignError('')
    if (!officerId) {
      setAssignError('Select an officer to assign this complaint to.')
      return
    }
    setAssigning(true)
    try {
      const updated = await assignComplaint(
        complaint.id,
        officerId,
        assignNote.trim() || undefined,
      )
      setComplaint(updated)
      setAssignNote('')
      toast.success('Complaint assigned and the officer notified.')
    } catch (requestError) {
      const message = getApiMessage(requestError, 'Could not assign the complaint.')
      setAssignError(message)
      toast.error(message)
    } finally {
      setAssigning(false)
    }
  }

  async function handleStatusUpdate(event) {
    event.preventDefault()
    setStatusError('')
    if (!targetStatus) {
      setStatusError('Select a target status.')
      return
    }
    if (targetStatus === 'rejected' && !statusNote.trim()) {
      setStatusError('A reason is required when rejecting a complaint.')
      return
    }
    setUpdatingStatus(true)
    try {
      const updated = await updateComplaintStatus(
        complaint.id,
        targetStatus,
        statusNote.trim() || undefined,
      )
      setComplaint(updated)
      setTargetStatus('')
      setStatusNote('')
      toast.success(`Status moved to ${statusMeta(updated.status).label.toLowerCase()}.`)
    } catch (requestError) {
      const message = getApiMessage(requestError, 'Could not update the status.')
      setStatusError(message)
      toast.error(message)
    } finally {
      setUpdatingStatus(false)
    }
  }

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
          to="/admin/complaints"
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
  const isClosed = complaint.status === 'closed'
  const selectedOfficer = officers.find((officer) => String(officer.id) === officerId)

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
          to="/admin/complaints"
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
              <span className="inline-flex items-center gap-1">
                <UserRound className="h-4 w-4 text-slate-400" />
                {complaint.citizen_name || 'Citizen'}
              </span>
              <span>Submitted {timeAgo(complaint.created_at)}</span>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <Card className="p-5 sm:p-6">
            <h2 className="text-lg font-bold text-navy-950">Citizen description</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-700">
              {complaint.description}
            </p>
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="mb-3">
              <h2 className="text-lg font-bold text-navy-950">
                Satellite Location Inspection
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Inspect the reported complaint location using the latest
                available satellite imagery.
              </p>
            </div>

            <SatelliteComplaintMap
              latitude={complaint.latitude}
              longitude={complaint.longitude}
            />
          </Card>


          {complaint.images?.length > 0 && (
            <Card className="p-5 sm:p-6">
              <h2 className="text-lg font-bold text-navy-950">Photographs</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {complaint.images.map((image) => (
                  <figure
                    key={image.id}
                    className="overflow-hidden rounded-lg border border-slate-200"
                  >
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
              <UserRoundCheck className="h-4 w-4 text-teal-600" />
              Assignment
            </h2>
            {isClosed ? (
              <p className="mt-2 text-sm text-slate-600">
                This complaint is closed and can no longer be assigned.
              </p>
            ) : (
              <form onSubmit={handleAssign} className="mt-3 space-y-3">
                <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  Currently assigned to{' '}
                  <span className="font-semibold text-navy-950">
                    {complaint.assigned_officer?.full_name || 'no officer'}
                  </span>
                  {complaint.department_name && ` · ${complaint.department_name}`}
                </div>

                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-700">
                    Filter by department
                  </span>
                  <select
                    value={departmentFilter}
                    onChange={(event) => setDepartmentFilter(event.target.value)}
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
                  <span className="mb-1.5 block text-sm font-medium text-slate-700">
                    Officer
                  </span>
                  <select
                    value={officerId}
                    onChange={(event) => setOfficerId(event.target.value)}
                    disabled={officerLoading || officers.length === 0}
                    className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm disabled:bg-slate-50 disabled:text-slate-400"
                  >
                    <option value="">
                      {officerLoading
                        ? 'Loading officers…'
                        : officers.length === 0
                          ? 'No officers available'
                          : 'Select an officer'}
                    </option>
                    {officers.map((officer) => (
                      <option key={officer.id} value={officer.id}>
                        {officer.full_name} · {officer.department_name} ·{' '}
                        {officer.is_available ? 'available' : 'unavailable'} ·{' '}
                        {officer.active_assignments}/{officer.max_active_assignments}
                      </option>
                    ))}
                  </select>
                </label>

                {selectedOfficer && (
                  <p className="text-xs text-slate-500">
                    {selectedOfficer.employee_code} · {selectedOfficer.email} ·{' '}
                    {selectedOfficer.active_assignments} active task
                    {selectedOfficer.active_assignments === 1 ? '' : 's'}
                  </p>
                )}

                <Textarea
                  label="Assignment note (optional)"
                  rows={2}
                  value={assignNote}
                  onChange={(event) => setAssignNote(event.target.value)}
                  placeholder="Any instructions for the officer."
                />

                {assignError && (
                  <p className="text-sm font-medium text-rose-600">{assignError}</p>
                )}

                <Button type="submit" disabled={assigning || !officerId} className="w-full">
                  {assigning ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  Assign complaint
                </Button>
              </form>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-navy-950">
              <ClipboardList className="h-4 w-4 text-teal-600" />
              Workflow status
            </h2>
            {allowedStatuses.length === 0 ? (
              <p className="mt-2 text-sm text-slate-600">
                No further status changes are available from{' '}
                <span className="font-semibold">
                  {statusMeta(complaint.status).label}
                </span>
                .
              </p>
            ) : (
              <form onSubmit={handleStatusUpdate} className="mt-3 space-y-3">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-700">
                    Move to
                  </span>
                  <select
                    value={targetStatus}
                    onChange={(event) => setTargetStatus(event.target.value)}
                    className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="">Select a status</option>
                    {allowedStatuses.map((status) => (
                      <option key={status} value={status}>
                        {statusMeta(status).label}
                      </option>
                    ))}
                  </select>
                </label>

                <Textarea
                  label={
                    targetStatus === 'rejected'
                      ? 'Rejection reason (required)'
                      : 'Note (optional)'
                  }
                  rows={2}
                  value={statusNote}
                  onChange={(event) => setStatusNote(event.target.value)}
                  placeholder={
                    targetStatus === 'resolved'
                      ? 'Summarise the resolution for the citizen.'
                      : 'Add context for the status change.'
                  }
                />

                {statusError && (
                  <p className="text-sm font-medium text-rose-600">{statusError}</p>
                )}

                <Button
                  type="submit"
                  variant="dark"
                  disabled={updatingStatus || !targetStatus}
                  className="w-full"
                >
                  {updatingStatus ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )}
                  Apply status change
                </Button>
              </form>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-bold text-navy-950">Reference details</h2>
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
              <DetailRow label="SLA deadline">
                {formatDateTime(complaint.sla_deadline)}
              </DetailRow>
              <DetailRow label="Created">{formatDateTime(complaint.created_at)}</DetailRow>
              {complaint.resolved_at && (
                <DetailRow label="Resolved">
                  {formatDateTime(complaint.resolved_at)}
                </DetailRow>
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
        </div>
      </div>
    </div>
  )
}
