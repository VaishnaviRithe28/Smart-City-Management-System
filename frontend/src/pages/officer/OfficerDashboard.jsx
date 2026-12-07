import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ClipboardList,
  Map,
  ShieldCheck,
  Timer,
  UserCheck,
  UserX,
} from 'lucide-react'
import { Alert, Badge, Button, Card, Spinner } from '../../components/ui/index.jsx'
import ComplaintCard from '../../components/complaints/ComplaintCard.jsx'
import { useAuth } from '../../hooks/useAuth.js'
import { useToast } from '../../hooks/useToast.js'
import { getApiMessage } from '../../services/api.js'
import { getComplaintSummary, listComplaints } from '../../services/complaintService.js'
import {
  getMyOfficerProfile,
  setMyAvailability,
} from '../../services/officerService.js'

const ACTIVE_STATUSES = ['assigned', 'accepted', 'in_progress', 'verification_pending']

export default function OfficerDashboard() {
  const { user } = useAuth()
  const toast = useToast()
  const [profile, setProfile] = useState(null)
  const [summary, setSummary] = useState(null)
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [updatingAvailability, setUpdatingAvailability] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [profileData, summaryData, taskData] = await Promise.all([
        getMyOfficerProfile(),
        getComplaintSummary(),
        listComplaints({ size: 100, sort: 'sla' }),
      ])
      setProfile(profileData)
      setSummary(summaryData)
      setTasks(taskData.items ?? [])
    } catch (requestError) {
      setError(getApiMessage(requestError, 'Could not load your workspace.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function toggleAvailability() {
    if (!profile) return
    setUpdatingAvailability(true)
    try {
      const updated = await setMyAvailability(!profile.is_available)
      setProfile(updated)
      toast.success(
        updated.is_available ? 'You are now available for assignments.' : 'You are marked unavailable.',
      )
    } catch (requestError) {
      toast.error(getApiMessage(requestError, 'Could not update availability.'))
    } finally {
      setUpdatingAvailability(false)
    }
  }

  const activeTasks = tasks.filter((task) => ACTIVE_STATUSES.includes(task.status))
  const awaiting = tasks.filter((task) => task.status === 'assigned')
  const highPriority = activeTasks.filter((task) =>
    ['high', 'critical'].includes(task.priority),
  )

  const stats = [
    { label: 'Open tasks', value: activeTasks.length, tone: 'text-navy-950' },
    { label: 'Awaiting response', value: awaiting.length, tone: 'text-amber-600' },
    { label: 'In progress', value: tasks.filter((t) => t.status === 'in_progress').length, tone: 'text-blue-600' },
    { label: 'Verification pending', value: tasks.filter((t) => t.status === 'verification_pending').length, tone: 'text-teal-600' },
    { label: 'High priority', value: highPriority.length, tone: 'text-rose-600' },
  ]

  return (
    <div className="space-y-8">
      <section className="rounded-xl bg-navy-900 p-7 text-white">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-teal-200">Officer workspace</p>
            <h1 className="mt-2 text-3xl font-bold">Welcome, {user?.full_name}</h1>
            <p className="mt-2 max-w-2xl text-slate-300">
              Accept assignments, track SLAs, move work forward, and upload completion
              evidence. The shared workflow keeps citizens and administrators in sync.
            </p>
            {profile && (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <Badge tone="teal" className="bg-white/10 text-teal-100">
                  {profile.department_name || 'No department'}
                </Badge>
                <Badge tone={profile.is_available ? 'teal' : 'rose'} className="bg-white/10">
                  {profile.is_available ? 'Available' : 'Unavailable'}
                </Badge>
                <span className="text-slate-400">
                  {profile.active_assignments}/{profile.max_active_assignments} active tasks
                </span>
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <Button
              variant={profile?.is_available ? 'secondary' : 'primary'}
              onClick={toggleAvailability}
              disabled={updatingAvailability || !profile}
            >
              {profile?.is_available ? (
                <>
                  <UserX className="h-4 w-4" />
                  Go unavailable
                </>
              ) : (
                <>
                  <UserCheck className="h-4 w-4" />
                  Go available
                </>
              )}
            </Button>
            <Link to="/officer/tasks">
              <Button variant="secondary" className="w-full">
                <ClipboardList className="h-4 w-4" />
                Open all tasks
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {error && <Alert tone="error">{error}</Alert>}

      {loading ? (
        <div className="flex justify-center py-8">
          <Spinner label="Loading your workspace" />
        </div>
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {stats.map((stat) => (
              <Card key={stat.label} className="p-5">
                <p className={`text-3xl font-bold ${stat.tone}`}>{stat.value}</p>
                <p className="mt-1 text-xs font-medium text-slate-500">{stat.label}</p>
              </Card>
            ))}
          </section>

          <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <Card className="p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-navy-950">Priority queue</h2>
                <Link
                  to="/officer/tasks"
                  className="text-xs font-semibold text-teal-700 hover:text-teal-800"
                >
                  See all <ArrowRight className="inline h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="mt-4 space-y-3">
                {activeTasks.length === 0 ? (
                  <p className="text-sm text-slate-600">
                    No open tasks. New assignments will appear here and in your notifications.
                  </p>
                ) : (
                  activeTasks.slice(0, 4).map((task) => (
                    <ComplaintCard
                      key={task.id}
                      complaint={task}
                      to={`/officer/tasks/${task.id}`}
                    />
                  ))
                )}
              </div>
            </Card>

            <div className="space-y-4">
              <Card className="p-5">
                <h2 className="flex items-center gap-2 text-sm font-bold text-navy-950">
                  <ShieldCheck className="h-4 w-4 text-teal-600" />
                  Officer profile
                </h2>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Employee code</dt>
                    <dd className="font-semibold">{profile?.employee_code || '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Department</dt>
                    <dd className="text-right font-semibold">{profile?.department_name || '—'}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Unread alerts</dt>
                    <dd className="font-semibold">{summary?.unread_notifications ?? 0}</dd>
                  </div>
                </dl>
              </Card>

              <Card className="p-5">
                <h2 className="flex items-center gap-2 text-sm font-bold text-navy-950">
                  <Timer className="h-4 w-4 text-teal-600" />
                  Working rules
                </h2>
                <ul className="mt-2 space-y-2 text-xs text-slate-600">
                  <li>Only tasks assigned directly to you are visible.</li>
                  <li>Reject an assignment if it is outside your remit so it can be reassigned.</li>
                  <li>Upload photographic evidence before requesting verification.</li>
                </ul>
              </Card>

              <Card className="p-5">
                <h2 className="flex items-center gap-2 text-sm font-bold text-navy-950">
                  <Map className="h-4 w-4 text-teal-600" />
                  Map view
                </h2>
                <p className="mt-2 text-xs text-slate-600">
                  The officer map layer is part of the GIS phase and will use the same
                  assignment records.
                </p>
                <Link
                  to="/officer/map"
                  className="mt-2 inline-block text-xs font-semibold text-teal-700 hover:text-teal-800"
                >
                  Open map view
                </Link>
              </Card>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
