import { useEffect, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BrainCircuit,
  Car,
  CheckCircle2,
  Clock,
  Cpu,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react'
import { Alert, Badge, Button, Card, Spinner } from '../../components/ui/index.jsx'
import { getApiMessage } from '../../services/api.js'
import { getAnalyticsOverview } from '../../services/analyticsService.js'
import { formatDateTime, priorityMeta, statusMeta } from '../../lib/complaintMeta.jsx'

const PRIORITY_COLORS = {
  low: '#94a3b8',
  medium: '#3b82f6',
  high: '#f59e0b',
  critical: '#f43f5e',
}

function ChartCard({ title, subtitle, children }) {
  return (
    <Card className="p-5">
      <div>
        <h2 className="font-bold text-navy-950">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      <div className="mt-4 h-64">{children}</div>
    </Card>
  )
}

function StatCard({ icon: Icon, label, value, detail, tone = 'teal' }) {
  const tones = {
    teal: 'bg-teal-50 text-teal-700',
    amber: 'bg-amber-50 text-amber-700',
    rose: 'bg-rose-50 text-rose-700',
    blue: 'bg-blue-50 text-blue-700',
    slate: 'bg-slate-100 text-slate-600',
  }
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
          <p className="mt-1 text-2xl font-bold text-navy-950">{value}</p>
        </div>
        <span className={`grid h-9 w-9 place-items-center rounded-lg ${tones[tone]}`}>
          <Icon className="h-4.5 w-4.5" />
        </span>
      </div>
      {detail && <p className="mt-2 text-xs text-slate-500">{detail}</p>}
    </Card>
  )
}

export default function AdminAnalyticsPage() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      setData(await getAnalyticsOverview())
    } catch (requestError) {
      setError(getApiMessage(requestError, 'Could not load analytics.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  if (loading && !data) {
    return (
      <div className="flex justify-center py-16">
        <Spinner label="Loading analytics" />
      </div>
    )
  }

  if (!data) {
    return <Alert tone="error">{error || 'Analytics are unavailable.'}</Alert>
  }

  const complaints = data.complaints ?? {}
  const assets = data.assets ?? {}
  const officers = data.officers ?? {}
  const safety = data.safety ?? {}
  const ai = data.ai ?? {}
  const optimization = data.optimization ?? {}

  const statusData = Object.entries(complaints.by_status ?? {}).map(([status, count]) => ({
    status: statusMeta(status).label,
    count,
  }))
  const priorityData = Object.entries(complaints.by_priority ?? {}).map(([priority, count]) => ({
    name: priorityMeta(priority).label,
    value: count,
    color: PRIORITY_COLORS[priority] ?? '#94a3b8',
  }))
  const serviceData = Object.entries(complaints.by_service_type ?? {}).map(
    ([service, count]) => ({ service: service.replaceAll('_', ' '), count }),
  )
  const departmentData = Object.entries(complaints.by_department ?? {})
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-950">City Analytics</h1>
          <p className="mt-1 text-sm text-slate-600">
            Live aggregates across complaints, civic assets, officers, AI, and optimization.
            Figures come straight from the database.
          </p>
        </div>
        <Button variant="secondary" onClick={load} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={ClipboardIcon}
          label="Total complaints"
          value={complaints.total ?? 0}
          detail={`${complaints.active ?? 0} active right now`}
        />
        <StatCard
          icon={AlertTriangle}
          label="Overdue"
          value={complaints.overdue ?? 0}
          detail="Active complaints past SLA"
          tone="rose"
        />
        <StatCard
          icon={Clock}
          label="Avg resolution"
          value={
            complaints.average_resolution_hours == null
              ? '—'
              : `${complaints.average_resolution_hours} h`
          }
          detail="From submission to resolution"
          tone="blue"
        />
        <StatCard
          icon={Users}
          label="Officers available"
          value={`${officers.available ?? 0}/${officers.total ?? 0}`}
          detail={`${officers.active_assignments ?? 0} active assignments`}
        />
        <StatCard
          icon={Car}
          label="Parking occupancy"
          value={`${assets.parking?.occupancy_rate ?? 0}%`}
          detail={`${assets.parking?.occupied ?? 0}/${assets.parking?.capacity ?? 0} spaces`}
          tone="blue"
        />
        <StatCard
          icon={BrainCircuit}
          label="AI predictions"
          value={ai.predictions ?? 0}
          detail={
            ai.average_confidence == null
              ? 'No confidence data'
              : `${Math.round(ai.average_confidence * 100)}% avg confidence`
          }
          tone="amber"
        />
        <StatCard
          icon={Cpu}
          label="Optimization runs"
          value={optimization.runs ?? 0}
          detail={
            optimization.last_run_winner
              ? `Last winner: ${optimization.last_run_winner}`
              : 'No comparison yet'
          }
          tone="slate"
        />
        <StatCard
          icon={ShieldAlert}
          label="Active SOS"
          value={safety.active_sos ?? 0}
          detail="Handled by the separate safety workflow"
          tone="rose"
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <ChartCard title="Complaint trend" subtitle="New complaints over the last 14 days">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={complaints.trend ?? []} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(value) => value.slice(5)} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Line
                type="monotone"
                dataKey="count"
                stroke="#0d9488"
                strokeWidth={2}
                dot={{ r: 2 }}
                name="Complaints"
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Complaints by status" subtitle="Current workflow distribution">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={statusData} margin={{ top: 8, right: 12, left: -16, bottom: 40 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="status"
                tick={{ fontSize: 10 }}
                interval={0}
                angle={-30}
                textAnchor="end"
              />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" fill="#0f766e" radius={[4, 4, 0, 0]} name="Complaints" />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Priority mix" subtitle="All complaints by priority">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={priorityData}
                dataKey="value"
                nameKey="name"
                innerRadius={54}
                outerRadius={92}
                paddingAngle={2}
              >
                {priorityData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            {priorityData.map((entry) => (
              <span key={entry.name} className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
                {entry.name} ({entry.value})
              </span>
            ))}
          </div>
        </ChartCard>

        <ChartCard title="Service demand" subtitle="Complaints by service module">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={serviceData} layout="vertical" margin={{ top: 4, right: 16, left: 24, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="service" width={90} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" fill="#2563eb" radius={[0, 4, 4, 0]} name="Complaints" />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </section>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="p-5">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-teal-700" />
            <h2 className="font-bold text-navy-950">Complaints by department</h2>
          </div>
          {departmentData.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No department-linked complaints yet.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {departmentData.map((row) => {
                const max = departmentData[0]?.count || 1
                return (
                  <div key={row.name}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-700">{row.name}</span>
                      <span className="text-slate-500">{row.count}</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-teal-500"
                        style={{ width: `${Math.max(4, (row.count / max) * 100)}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </Card>

        <div className="space-y-6">
          <Card className="p-5">
            <div className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-teal-700" />
              <h2 className="font-bold text-navy-950">Asset snapshot</h2>
            </div>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-600">Street lights</dt>
                <dd className="font-semibold text-navy-950">
                  {assets.street_lights?.total ?? 0}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">Gardens</dt>
                <dd className="font-semibold text-navy-950">{assets.gardens ?? 0}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">Parking zones</dt>
                <dd className="font-semibold text-navy-950">{assets.parking?.zones ?? 0}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">Civic assets</dt>
                <dd className="font-semibold text-navy-950">{assets.civic_assets?.total ?? 0}</dd>
              </div>
            </dl>
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-rose-600" />
              <h2 className="font-bold text-navy-950">Safety overview</h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Aggregate counts only. Exact SOS and report locations are restricted to the Women
              Safety Cell.
            </p>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-600">Active SOS</dt>
                <dd className="font-semibold text-rose-600">{safety.active_sos ?? 0}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">Safety reports</dt>
                <dd className="font-semibold text-navy-950">
                  {Object.values(safety.reports_by_status ?? {}).reduce((a, b) => a + b, 0)}
                </dd>
              </div>
            </dl>
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-teal-700" />
              <h2 className="font-bold text-navy-950">Recent activity</h2>
            </div>
            <div className="mt-3 space-y-3">
              {(data.recent_activity ?? []).length === 0 ? (
                <p className="text-sm text-slate-500">No audit entries yet.</p>
              ) : (
                data.recent_activity.map((entry) => (
                  <div key={entry.id} className="border-l-2 border-teal-200 pl-3">
                    <p className="text-sm font-medium text-navy-950">{entry.action}</p>
                    <p className="text-xs text-slate-500">
                      {entry.actor_name} · {entry.entity_type}
                      {entry.entity_id ? ` #${entry.entity_id}` : ''}
                    </p>
                    <p className="text-xs text-slate-400">{formatDateTime(entry.created_at)}</p>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </section>

      <Alert tone="info">
        <span className="inline-flex items-center gap-2">
          <Badge tone="teal">Privacy</Badge>
          Women Safety reports and SOS events are separate from civic analytics. Only aggregate
          counts appear here; no coordinates, addresses, or reporter identities are exposed.
        </span>
      </Alert>
    </div>
  )
}

function ClipboardIcon(props) {
  return <BarChart3 {...props} />
}
