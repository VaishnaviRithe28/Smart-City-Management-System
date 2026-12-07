import { Link, Outlet } from 'react-router-dom'
import { Cpu, MapPin, ShieldCheck } from 'lucide-react'

export default function PublicLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="page-shell flex h-16 items-center justify-between">
          <Link to="/" className="focus-ring flex items-center gap-2 rounded-lg">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-navy-900 text-white">
              <Cpu className="h-5 w-5" />
            </span>
            <span className="font-bold text-navy-950">UrbanOS</span>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-4" aria-label="Public navigation">
            <a href="/#how-it-works" className="hidden rounded px-3 py-2 text-sm font-medium text-slate-600 hover:text-navy-900 sm:block">
              How it works
            </a>
            <Link to="/login" className="focus-ring rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">
              Log in
            </Link>
            <Link
              to="/register"
              className="focus-ring rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
            >
              Register
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="page-shell flex flex-col gap-3 py-6 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>AI Powered Urban Operating System</p>
          <p className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-4 w-4" /> OpenStreetMap
            </span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-4 w-4" /> Privacy-first workflows
            </span>
          </p>
        </div>
      </footer>
    </div>
  )
}
