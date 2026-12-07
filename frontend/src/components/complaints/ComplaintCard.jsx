import { Link } from 'react-router-dom'
import { ArrowRight, Clock, MapPin } from 'lucide-react'
import { Card } from '../ui/index.jsx'
import {
  formatDateTime,
  serviceMeta,
  slaLabel,
} from '../../lib/complaintMeta.jsx'
import { PriorityBadge, StatusBadge } from './ComplaintBadges.jsx'
import AuthImage from './AuthImage.jsx'

export default function ComplaintCard({ complaint, to }) {
  const service = serviceMeta(complaint.service_type)
  const Icon = service.icon
  const image = complaint.images?.[0]

  return (
    <Card className="overflow-hidden transition hover:border-teal-300 hover:shadow-lg">
      <Link to={to} className="focus-ring block p-4 sm:p-5">
        <div className="flex items-start gap-4">
          {image ? (
            <AuthImage
              complaintId={complaint.id}
              image={image}
              className="h-16 w-16 shrink-0 rounded-lg object-cover"
              placeholderClassName="h-16 w-16 shrink-0 rounded-lg"
            />
          ) : (
            <span className="grid h-16 w-16 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-400">
              <Icon className="h-6 w-6" />
            </span>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={complaint.status} />
              <PriorityBadge priority={complaint.priority} />
              <span className="text-xs font-medium text-slate-500">
                {complaint.public_id}
              </span>
            </div>

            <h3 className="mt-2 truncate font-bold text-navy-950">{complaint.title}</h3>
            <p className="mt-1 line-clamp-2 text-sm text-slate-600">
              {complaint.description}
            </p>

            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {complaint.address || 'No address provided'}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {slaLabel(complaint)}
              </span>
              <span>{formatDateTime(complaint.created_at)}</span>
            </div>
          </div>

          <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
        </div>
      </Link>
    </Card>
  )
}
