import { useEffect, useState } from 'react'
import { Loader2, Plus, RefreshCw, Search, ShieldCheck, UserX, X } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  Input,
  Spinner,
} from '../../components/ui/index.jsx'
import { useAuth } from '../../hooks/useAuth.js'
import { useToast } from '../../hooks/useToast.js'
import { getApiMessage } from '../../services/api.js'
import { listDepartments } from '../../services/officerService.js'
import {
  createUser,
  deactivateUser,
  listUsers,
  updateUser,
} from '../../services/userService.js'
import { formatDateTime } from '../../lib/complaintMeta.jsx'

const PAGE_SIZE = 15
const ROLE_OPTIONS = [
  { value: '', label: 'All roles' },
  { value: 'citizen', label: 'Citizen' },
  { value: 'officer', label: 'Officer' },
  { value: 'admin', label: 'Admin' },
]
const ROLE_TONE = { citizen: 'slate', officer: 'blue', admin: 'teal' }

const EMPTY_FORM = {
  email: '',
  username: '',
  full_name: '',
  password: '',
  role: 'citizen',
  phone: '',
  department_id: '',
  employee_code: '',
  must_change_password: true,
  is_verified: true,
}

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth()
  const toast = useToast()
  const [filters, setFilters] = useState({ search: '', role: '', is_active: '' })
  const [page, setPage] = useState(1)
  const [data, setData] = useState({ items: [], total: 0 })
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [busyId, setBusyId] = useState(null)

  useEffect(() => {
    listDepartments()
      .then(setDepartments)
      .catch(() => setDepartments([]))
  }, [])

  useEffect(() => {
    let active = true
    const timer = setTimeout(
      () => {
        setLoading(true)
        setError('')
        const params = { page, size: PAGE_SIZE }
        if (filters.search.trim()) params.search = filters.search.trim()
        if (filters.role) params.role = filters.role
        if (filters.is_active !== '') params.is_active = filters.is_active === 'true'
        listUsers(params)
          .then((result) => {
            if (active) setData(result)
          })
          .catch((requestError) => {
            if (active) setError(getApiMessage(requestError, 'Could not load users.'))
          })
          .finally(() => {
            if (active) setLoading(false)
          })
      },
      filters.search ? 300 : 0,
    )
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [filters, page, reloadKey])

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }))
    setPage(1)
  }

  async function toggleActive(record) {
    setBusyId(record.id)
    try {
      await updateUser(record.id, { is_active: !record.is_active })
      toast.success(`User ${record.is_active ? 'deactivated' : 'reactivated'}.`)
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      toast.error(getApiMessage(requestError, 'Could not update the user.'))
    } finally {
      setBusyId(null)
    }
  }

  async function handleDeactivate(record) {
    if (!window.confirm(`Deactivate ${record.email}? They will not be able to sign in.`)) {
      return
    }
    setBusyId(record.id)
    try {
      await deactivateUser(record.id)
      toast.success('User deactivated.')
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      toast.error(getApiMessage(requestError, 'Could not deactivate the user.'))
    } finally {
      setBusyId(null)
    }
  }

  async function handleCreate(event) {
    event.preventDefault()
    setFormError('')
    if (!form.full_name.trim() || !form.email.trim() || !form.username.trim()) {
      setFormError('Full name, email, and username are required.')
      return
    }
    if (form.password.length < 8) {
      setFormError('Password must be at least 8 characters.')
      return
    }
    if (form.role === 'officer' && (!form.department_id || !form.employee_code.trim())) {
      setFormError('Officer accounts need a department and employee code.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        email: form.email.trim(),
        username: form.username.trim(),
        full_name: form.full_name.trim(),
        password: form.password,
        role: form.role,
        phone: form.phone.trim() || null,
        is_verified: form.is_verified,
        must_change_password: form.must_change_password,
      }
      if (form.role === 'officer') {
        payload.department_id = Number(form.department_id)
        payload.employee_code = form.employee_code.trim()
        payload.skills = {}
      }
      await createUser(payload)
      toast.success('User account created.')
      setCreating(false)
      setForm(EMPTY_FORM)
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      setFormError(getApiMessage(requestError, 'Could not create the user.'))
    } finally {
      setSaving(false)
    }
  }

  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-950">User management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Create accounts, assign roles, and deactivate access. New accounts must change their
            password on first sign-in.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setReloadKey((value) => value + 1)}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" />
            New user
          </Button>
        </div>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block lg:col-span-2">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Search</span>
            <span className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={filters.search}
                onChange={(event) => updateFilter('search', event.target.value)}
                placeholder="Name, email, or username"
                className="focus-ring w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm"
              />
            </span>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Role</span>
            <select
              value={filters.role}
              onChange={(event) => updateFilter('role', event.target.value)}
              className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              {ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Status</span>
            <select
              value={filters.is_active}
              onChange={(event) => updateFilter('is_active', event.target.value)}
              className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="">All statuses</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
          </label>
        </div>
      </Card>

      <div className="flex items-center justify-between text-sm text-slate-600">
        <span>{data.total} user{data.total === 1 ? '' : 's'}</span>
        {loading && <Spinner label="Refreshing" />}
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Last login</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!loading && data.items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    No users match these filters.
                  </td>
                </tr>
              ) : (
                data.items.map((record) => (
                  <tr key={record.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-navy-950">{record.full_name}</p>
                      <p className="text-xs text-slate-500">{record.email}</p>
                      <p className="text-xs text-slate-400">@{record.username}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={ROLE_TONE[record.role] ?? 'slate'} className="capitalize">
                        {record.role}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        <Badge tone={record.is_active ? 'teal' : 'rose'}>
                          {record.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                        {record.must_change_password && (
                          <Badge tone="amber">Password change</Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(record.last_login_at)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(record.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => toggleActive(record)}
                          disabled={busyId === record.id || record.id === currentUser?.id}
                          className="focus-ring rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {record.is_active ? 'Deactivate' : 'Reactivate'}
                        </button>
                        {record.is_active && record.id !== currentUser?.id && (
                          <button
                            type="button"
                            onClick={() => handleDeactivate(record)}
                            disabled={busyId === record.id}
                            className="focus-ring inline-flex items-center gap-1 rounded-md border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                          >
                            <UserX className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {data.total > PAGE_SIZE && (
        <div className="flex items-center justify-between">
          <Button
            variant="secondary"
            disabled={page <= 1}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            Previous
          </Button>
          <span className="text-sm text-slate-600">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="secondary"
            disabled={page >= totalPages}
            onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
          >
            Next
          </Button>
        </div>
      )}

      {creating && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-navy-950/50 p-4 sm:items-center">
          <Card className="my-8 w-full max-w-2xl p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-navy-950">
                  <ShieldCheck className="h-5 w-5 text-teal-700" />
                  Create user account
                </h2>
                <p className="text-xs text-slate-500">
                  Officer accounts also create an officer profile for assignment.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="focus-ring rounded-md p-1 text-slate-500 hover:bg-slate-100"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Full name"
                  value={form.full_name}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, full_name: event.target.value }))
                  }
                  required
                />
                <Input
                  label="Username"
                  value={form.username}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, username: event.target.value }))
                  }
                  required
                />
                <Input
                  label="Email"
                  type="email"
                  value={form.email}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, email: event.target.value }))
                  }
                  required
                />
                <Input
                  label="Temporary password"
                  type="password"
                  value={form.password}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, password: event.target.value }))
                  }
                  hint="At least 8 characters. The user must change it on first login."
                  required
                />
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-700">Role</span>
                  <select
                    value={form.role}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, role: event.target.value }))
                    }
                    className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="citizen">Citizen</option>
                    <option value="officer">Officer</option>
                    <option value="admin">Admin</option>
                  </select>
                </label>
                <Input
                  label="Phone (optional)"
                  value={form.phone}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, phone: event.target.value }))
                  }
                />
                {form.role === 'officer' && (
                  <>
                    <label className="block">
                      <span className="mb-1.5 block text-sm font-medium text-slate-700">
                        Department
                      </span>
                      <select
                        value={form.department_id}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            department_id: event.target.value,
                          }))
                        }
                        className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                        required
                      >
                        <option value="">Select department</option>
                        {departments.map((department) => (
                          <option key={department.id} value={department.id}>
                            {department.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Input
                      label="Employee code"
                      value={form.employee_code}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          employee_code: event.target.value,
                        }))
                      }
                      required
                    />
                  </>
                )}
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.must_change_password}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      must_change_password: event.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                Require password change on first login
              </label>

              {formError && <Alert tone="error">{formError}</Alert>}

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" onClick={() => setCreating(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Create account
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  )
}
