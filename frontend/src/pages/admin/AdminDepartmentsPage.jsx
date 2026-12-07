import { useEffect, useState } from 'react'
import { Building2, Loader2, Pencil, Plus, RefreshCw, ShieldAlert, X } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  Input,
  Spinner,
  Textarea,
} from '../../components/ui/index.jsx'
import { useToast } from '../../hooks/useToast.js'
import { getApiMessage } from '../../services/api.js'
import {
  createDepartment,
  listAllDepartments,
  updateDepartment,
} from '../../services/departmentService.js'

const EMPTY_CREATE = { name: '', code: '', description: '' }

export default function AdminDepartmentsPage() {
  const toast = useToast()
  const [departments, setDepartments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const [creating, setCreating] = useState(false)
  const [createForm, setCreateForm] = useState(EMPTY_CREATE)
  const [editor, setEditor] = useState(null)
  const [editForm, setEditForm] = useState({ name: '', description: '', is_active: true })
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    listAllDepartments()
      .then((rows) => {
        if (active) setDepartments(rows)
      })
      .catch((requestError) => {
        if (active) setError(getApiMessage(requestError, 'Could not load departments.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadKey])

  function openEditor(department) {
    setEditor(department)
    setFormError('')
    setEditForm({
      name: department.name,
      description: department.description ?? '',
      is_active: department.is_active,
    })
  }

  async function handleCreate(event) {
    event.preventDefault()
    setFormError('')
    if (!createForm.name.trim() || !createForm.code.trim()) {
      setFormError('Department name and code are required.')
      return
    }
    setSaving(true)
    try {
      await createDepartment({
        name: createForm.name.trim(),
        code: createForm.code.trim(),
        description: createForm.description.trim() || null,
      })
      toast.success('Department created.')
      setCreating(false)
      setCreateForm(EMPTY_CREATE)
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      setFormError(getApiMessage(requestError, 'Could not create the department.'))
    } finally {
      setSaving(false)
    }
  }

  async function handleSave(event) {
    event.preventDefault()
    if (!editor) return
    setFormError('')
    if (!editForm.name.trim()) {
      setFormError('Department name is required.')
      return
    }
    setSaving(true)
    try {
      await updateDepartment(editor.id, {
        name: editForm.name.trim(),
        description: editForm.description.trim() || null,
        is_active: Boolean(editForm.is_active),
      })
      toast.success('Department updated.')
      setEditor(null)
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      setFormError(getApiMessage(requestError, 'Could not update the department.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-950">Departments</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage the departments used for complaint routing and officer assignment.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setReloadKey((value) => value + 1)}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" />
            New department
          </Button>
        </div>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <Alert tone="info">
        Inactive departments are hidden from citizen routing but kept for historical records.
        The Women Safety Cell is a restricted department; changes are audit-logged.
      </Alert>

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner label="Loading departments" />
        </div>
      ) : departments.length === 0 ? (
        <Card className="p-10 text-center text-slate-500">No departments recorded.</Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {departments.map((department) => (
            <Card key={department.id} className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-teal-50 text-teal-700">
                    {department.code === 'DEMO-WS' ? (
                      <ShieldAlert className="h-4.5 w-4.5" />
                    ) : (
                      <Building2 className="h-4.5 w-4.5" />
                    )}
                  </span>
                  <div>
                    <p className="font-bold text-navy-950">{department.name}</p>
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                      {department.code}
                    </p>
                  </div>
                </div>
                <Badge tone={department.is_active ? 'teal' : 'rose'}>
                  {department.is_active ? 'Active' : 'Inactive'}
                </Badge>
              </div>

              <p className="mt-3 line-clamp-3 flex-1 text-sm text-slate-600">
                {department.description || 'No description set.'}
              </p>

              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-600">
                  {department.officer_count} officer{department.officer_count === 1 ? '' : 's'}
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-600">
                  {department.active_officer_count} available
                </span>
                {department.code === 'DEMO-WS' && (
                  <Badge tone="rose">Restricted safety cell</Badge>
                )}
              </div>

              <Button variant="secondary" className="mt-4" onClick={() => openEditor(department)}>
                <Pencil className="h-4 w-4" />
                Edit department
              </Button>
            </Card>
          ))}
        </div>
      )}

      {creating && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-navy-950/50 p-4 sm:items-center">
          <Card className="my-8 w-full max-w-lg p-6">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-bold text-navy-950">Create department</h2>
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
              <Input
                label="Name"
                value={createForm.name}
                onChange={(event) =>
                  setCreateForm((current) => ({ ...current, name: event.target.value }))
                }
                required
              />
              <Input
                label="Code"
                value={createForm.code}
                onChange={(event) =>
                  setCreateForm((current) => ({ ...current, code: event.target.value }))
                }
                hint="Short unique code, for example PK-OPS."
                required
              />
              <Textarea
                label="Description"
                rows={3}
                value={createForm.description}
                onChange={(event) =>
                  setCreateForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
              />
              {formError && <Alert tone="error">{formError}</Alert>}
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" onClick={() => setCreating(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Create department
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {editor && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-navy-950/50 p-4 sm:items-center">
          <Card className="my-8 w-full max-w-lg p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-navy-950">Edit {editor.name}</h2>
                <p className="text-xs text-slate-500">Code {editor.code} cannot be changed.</p>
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
              <Input
                label="Name"
                value={editForm.name}
                onChange={(event) =>
                  setEditForm((current) => ({ ...current, name: event.target.value }))
                }
                required
              />
              <Textarea
                label="Description"
                rows={3}
                value={editForm.description}
                onChange={(event) =>
                  setEditForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
              />
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={editForm.is_active}
                  onChange={(event) =>
                    setEditForm((current) => ({
                      ...current,
                      is_active: event.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                Department is active
              </label>
              {formError && <Alert tone="error">{formError}</Alert>}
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
