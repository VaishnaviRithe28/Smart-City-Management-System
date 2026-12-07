import { formatDateTime } from '../../lib/complaintMeta.jsx'
import { StatusBadge } from './ComplaintBadges.jsx'

export default function ComplaintTimeline({ history = [] }) {
  const rows = [...history].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  )

  if (!rows.length) {
    return <p className="text-sm text-slate-500">No status history recorded yet.</p>
  }

  return (
    <ol className="relative space-y-5 border-l border-slate-200 pl-6">
      {rows.map((row) => (
        <li key={row.id} className="relative">
          <span className="absolute -left-[31px] top-1 grid h-3 w-3 place-items-center rounded-full border-2 border-white bg-teal-600 ring-2 ring-teal-100" />
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={row.to_status} />
            <span className="text-xs text-slate-500">{formatDateTime(row.created_at)}</span>
          </div>
          {row.note && <p className="mt-1.5 text-sm text-slate-700">{row.note}</p>}
          {row.actor_name && (
            <p className="mt-1 text-xs text-slate-500">By {row.actor_name}</p>
          )}
        </li>
      ))}
    </ol>
  )
}
