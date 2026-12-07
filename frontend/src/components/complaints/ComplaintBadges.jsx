import { Badge } from '../ui/index.jsx'
import { priorityMeta, statusMeta } from '../../lib/complaintMeta.jsx'

export function StatusBadge({ status, className = '' }) {
  const meta = statusMeta(status)
  return (
    <Badge tone={meta.tone} className={className}>
      {meta.label}
    </Badge>
  )
}

export function PriorityBadge({ priority, className = '' }) {
  const meta = priorityMeta(priority)
  return (
    <Badge tone={meta.tone} className={className}>
      {meta.label} priority
    </Badge>
  )
}
