import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import ComplaintForm from '../../components/complaints/ComplaintForm.jsx'
import { SERVICES, serviceMeta } from '../../lib/complaintMeta.jsx'

export default function NewComplaintPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const requested = searchParams.get('service')
  const isKnownService = SERVICES.some((item) => item.value === requested)
  const serviceType = isKnownService ? requested : 'street_light'
  const meta = serviceMeta(serviceType)
  const Icon = meta.icon
  const backTo = isKnownService ? meta.path : '/citizen/complaints'

  return (
    <div className="space-y-6">
      <Link
        to={backTo}
        className="focus-ring inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-teal-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back
      </Link>

      <header className="flex items-start gap-4">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700">
          <Icon className="h-6 w-6" />
        </span>
        <div>
          <h1 className="text-2xl font-bold text-navy-950">
            Report a {meta.singular}
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">{meta.description}</p>
        </div>
      </header>

      <ComplaintForm
        defaultService={serviceType}
        fixedService={isKnownService}
        onCreated={(complaint) => navigate(`/citizen/complaints/${complaint.id}`)}
      />
    </div>
  )
}
