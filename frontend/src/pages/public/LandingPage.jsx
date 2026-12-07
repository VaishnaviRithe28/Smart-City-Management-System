import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Bot,
  Flower2,
  Lightbulb,
  MapPin,
  ParkingCircle,
  ShieldAlert,
  Workflow,
} from 'lucide-react'
import { Badge, Card } from '../../components/ui/index.jsx'

const SERVICES = [
  {
    title: 'Smart Street Lights',
    description: 'Report failed, flickering, damaged, or poorly illuminated street lighting.',
    icon: Lightbulb,
    tone: 'amber',
  },
  {
    title: 'Smart Gardens',
    description: 'Report damaged benches, playground equipment, lights, and cleanliness issues.',
    icon: Flower2,
    tone: 'teal',
  },
  {
    title: 'Smart Parking',
    description: 'Find mapped parking zones and report parking violations with location context.',
    icon: ParkingCircle,
    tone: 'blue',
  },
  {
    title: 'Women Safety',
    description: 'Report unsafe locations and access an authenticated SOS assistance workflow.',
    icon: ShieldAlert,
    tone: 'rose',
  },
]

export default function LandingPage() {
  return (
    <>
      <section className="relative overflow-hidden bg-navy-950 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_20%,rgba(10,168,143,0.25),transparent_45%)]" />
        <div className="page-shell relative grid gap-12 py-20 lg:grid-cols-2 lg:py-28">
          <div>
            <Badge tone="teal" className="mb-6 bg-teal-500/15 text-teal-200">
              Unified civic operations platform
            </Badge>
            <h1 className="max-w-3xl text-4xl font-bold leading-tight sm:text-5xl lg:text-6xl">
              AI-powered urban management for safer, cleaner, smarter cities.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-300">
              One platform connecting citizens, officers, and administrators across
              street lights, gardens, parking, and women safety — with shared complaint
              workflows, maps, analytics, and transparent AI assistance.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/register"
                className="focus-ring inline-flex items-center gap-2 rounded-lg bg-teal-500 px-5 py-3 text-sm font-semibold text-navy-950 hover:bg-teal-400"
              >
                Create citizen account <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/login"
                className="focus-ring inline-flex items-center gap-2 rounded-lg border border-white/20 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10"
              >
                Sign in
              </Link>
            </div>
          </div>

          <Card className="border-white/10 bg-white/5 p-6 text-white backdrop-blur">
            <div className="flex items-center gap-2 text-teal-200">
              <Workflow className="h-5 w-5" />
              <p className="font-semibold">One complaint lifecycle</p>
            </div>
            <ol className="mt-6 grid gap-3 sm:grid-cols-2">
              {[
                'Report with photo and map location',
                'AI classifies and recommends priority',
                'Eligible officer receives assignment',
                'Evidence is uploaded and admin verifies',
              ].map((step, index) => (
                <li
                  key={step}
                  className="rounded-lg border border-white/10 bg-navy-900/70 p-4 text-sm text-slate-200"
                >
                  <span className="mb-2 block text-xs font-bold text-teal-300">
                    STEP {index + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </section>

      <section className="page-shell section-spacing" id="services">
        <div className="max-w-2xl">
          <p className="text-sm font-bold uppercase tracking-widest text-teal-700">
            City services
          </p>
          <h2 className="mt-2 text-3xl font-bold">Four modules. One operating system.</h2>
          <p className="mt-3 text-slate-600">
            Each service uses the same secure complaint workflow, spatial records, audit
            history, and role-based workspace.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {SERVICES.map(({ title, description, icon: Icon, tone }) => (
            <Card key={title} className="p-6">
              <span
                className={`mb-4 grid h-11 w-11 place-items-center rounded-lg ${
                  tone === 'amber'
                    ? 'bg-amber-50 text-amber-700'
                    : tone === 'blue'
                      ? 'bg-blue-50 text-blue-700'
                      : tone === 'rose'
                        ? 'bg-rose-50 text-rose-700'
                        : 'bg-teal-50 text-teal-700'
                }`}
              >
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="text-lg font-bold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="border-y border-slate-200 bg-white" id="how-it-works">
        <div className="page-shell section-spacing grid gap-10 lg:grid-cols-2">
          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-teal-700">
              How it works
            </p>
            <h2 className="mt-2 text-3xl font-bold">
              From citizen report to verified resolution.
            </h2>
            <p className="mt-4 text-slate-600">
              Reports are validated, analyzed, prioritized, assigned, worked, evidenced,
              and verified. Every transition is timestamped and visible to the right role.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              { icon: MapPin, title: 'Location-aware', text: 'Select locations on an interactive map or share GPS with permission.' },
              { icon: Bot, title: 'AI-assisted', text: 'Hybrid text and image analysis suggests category, severity, and confidence.' },
            ].map(({ icon: Icon, title, text }) => (
              <Card key={title} className="p-5">
                <Icon className="mb-3 h-5 w-5 text-teal-600" />
                <h3 className="font-bold">{title}</h3>
                <p className="mt-1 text-sm text-slate-600">{text}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}
