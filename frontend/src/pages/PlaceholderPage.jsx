import { useParams } from 'react-router-dom'
import { Construction } from 'lucide-react'
import { Alert, Card } from '../components/ui/index.jsx'

export function DynamicAdminPlaceholder() {
  const { section } = useParams()
  return (
    <PlaceholderPage
      title="Admin section not found"
      description={`There is no admin workspace named "${section}". Use the sidebar to open an available section.`}
    />
  )
}

export default function PlaceholderPage({
  title,
  description = 'The requested page is not available.',
}) {
  return (
    <Card className="p-7">
      <div className="flex items-start gap-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-700">
          <Construction className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="mt-2 text-sm text-slate-600">{description}</p>
          <div className="mt-5">
            <Alert tone="warning">
              If you followed a link, it may be out of date, or your account may not
              have permission to open it. Use the navigation to continue.
            </Alert>
          </div>
        </div>
      </div>
    </Card>
  )
}
