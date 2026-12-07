import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Siren,
  X,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  Input,
  Spinner,
  Textarea,
} from '../../components/ui/index.jsx'
import SafetyImage from '../../components/safety/SafetyImage.jsx'
import { useToast } from '../../hooks/useToast.js'
import { getApiMessage } from '../../services/api.js'
import {
  acknowledgeSos,
  getSafetyPermissions,
  listSafetyReports,
  listSos,
  resolveSos,
  updateSafetyReportStatus,
} from '../../services/safetyService.js'
import { formatDateTime, timeAgo } from '../../lib/complaintMeta.jsx'

const SOS_TONE = {
  active: 'rose',
  acknowledged: 'amber',
  resolved: 'teal',
  cancelled: 'slate',
}

const REPORT_TONE = {
  reported: 'amber',
  under_review: 'blue',
  resolved: 'teal',
}

const REPORT_TRANSITIONS = {
  reported: ['under_review', 'resolved'],
  under_review: ['resolved', 'reported'],
  resolved: ['under_review'],
}

const CATEGORY_LABELS = {
  poor_lighting: 'Poor lighting',
  isolated_area: 'Isolated area',
  harassment: 'Harassment / intimidation',
  stalking: 'Stalking',
  unsafe_transport: 'Unsafe transport',
  other: 'Other',
}

export default function SafetyConsolePage() {
  const toast = useToast()
  const [permissions, setPermissions] = useState(null)
  const [permissionsLoading, setPermissionsLoading] = useState(true)
  const [permissionsError, setPermissionsError] = useState('')
  const [tab, setTab] = useState('sos')

  const [sosEvents, setSosEvents] = useState([])
  const [sosLoading, setSosLoading] = useState(true)
  const [sosError, setSosError] = useState('')
  const [activeOnly, setActiveOnly] = useState(true)
  const [busySosId, setBusySosId] = useState(null)
  const [resolveTarget, setResolveTarget] = useState(null)
  const [resolveNote, setResolveNote] = useState('')
  const [resolving, setResolving] = useState(false)

  const [reports, setReports] = useState([])
  const [reportsLoading, setReportsLoading] = useState(true)
  const [reportsError, setReportsError] = useState('')
  const [reportFilters, setReportFilters] = useState({
    status: '',
    category: '',
    search: '',
  })
  const [statusTarget, setStatusTarget] = useState(null)
  const [statusForm, setStatusForm] = useState({ status: '', note: '' })
  const [updatingStatus, setUpdatingStatus] = useState(false)

  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    setPermissionsLoading(true)
    setPermissionsError('')
    getSafetyPermissions()
      .then((data) => {
        if (active) setPermissions(data)
      })
      .catch((requestError) => {
        if (active) {
          setPermissionsError(
            getApiMessage(requestError, 'Could not verify safety permissions.'),
          )
        }
      })
      .finally(() => {
        if (active) setPermissionsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const canManage = Boolean(permissions?.can_manage)

  useEffect(() => {
    if (!canManage) return undefined
    let active = true
    setSosLoading(true)
    setSosError('')
    listSos({ active_only: activeOnly, size: 50 })
      .then((result) => {
        if (active) setSosEvents(result.items ?? [])
      })
      .catch((requestError) => {
        if (active) setSosError(getApiMessage(requestError, 'Could not load the SOS queue.'))
      })
      .finally(() => {
        if (active) setSosLoading(false)
      })
    return () => {
      active = false
    }
  }, [canManage, activeOnly, reloadKey])

  useEffect(() => {
    if (!canManage) return undefined
    let active = true
    setReportsLoading(true)
    setReportsError('')
    listSafetyReports({
      size: 100,
      status: reportFilters.status || undefined,
      category: reportFilters.category || undefined,
      search: reportFilters.search.trim() || undefined,
    })
      .then((result) => {
        if (active) setReports(result.items ?? [])
      })
      .catch((requestError) => {
        if (active) {
          setReportsError(getApiMessage(requestError, 'Could not load safety reports.'))
        }
      })
      .finally(() => {
        if (active) setReportsLoading(false)
      })
    return () => {
      active = false
    }
  }, [canManage, reportFilters, reloadKey])

  const activeCount = useMemo(
    () =>
      sosEvents.filter((event) => ['active', 'acknowledged'].includes(event.status)).length,
    [sosEvents],
  )

  const handleAcknowledge = useCallback(
    async (eventId) => {
      setBusySosId(eventId)
      try {
        await acknowledgeSos(eventId)
        toast.success('SOS acknowledged. The reporter has been notified.')
        setReloadKey((value) => value + 1)
      } catch (requestError) {
        toast.error(getApiMessage(requestError, 'Could not acknowledge this SOS.'))
      } finally {
        setBusySosId(null)
      }
    },
    [toast],
  )

  async function handleResolveSos(event) {
    event.preventDefault()
    if (!resolveTarget) return
    setResolving(true)
    try {
      await resolveSos(resolveTarget.id, resolveNote.trim() || undefined)
      toast.success('SOS resolved. The reporter has been notified.')
      setResolveTarget(null)
      setResolveNote('')
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      toast.error(getApiMessage(requestError, 'Could not resolve this SOS.'))
    } finally {
      setResolving(false)
    }
  }

  function openStatus(report) {
    const allowed = REPORT_TRANSITIONS[report.status] ?? []
    setStatusTarget(report)
    setStatusForm({ status: allowed[0] ?? '', note: '' })
  }

  async function handleUpdateReport(event) {
    event.preventDefault()
    if (!statusTarget || !statusForm.status) return
    setUpdatingStatus(true)
    try {
      await updateSafetyReportStatus(
        statusTarget.id,
        statusForm.status,
        statusForm.note.trim() || undefined,
      )
      toast.success('Safety report status updated.')
      setStatusTarget(null)
      setStatusForm({ status: '', note: '' })
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      toast.error(getApiMessage(requestError, 'Could not update the safety report.'))
    } finally {
      setUpdatingStatus(false)
    }
  }

  if (permissionsLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner label="Checking safety permissions" />
      </div>
    )
  }

  if (permissionsError) {
    return <Alert tone="error">{permissionsError}</Alert>
  }

  if (!canManage) {
    return (
      <div className="space-y-4">
        <Alert tone="warning">
          <span className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              The safety console is restricted to administrators and officers in the Women
              Safety Cell. Your account does not have access to SOS locations or safety
              report details.
            </span>
          </span>
        </Alert>
        <Card className="p-6">
          <h1 className="text-lg font-bold text-navy-950">Restricted module</h1>
          <p className="mt-2 text-sm text-slate-600">
            {permissions?.department_name
              ? `Your department is ${permissions.department_name}.`
              : 'Your role does not include safety-management duties.'}{' '}
            If you believe this is a mistake, contact a system administrator.
          </p>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-950">Safety Incidents</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">
            Emergency SOS queue and non-emergency safety reports. Exact coordinates are
            visible only in this restricted console and are never published publicly.
          </p>
        </div>
        <Button variant="secondary" onClick={() => setReloadKey((value) => value + 1)}>
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      <Alert tone="warning">
        <span className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            SOS events use a separate emergency workflow and are excluded from officer task
            optimization. Never share exact locations, reporter identities, or photographs
            outside authorised Women Safety Cell and administrator channels.
          </span>
        </span>
      </Alert>

      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => setTab('sos')}
          className={`focus-ring inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-semibold ${
            tab === 'sos' ? 'bg-white text-navy-950 shadow-sm' : 'text-slate-600'
          }`}
        >
          <Siren className="h-4 w-4" />
          SOS queue
          {activeCount > 0 && (
            <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {activeCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab('reports')}
          className={`focus-ring inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-semibold ${
            tab === 'reports' ? 'bg-white text-navy-950 shadow-sm' : 'text-slate-600'
          }`}
        >
          <ShieldAlert className="h-4 w-4" />
          Safety reports
        </button>
      </div>

      {tab === 'sos' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={activeOnly}
                onChange={(event) => setActiveOnly(event.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              Show only active and acknowledged SOS
            </label>
            <span className="text-xs text-slate-500">
              {sosEvents.length} event{sosEvents.length === 1 ? '' : 's'}
            </span>
          </div>

          {sosError && <Alert tone="error">{sosError}</Alert>}

          {sosLoading ? (
            <div className="flex justify-center py-10">
              <Spinner label="Loading SOS queue" />
            </div>
          ) : sosEvents.length === 0 ? (
            <Card className="p-8 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-teal-600" />
              <p className="mt-2 font-bold text-navy-950">No open SOS alerts</p>
              <p className="mt-1 text-sm text-slate-600">
                {activeOnly
                  ? 'Switch off the filter to review resolved and cancelled history.'
                  : 'No SOS events have been raised yet.'}
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              {sosEvents.map((event) => (
                <Card
                  key={event.id}
                  className={`p-4 sm:p-5 ${
                    event.status === 'active' ? 'border-rose-300' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span
                        className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${
                          event.status === 'active'
                            ? 'bg-rose-600 text-white'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        <Siren className="h-5 w-5" />
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-navy-950">{event.public_id}</span>
                          <Badge tone={SOS_TONE[event.status] ?? 'slate'}>
                            {event.status}
                          </Badge>
                          {event.status === 'active' && (
                            <Badge tone="rose">Live emergency</Badge>
                          )}
                        </div>
                        <p className="mt-1 text-sm text-slate-700">
                          {event.user_name ?? 'Unknown user'}
                          {event.address ? ` · ${event.address}` : ''}
                        </p>
                        <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-500">
                          <MapPin className="h-3.5 w-3.5" />
                          {event.latitude != null && event.longitude != null
                            ? `${event.latitude.toFixed(5)}, ${event.longitude.toFixed(5)}`
                            : 'No coordinates captured'}
                        </p>
                        {event.message && (
                          <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-600">
                            {event.message}
                          </p>
                        )}
                        {event.contact_notifications?.length > 0 && (
                          <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                            <p className="mb-1 font-semibold">Personal emergency contacts</p>
                            {event.contact_notifications.map((item, index) => (
                              <p key={`${event.id}-contact-${index}`}>
                                {item.contact_name}: {item.response === 'can_help' ? 'Can help' : item.response === 'cannot_help' ? 'Cannot help' : item.sms_status.replaceAll('_', ' ')}
                              </p>
                            ))}
                          </div>
                        )}
                        {event.contact_escalated_at && (
                          <p className="mt-2 text-xs font-semibold text-rose-700">No contact confirmed they could help before the response deadline. Escalation triggered.</p>
                        )}
                      </div>
                    </div>
                    <div className="text-right text-xs text-slate-500">
                      <p className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {timeAgo(event.created_at)}
                      </p>
                      <p className="mt-1">{formatDateTime(event.created_at)}</p>
                      {event.acknowledged_at && (
                        <p className="mt-1 text-teal-700">
                          Ack {formatDateTime(event.acknowledged_at)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {event.status === 'active' && (
                      <Button
                        onClick={() => handleAcknowledge(event.id)}
                        disabled={busySosId === event.id}
                      >
                        {busySosId === event.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4" />
                        )}
                        Acknowledge
                      </Button>
                    )}
                    {['active', 'acknowledged'].includes(event.status) && (
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setResolveTarget(event)
                          setResolveNote('')
                        }}
                      >
                        Resolve
                      </Button>
                    )}
                    {event.admin_notes && (
                      <p className="text-xs text-slate-600">
                        Resolution note: {event.admin_notes}
                      </p>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-[220px] flex-1">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">
                  Search
                </span>
                <input
                  value={reportFilters.search}
                  onChange={(event) =>
                    setReportFilters((current) => ({
                      ...current,
                      search: event.target.value,
                    }))
                  }
                  placeholder="Reference, description, or address"
                  className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                />
              </label>
              <label>
                <span className="mb-1.5 block text-sm font-medium text-slate-700">
                  Status
                </span>
                <select
                  value={reportFilters.status}
                  onChange={(event) =>
                    setReportFilters((current) => ({
                      ...current,
                      status: event.target.value,
                    }))
                  }
                  className="focus-ring rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="">All statuses</option>
                  <option value="reported">Reported</option>
                  <option value="under_review">Under review</option>
                  <option value="resolved">Resolved</option>
                </select>
              </label>
              <label>
                <span className="mb-1.5 block text-sm font-medium text-slate-700">
                  Category
                </span>
                <select
                  value={reportFilters.category}
                  onChange={(event) =>
                    setReportFilters((current) => ({
                      ...current,
                      category: event.target.value,
                    }))
                  }
                  className="focus-ring rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="">All categories</option>
                  {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </Card>

          {reportsError && <Alert tone="error">{reportsError}</Alert>}

          {reportsLoading ? (
            <div className="flex justify-center py-10">
              <Spinner label="Loading safety reports" />
            </div>
          ) : reports.length === 0 ? (
            <Card className="p-8 text-center">
              <ShieldCheck className="mx-auto h-8 w-8 text-teal-600" />
              <p className="mt-2 font-bold text-navy-950">No safety reports found</p>
              <p className="mt-1 text-sm text-slate-600">
                Adjust the filters or wait for a new report from the citizen portal.
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              {reports.map((report) => {
                const allowed = REPORT_TRANSITIONS[report.status] ?? []
                return (
                  <Card key={report.id} className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-navy-950">{report.public_id}</span>
                          <Badge tone={REPORT_TONE[report.status] ?? 'slate'}>
                            {report.status.replaceAll('_', ' ')}
                          </Badge>
                          {report.is_anonymous && <Badge tone="slate">Anonymous</Badge>}
                        </div>
                        <p className="mt-1 text-sm font-semibold text-navy-950">
                          {CATEGORY_LABELS[report.category] ??
                            report.category.replaceAll('_', ' ')}
                        </p>
                        <p className="mt-1 text-sm text-slate-600">{report.description}</p>
                        <p className="mt-2 inline-flex items-center gap-1 text-xs text-slate-500">
                          <MapPin className="h-3.5 w-3.5" />
                          {report.address || 'No address'}
                          {report.latitude != null && report.longitude != null && (
                            <span className="ml-1 font-medium text-rose-700">
                              ({report.latitude.toFixed(5)}, {report.longitude.toFixed(5)})
                            </span>
                          )}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Reporter: {report.reporter_name ?? 'Unknown'} ·{' '}
                          {formatDateTime(report.created_at)}
                        </p>
                      </div>
                      <div className="text-right text-xs text-slate-500">
                        {report.reviewed_at && (
                          <p>Reviewed {formatDateTime(report.reviewed_at)}</p>
                        )}
                        {report.resolved_at && (
                          <p className="text-teal-700">
                            Resolved {formatDateTime(report.resolved_at)}
                          </p>
                        )}
                      </div>
                    </div>

                    {report.images?.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {report.images.map((image) => (
                          <SafetyImage
                            key={image.id}
                            reportId={report.id}
                            image={image}
                            className="h-24 w-24 rounded-lg object-cover"
                            placeholderClassName="h-24 w-24 rounded-lg"
                          />
                        ))}
                      </div>
                    )}

                    {allowed.length > 0 && (
                      <div className="mt-3">
                        <Button variant="secondary" onClick={() => openStatus(report)}>
                          <ShieldCheck className="h-4 w-4" />
                          Update status
                        </Button>
                      </div>
                    )}
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      )}

      {resolveTarget && (
        <Modal
          title={`Resolve ${resolveTarget.public_id}`}
          onClose={() => setResolveTarget(null)}
        >
          <form onSubmit={handleResolveSos} className="space-y-3">
            <Alert tone="warning">
              Only resolve when the person is safe or the alert has been handled outside the
              platform. The reporter will receive a notification.
            </Alert>
            <Textarea
              label="Resolution note (optional)"
              rows={3}
              value={resolveNote}
              onChange={(event) => setResolveNote(event.target.value)}
              placeholder="How the situation was handled."
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setResolveTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={resolving}>
                {resolving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Resolve SOS
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {statusTarget && (
        <Modal
          title={`Update ${statusTarget.public_id}`}
          onClose={() => setStatusTarget(null)}
        >
          <form onSubmit={handleUpdateReport} className="space-y-3">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">
                New status
              </span>
              <select
                value={statusForm.status}
                onChange={(event) =>
                  setStatusForm((current) => ({ ...current, status: event.target.value }))
                }
                className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
              >
                {(REPORT_TRANSITIONS[statusTarget.status] ?? []).map((status) => (
                  <option key={status} value={status}>
                    {status.replaceAll('_', ' ')}
                  </option>
                ))}
              </select>
            </label>
            <Input
              label="Note (optional)"
              value={statusForm.note}
              onChange={(event) =>
                setStatusForm((current) => ({ ...current, note: event.target.value }))
              }
              placeholder="Shared with the reporter in their notification."
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setStatusTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={updatingStatus || !statusForm.status}>
                {updatingStatus ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Save status
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-navy-950/50 p-4 sm:items-center">
      <Card className="my-8 w-full max-w-lg p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold text-navy-950">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="focus-ring rounded-md p-1 text-slate-500 hover:bg-slate-100"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </Card>
    </div>
  )
}
