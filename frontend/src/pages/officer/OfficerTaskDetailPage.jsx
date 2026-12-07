import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  ImageUp,
  Loader2,
  MapPin,
  PlayCircle,
  Upload,
  UserRound,
  XCircle,
} from 'lucide-react'
import {
  Alert,
  Button,
  Card,
  FieldError,
  Spinner,
  Textarea,
} from '../../components/ui/index.jsx'
import AuthImage from '../../components/complaints/AuthImage.jsx'
import ComplaintTimeline from '../../components/complaints/ComplaintTimeline.jsx'
import { PriorityBadge, StatusBadge } from '../../components/complaints/ComplaintBadges.jsx'
import { getApiMessage } from '../../services/api.js'
import {
  getComplaint,
  respondToAssignment,
  updateComplaintStatus,
  uploadEvidence,
} from '../../services/complaintService.js'
import {
  formatDateTime,
  serviceMeta,
  slaLabel,
} from '../../lib/complaintMeta.jsx'
import { useToast } from '../../hooks/useToast.js'

function DetailRow({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-navy-950">{children ?? '—'}</dd>
    </div>
  )
}

export default function OfficerTaskDetailPage() {
  const { complaintId } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const fileInputRef = useRef(null)
  const [complaint, setComplaint] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [showReject, setShowReject] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [actionError, setActionError] = useState('')
  const [evidenceFile, setEvidenceFile] = useState(null)
  const [evidenceDescription, setEvidenceDescription] = useState('')
  const [evidenceError, setEvidenceError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await getComplaint(complaintId)
      setComplaint(data)
    } catch (requestError) {
      setError(getApiMessage(requestError, 'Could not load this task.'))
    } finally {
      setLoading(false)
    }
  }, [complaintId])

  useEffect(() => {
    load()
  }, [load])

  async function runAction(task, successMessage) {
    setBusy(true)
    setActionError('')
    try {
      const updated = await task()
      setComplaint(updated)
      toast.success(successMessage)
      setShowReject(false)
      setRejectReason('')
    } catch (requestError) {
      const message = getApiMessage(requestError, 'Could not update the task.')
      setActionError(message)
      toast.error(message)
    } finally {
      setBusy(false)
    }
  }

  function handleAccept() {
    runAction(
      () => respondToAssignment(complaint.id, true),
      'Assignment accepted.',
    )
  }

  function handleReject() {
    if (!rejectReason.trim()) {
      setActionError('A rejection reason is required.')
      return
    }
    runAction(
      () => respondToAssignment(complaint.id, false, rejectReason.trim()),
      'Assignment returned to the administrator.',
    )
  }

  function handleStartWork() {
    runAction(
      () => updateComplaintStatus(complaint.id, 'in_progress', 'Work started by officer.'),
      'Task moved to in progress.',
    )
  }

  async function handleEvidence(event) {
    event.preventDefault()
    setEvidenceError('')
    if (!evidenceFile) {
      setEvidenceError('Attach a completion photograph.')
      return
    }
    const formData = new FormData()
    formData.append('file', evidenceFile)
    if (evidenceDescription.trim()) {
      formData.append('description', evidenceDescription.trim())
    }
    setBusy(true)
    try {
      const updated = await uploadEvidence(
        complaint.id,
        evidenceFile,
        evidenceDescription.trim() || undefined,
      )
      setComplaint(updated)
      setEvidenceFile(null)
      setEvidenceDescription('')
      if (fileInputRef.current) fileInputRef.current.value = ''
      toast.success('Evidence uploaded. Awaiting administrator verification.')
    } catch (requestError) {
      const message = getApiMessage(requestError, 'Could not upload evidence.')
      setEvidenceError(message)
      toast.error(message)
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner label="Loading task" />
      </div>
    )
  }

  if (error || !complaint) {
    return (
      <div className="space-y-4">
        <Link
          to="/officer/tasks"
          className="focus-ring inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-teal-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to tasks
        </Link>
        <Alert tone="error">{error || 'Task not found.'}</Alert>
      </div>
    )
  }

  const service = serviceMeta(complaint.service_type)
  const Icon = service.icon
  const isAssigned = complaint.status === 'assigned'
  const isAccepted = complaint.status === 'accepted'
  const isInProgress = complaint.status === 'in_progress'
  const isVerification = complaint.status === 'verification_pending'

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
          to="/officer/tasks"
          className="text-sm font-semibold text-teal-700 hover:text-teal-800"
        >
          All tasks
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
            </div>
          </div>
        </div>
      </Card>

      {actionError && <Alert tone="error">{actionError}</Alert>}

      {isAssigned && (
        <Card className="border-amber-200 bg-amber-50 p-5">
          <h2 className="text-sm font-bold text-amber-900">Respond to this assignment</h2>
          <p className="mt-1 text-sm text-amber-800">
            Accept if you can complete this task within the SLA. If it is outside your
            responsibility, reject it with a clear reason so it can be reassigned.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={handleAccept} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              Accept task
            </Button>
            <Button
              variant="secondary"
              onClick={() => setShowReject((current) => !current)}
              disabled={busy}
            >
              <XCircle className="h-4 w-4" />
              Reject
            </Button>
          </div>
          {showReject && (
            <div className="mt-3 space-y-2">
              <Textarea
                label="Rejection reason"
                rows={3}
                value={rejectReason}
                onChange={(event) => setRejectReason(event.target.value)}
                placeholder="Explain why this task cannot be handled by you."
              />
              <Button variant="danger" onClick={handleReject} disabled={busy}>
                Confirm rejection
              </Button>
            </div>
          )}
        </Card>
      )}

      {isAccepted && (
        <Card className="p-5">
          <h2 className="text-sm font-bold text-navy-950">Task accepted</h2>
          <p className="mt-1 text-sm text-slate-600">
            Start work when you are on site. The citizen and administrators will see the
            status change.
          </p>
          <Button className="mt-3" onClick={handleStartWork} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlayCircle className="h-4 w-4" />}
            Start work
          </Button>
        </Card>
      )}

      {isInProgress && (
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-navy-950">
            <ImageUp className="h-4 w-4 text-teal-600" />
            Submit completion evidence
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Upload a photograph showing the completed work. This moves the complaint to
            verification pending for an administrator to review.
          </p>
          <form onSubmit={handleEvidence} className="mt-3 space-y-3">
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(event) => setEvidenceFile(event.target.files?.[0] ?? null)}
                className="focus-ring block w-full cursor-pointer rounded-lg border border-slate-300 bg-white p-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-teal-600 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
              />
              <FieldError message={evidenceError} />
            </div>
            <Textarea
              label="Work note (optional)"
              rows={2}
              value={evidenceDescription}
              onChange={(event) => setEvidenceDescription(event.target.value)}
              placeholder="Describe what was repaired or replaced."
            />
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              Upload evidence
            </Button>
          </form>
        </Card>
      )}

      {isVerification && (
        <Alert tone="info">
          Evidence has been uploaded. An administrator must verify and resolve this task.
          You will receive a notification when it is closed.
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Card className="p-5 sm:p-6">
            <h2 className="text-lg font-bold text-navy-950">Citizen description</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-700">
              {complaint.description}
            </p>
          </Card>

          {complaint.images?.length > 0 && (
            <Card className="p-5 sm:p-6">
              <h2 className="text-lg font-bold text-navy-950">Photographs</h2>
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
            <div className="mt-4">
              <ComplaintTimeline history={complaint.status_history} />
            </div>
          </Card>
        </div>

        <Card className="h-fit p-5">
          <h2 className="text-sm font-bold text-navy-950">Task details</h2>
          <dl className="mt-2 divide-y divide-slate-100">
            <DetailRow label="Reference">{complaint.public_id}</DetailRow>
            <DetailRow label="Service">{service.label}</DetailRow>
            <DetailRow label="Category">
              {complaint.category?.name || complaint.issue_type || '—'}
            </DetailRow>
            <DetailRow label="Department">
              <span className="inline-flex items-center gap-1">
                <Building2 className="h-3.5 w-3.5 text-slate-400" />
                {complaint.department_name || '—'}
              </span>
            </DetailRow>
            <DetailRow label="Priority score">{complaint.priority_score}/100</DetailRow>
            <DetailRow label="Severity">{complaint.severity}/5</DetailRow>
            <DetailRow label="SLA deadline">{formatDateTime(complaint.sla_deadline)}</DetailRow>
            <DetailRow label="Created">{formatDateTime(complaint.created_at)}</DetailRow>
          </dl>
        </Card>
      </div>
    </div>
  )
}
