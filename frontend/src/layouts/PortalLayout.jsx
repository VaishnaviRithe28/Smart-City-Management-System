import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Bot,
  Building2,
  ClipboardList,
  Cpu,
  Flower2,
  KeyRound,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Map,
  ParkingCircle,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Users,
} from 'lucide-react'
import { Badge } from '../components/ui/index.jsx'
import { useAuth } from '../hooks/useAuth.js'

const NAV_CONFIG = {
  citizen: [
    { label: 'Dashboard', to: '/citizen', icon: LayoutDashboard, end: true },
    { label: 'My Complaints', to: '/citizen/complaints', icon: ClipboardList },
    { label: 'Street Lights', to: '/citizen/street-lights', icon: Lightbulb },
    { label: 'Gardens', to: '/citizen/gardens', icon: Flower2 },
    { label: 'Parking', to: '/citizen/parking', icon: ParkingCircle },
    { label: 'Women Safety', to: '/citizen/safety', icon: ShieldAlert },
    { label: 'Notifications', to: '/citizen/notifications', icon: Bell },
    { label: 'Change Password', to: '/change-password', icon: KeyRound },
  ],
  officer: [
    { label: 'Workspace', to: '/officer', icon: LayoutDashboard, end: true },
    { label: 'Assigned Tasks', to: '/officer/tasks', icon: ClipboardList },
    { label: 'Safety Console', to: '/officer/safety', icon: Siren },
    { label: 'Map View', to: '/officer/map', icon: Map },
    { label: 'Task History', to: '/officer/history', icon: BarChart3 },
    { label: 'Change Password', to: '/change-password', icon: KeyRound },
  ],
  admin: [
    { label: 'Command Center', to: '/admin', icon: LayoutDashboard, end: true },
    { label: 'Complaints', to: '/admin/complaints', icon: ClipboardList },
    { label: 'Analytics', to: '/admin/analytics', icon: BarChart3 },
    { label: 'City Map', to: '/admin/map', icon: Map },
    { label: 'Users', to: '/admin/users', icon: Users },
    { label: 'Officers', to: '/admin/officers', icon: ShieldCheck },
    { label: 'Departments', to: '/admin/departments', icon: Building2 },
    { label: 'Civic Assets', to: '/admin/assets', icon: Lightbulb },
    { label: 'Parking Zones', to: '/admin/parking-zones', icon: ParkingCircle },
    { label: 'Escalations', to: '/admin/escalations', icon: AlertTriangle },
    { label: 'Optimization', to: '/admin/optimization', icon: Cpu },
    { label: 'AI Results', to: '/admin/ai', icon: Bot },
    { label: 'Safety Incidents', to: '/admin/safety', icon: ShieldAlert },
    { label: 'Audit Logs', to: '/admin/audit', icon: ClipboardList },
    { label: 'Change Password', to: '/change-password', icon: KeyRound },
  ],
}

export default function PortalLayout({ role }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const items = NAV_CONFIG[role] ?? []

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="bg-navy-950 text-slate-200 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto">
        <div className="flex items-center gap-2 border-b border-white/10 px-5 py-5">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-teal-500 text-navy-950">
            <Cpu className="h-5 w-5" />
          </span>
          <div>
            <p className="font-bold text-white">UrbanOS</p>
            <p className="text-xs capitalize text-slate-400">{role} portal</p>
          </div>
        </div>

        <nav className="space-y-1 px-3 py-4" aria-label={`${role} navigation`}>
          {items.map(({ label, to, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-teal-500/15 text-teal-200'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-white/10 px-5 py-4">
          <button
            type="button"
            onClick={handleLogout}
            className="focus-ring flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-white/5 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            Log out
          </button>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="border-b border-slate-200 bg-white">
          <div className="page-shell flex h-16 items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-navy-950">
                {user?.full_name ?? 'UrbanOS user'}
              </p>
              <p className="text-xs text-slate-500">{user?.email}</p>
            </div>
            <div className="flex items-center gap-3">
              {user?.must_change_password && (
                <Link to="/change-password">
                  <Badge tone="amber">Password change required</Badge>
                </Link>
              )}
              <Badge tone="teal" className="capitalize">
                {user?.role}
              </Badge>
            </div>
          </div>
        </header>

        <main className="page-shell py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
