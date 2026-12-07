import { useEffect, useState } from 'react'
import { Loader2, Pencil, RefreshCw, Search, ShieldCheck, X } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  Input,
  Spinner,
} from '../../components/ui/index.jsx'
import { useToast } from '../../hooks/useToast.js'
import { getApiMessage } from '../../services/api.js'
import {
  listDepartments,
  listOfficers,
  updateOfficer,
} from '../../services/officerService.js'

const SERVICE_SKILLS = [
  { value: 'street_light', label: 'Street lights' },
  { value: 'garden', label: 'Gardens' },
  { value: 'parking', label: 'Parking' },
  { value: 'general', label: 'General civic' },
  { value: 'safety', label: 'Women Safety' },
]

export default function AdminOfficersPage() {
  const toast = useToast()
  const [filters, setFilters] = useState({
    search: '',
    department_id: '',
    is_available: '',
  })
  const [officers, setOfficers] = useState([])
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const [editor, setEditor] = useState(null)
  const [form, setForm] = useState({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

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
        const params = { page: 1, size: 100 }
        if (filters.search.trim()) params.search = filters.search.trim()
        if (filters.department_id) params.department_id = Number(filters.department_id)
        if (filters.is_available !== '') {
          params.is_available = filters.is_available === 'true'
        }
        listOfficers(params)
          .then((result) => {
            if (active) setOfficers(result.items ?? [])
          })
          .catch((requestError) => {
            if (active) {
              setError(getApiMessage(requestError, 'Could not load officers.'))
            }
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
  }, [filters, reloadKey])

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }))
  }

  function openEditor(officer) {
    setEditor(officer)
    setSaveError('')
    setForm({
      is_available: officer.is_available,
      max_active_assignments: officer.max_active_assignments,
      phone: officer.phone ?? '',
      skills: { ...(officer.skills ?? {}) },
    })
  }

  async function handleSave(event) {
    event.preventDefault()
    if (!editor) return
    setSaving(true)
    setSaveError('')
    try {
      const skills = {}
      for (const skill of SERVICE_SKILLS) {
        if (form.skills[skill.value]) skills[skill.value] = true
      }
      await updateOfficer(editor.id, {
        is_available: Boolean(form.is_available),
        max_active_assignments: Number(form.max_active_assignments),
        phone: form.phone.trim() || null,
        skills,
      })
      toast.success('Officer updated.')
      setEditor(null)
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      const message = getApiMessage(requestError, 'Could not update the officer.')
      setSaveError(message)
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-950">Officer directory</h1>
          <p className="mt-1 text-sm text-slate-600">
            Inspect workload, update availability and capacity, and tune skills used by
            assignment optimization.
          </p>
        </div>
        <Button variant="secondary" onClick={() => setReloadKey((value) => value + 1)}>
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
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
                placeholder="Name, email, or employee code"
                className="focus-ring w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm"
              />
            </span>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Department</span>
            <select
              value={filters.department_id}
              onChange={(event) => updateFilter('department_id', event.target.value)}
              className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="">All departments</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Availability</span>
            <select
              value={filters.is_available}
              onChange={(event) => updateFilter('is_available', event.target.value)}
              className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="">All</option>
              <option value="true">Available</option>
              <option value="false">Unavailable</option>
            </select>
          </label>
        </div>
      </Card>

      <div className="flex items-center justify-between text-sm text-slate-600">
        <span>{officers.length} officer{officers.length === 1 ? '' : 's'}</span>
        {loading && <Spinner label="Refreshing" />}
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Officer</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Workload</th>
                <th className="px-4 py-3">Skills</th>
                <th className="px-4 py-3">Availability</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!loading && officers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    No officers match these filters.
                  </td>
                </tr>
              ) : (
                officers.map((officer) => {
                  const activeSkills = SERVICE_SKILLS.filter(
                    (skill) => officer.skills?.[skill.value],
                  )
                  const atCapacity =
                    officer.active_assignments >= officer.max_active_assignments
                  return (
                    <tr key={officer.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-navy-950">{officer.full_name}</p>
                        <p className="text-xs text-slate-500">{officer.email}</p>
                        <p className="text-xs text-slate-400">
                          {officer.employee_code}
                          {officer.phone ? ` · ${officer.phone}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {officer.department_name ?? '—'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={atCapacity ? 'rose' : 'teal'}>
                          {officer.active_assignments} / {officer.max_active_assignments}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex max-w-[220px] flex-wrap gap-1">
                          {activeSkills.length === 0 ? (
                            <span className="text-xs text-slate-400">No skills set</span>
                          ) : (
                            activeSkills.map((skill) => (
                              <Badge key={skill.value} tone="slate">
                                {skill.label}
                              </Badge>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={officer.is_available ? 'teal' : 'rose'}>
                          {officer.is_available ? 'Available' : 'Unavailable'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openEditor(officer)}
                          className="focus-ring inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-white"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {editor && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-navy-950/50 p-4 sm:items-center">
          <Card className="my-8 w-full max-w-lg p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-navy-950">
                  <ShieldCheck className="h-5 w-5 text-teal-700" />
                  {editor.full_name}
                </h2>
                <p className="text-xs text-slate-500">
                  {editor.employee_code} · {editor.department_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="focus-ring rounded-md p-1 text-slate-500 hover:bg-slate-100"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Max active assignments"
                  type="number"
                  min="1"
                  max="100"
                  value={form.max_active_assignments}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      max_active_assignments: event.target.value,
                    }))
                  }
                />
                <Input
                  label="Phone"
                  value={form.phone}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, phone: event.target.value }))
                  }
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.is_available}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      is_available: event.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                Available for new assignments
              </label>

              <fieldset>
                <legend className="mb-1.5 block text-sm font-medium text-slate-700">
                  Service skills
                </legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {SERVICE_SKILLS.map((skill) => (
                    <label
                      key={skill.value}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(form.skills[skill.value])}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            skills: {
                              ...current.skills,
                              [skill.value]: event.target.checked,
                            },
                          }))
                        }
                        className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                      />
                      {skill.label}
                    </label>
                  ))}
                </div>
              </fieldset>

              {saveError && <Alert tone="error">{saveError}</Alert>}

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" onClick={() => setEditor(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Save changes
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  )
}
