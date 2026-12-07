import {
  Flower2,
  Lightbulb,
  ParkingCircle,
  ShieldAlert,
  Wrench,
} from 'lucide-react'

export const SERVICES = [
  {
    value: 'street_light',
    label: 'Street Lights',
    singular: 'street light',
    icon: Lightbulb,
    tone: 'amber',
    path: '/citizen/street-lights',
    description:
      'Report dark streets, faulty lamps, damaged fittings, or unsafe poles.',
  },
  {
    value: 'garden',
    label: 'Gardens',
    singular: 'garden issue',
    icon: Flower2,
    tone: 'teal',
    path: '/citizen/gardens',
    description:
      'Report damaged benches, playground equipment, litter, or broken garden facilities.',
  },
  {
    value: 'parking',
    label: 'Parking',
    singular: 'parking issue',
    icon: ParkingCircle,
    tone: 'blue',
    path: '/citizen/parking',
    description:
      'Report illegal parking, blocked crossings, or faulty parking facilities.',
  },
  {
    value: 'safety',
    label: 'Women Safety',
    singular: 'safety concern',
    icon: ShieldAlert,
    tone: 'rose',
    path: '/citizen/safety',
    description:
      'Report poorly lit roads, isolated areas, or repeated harassment concerns to the Women Safety Cell.',
  },
  {
    value: 'general',
    label: 'General Civic',
    singular: 'civic issue',
    icon: Wrench,
    tone: 'slate',
    path: '/citizen/complaints',
    description: 'Report a civic issue that does not match the other modules.',
  },
]

export const SERVICE_META = Object.fromEntries(
  SERVICES.map((service) => [service.value, service]),
)

export const STATUS_META = {
  submitted: { label: 'Submitted', tone: 'slate' },
  ai_processing: { label: 'AI processing', tone: 'blue' },
  pending_assignment: { label: 'Pending assignment', tone: 'amber' },
  assigned: { label: 'Assigned', tone: 'blue' },
  accepted: { label: 'Accepted', tone: 'blue' },
  in_progress: { label: 'In progress', tone: 'amber' },
  rejected: { label: 'Rejected', tone: 'rose' },
  resolved: { label: 'Resolved', tone: 'teal' },
  verification_pending: { label: 'Verification pending', tone: 'amber' },
  closed: { label: 'Closed', tone: 'teal' },
  escalated: { label: 'Escalated', tone: 'rose' },
}

export const PRIORITY_META = {
  low: { label: 'Low', tone: 'slate' },
  medium: { label: 'Medium', tone: 'blue' },
  high: { label: 'High', tone: 'amber' },
  critical: { label: 'Critical', tone: 'rose' },
}

export const STATUS_OPTIONS = Object.entries(STATUS_META).map(([value, meta]) => ({
  value,
  label: meta.label,
}))

export const PRIORITY_OPTIONS = Object.entries(PRIORITY_META).map(
  ([value, meta]) => ({ value, label: meta.label }),
)

export const SERVICE_OPTIONS = SERVICES.map(({ value, label }) => ({ value, label }))

export const CITIZEN_STATUS_FILTERS = [
  { value: '', label: 'All statuses' },
  ...STATUS_OPTIONS,
]

export const CITIZEN_SORT_OPTIONS = [
  { value: 'recent', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'priority', label: 'Highest priority' },
  { value: 'sla', label: 'SLA deadline' },
]

export function statusMeta(status) {
  return STATUS_META[status] ?? { label: status ?? 'Unknown', tone: 'slate' }
}

export function priorityMeta(priority) {
  return PRIORITY_META[priority] ?? { label: priority ?? 'Unknown', tone: 'slate' }
}

export function serviceMeta(serviceType) {
  return SERVICE_META[serviceType] ?? SERVICE_META.general
}

export function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

export function timeAgo(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const seconds = Math.round((date.getTime() - Date.now()) / 1000)
  const abs = Math.abs(seconds)
  const units = [
    { limit: 60, name: 'second', size: 1 },
    { limit: 3600, name: 'minute', size: 60 },
    { limit: 86400, name: 'hour', size: 3600 },
    { limit: 604800, name: 'day', size: 86400 },
    { limit: 2629800, name: 'week', size: 604800 },
    { limit: 31557600, name: 'month', size: 2629800 },
    { limit: Infinity, name: 'year', size: 31557600 },
  ]
  const unit = units.find((item) => abs < item.limit) ?? units.at(-1)
  const valueCount = Math.round(seconds / unit.size)
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
  return formatter.format(valueCount, unit.name)
}

export function slaLabel(complaint) {
  if (!complaint?.sla_deadline) return 'No SLA'
  const deadline = new Date(complaint.sla_deadline)
  if (Number.isNaN(deadline.getTime())) return 'No SLA'
  if (complaint.is_overdue) return `Overdue · ${timeAgo(complaint.sla_deadline)}`
  return `Due ${timeAgo(complaint.sla_deadline)}`
}
