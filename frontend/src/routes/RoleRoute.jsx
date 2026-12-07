import ProtectedRoute from './ProtectedRoute.jsx'

export function CitizenRoute() {
  return <ProtectedRoute allowedRoles={['citizen']} />
}

export function OfficerRoute() {
  return <ProtectedRoute allowedRoles={['officer']} />
}

export function AdminRoute() {
  return <ProtectedRoute allowedRoles={['admin']} />
}

export function AnyRoleRoute() {
  return <ProtectedRoute allowedRoles={['citizen', 'officer', 'admin']} />
}
