import { useEffect, useRef, useState } from 'react'
import { Camera, Info, Loader2, Send, ShieldCheck, X } from 'lucide-react'
import {
  Alert,
  Button,
  Card,
  FieldError,
  Input,
  Textarea,
} from '../ui/index.jsx'
import { getApiMessage } from '../../services/api.js'
import {
  createComplaint,
  listCategories,
} from '../../services/complaintService.js'
import { SERVICES, serviceMeta } from '../../lib/complaintMeta.jsx'
import { useToast } from '../../hooks/useToast.js'
import MapPicker from './MapPicker.jsx'

const MAX_FILES = 5
const MAX_FILE_BYTES = 10 * 1024 * 1024

export default function ComplaintForm({
  defaultService = 'street_light',
  fixedService = false,
  onCreated,
}) {
  const toast = useToast()
  const fileInputRef = useRef(null)
  const [serviceType, setServiceType] = useState(defaultService)
  const [categories, setCategories] = useState([])
  const [loadingCategories, setLoadingCategories] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [issueType, setIssueType] = useState('')
  const [address, setAddress] = useState('')
  const [location, setLocation] = useState(null)
  const [files, setFiles] = useState([])
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const service = serviceMeta(serviceType)

  useEffect(() => {
    let active = true
    setLoadingCategories(true)
    setIssueType('')
    listCategories(serviceType)
      .then((rows) => {
        if (active) setCategories(rows ?? [])
      })
      .catch(() => {
        if (active) setCategories([])
      })
      .finally(() => {
        if (active) setLoadingCategories(false)
      })
    return () => {
      active = false
    }
  }, [serviceType])

  function handleFiles(event) {
    const selected = Array.from(event.target.files ?? [])
    const next = [...files]
    let error = ''

    for (const file of selected) {
      if (next.length >= MAX_FILES) {
        error = `You can attach up to ${MAX_FILES} images.`
        break
      }
      if (!file.type.startsWith('image/')) {
        error = 'Only image files can be attached.'
        continue
      }
      if (file.size > MAX_FILE_BYTES) {
        error = 'Each image must be 10 MB or smaller.'
        continue
      }
      if (next.some((item) => item.name === file.name && item.size === file.size)) {
        continue
      }
      next.push(file)
    }

    setFiles(next)
    setErrors((current) => ({ ...current, files: error }))
    event.target.value = ''
  }

  function removeFile(index) {
    setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))
  }

  function validate() {
    const next = {}
    if (title.trim().length < 3) next.title = 'Enter at least 3 characters.'
    if (description.trim().length < 5) {
      next.description = 'Describe the issue in at least 5 characters.'
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitError('')
    if (!validate()) return

    setSubmitting(true)
    try {
      const created = await createComplaint({
        service_type: serviceType,
        title: title.trim(),
        description: description.trim(),
        issue_type: issueType || undefined,
        address: address.trim() || undefined,
        latitude: location?.lat,
        longitude: location?.lng,
        files,
      })
      toast.success('Complaint submitted. AI triage has started.')
      onCreated?.(created)
    } catch (error) {
      const message = getApiMessage(error, 'Could not submit the complaint.')
      setSubmitError(message)
      toast.error(message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {submitError && <Alert tone="error">{submitError}</Alert>}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="space-y-4 p-5">
          {!fixedService && (
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">
                Service
              </span>
              <select
                value={serviceType}
                onChange={(event) => setServiceType(event.target.value)}
                className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
              >
                {SERVICES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
              <span className="mt-1 block text-xs text-slate-500">
                {service.description}
              </span>
            </label>
          )}

          <Input
            label="Title"
            placeholder={`Short summary, e.g. ${service.label} issue near the main road`}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            error={errors.title}
            maxLength={200}
            required
          />

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">
              Issue category
            </span>
            <select
              value={issueType}
              onChange={(event) => setIssueType(event.target.value)}
              disabled={loadingCategories || !categories.length}
              className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm disabled:bg-slate-50 disabled:text-slate-400"
            >
              <option value="">
                {loadingCategories
                  ? 'Loading categories…'
                  : 'Auto-detect with AI (recommended)'}
              </option>
              {categories.map((category) => (
                <option key={category.id} value={category.name}>
                  {category.name}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-slate-500">
              Leave this on auto-detect and the classifier will choose the category, severity,
              and priority from your description.
            </span>
          </label>

          <Textarea
            label="Description"
            rows={5}
            placeholder="What is wrong, where exactly, and how long has it been like this? Mention anything that makes it unsafe."
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            error={errors.description}
            maxLength={5000}
            required
          />

          <div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-700">
                Photographs (optional)
              </span>
              <span className="text-xs text-slate-500">
                {files.length}/{MAX_FILES}
              </span>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="focus-ring mt-2 flex w-full flex-col items-center gap-1 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-sm text-slate-600 hover:border-teal-400 hover:bg-teal-50"
            >
              <Camera className="h-5 w-5 text-teal-600" />
              <span className="font-medium">Attach up to {MAX_FILES} images</span>
              <span className="text-xs text-slate-500">JPEG, PNG, or WebP · 10 MB each</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleFiles}
            />
            <FieldError message={errors.files} />

            {files.length > 0 && (
              <ul className="mt-3 space-y-2">
                {files.map((file, index) => (
                  <li
                    key={`${file.name}-${file.size}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <span className="truncate text-slate-700">{file.name}</span>
                    <button
                      type="button"
                      onClick={() => removeFile(index)}
                      className="focus-ring rounded p-1 text-slate-400 hover:text-rose-600"
                      aria-label={`Remove ${file.name}`}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <div className="space-y-4">
          <Card className="space-y-3 p-5">
            <div>
              <h3 className="font-bold text-navy-950">Location</h3>
              <p className="text-xs text-slate-500">
                Optional, but it helps the right team find the issue and lets nearby
                recurrence checks run.
              </p>
            </div>
            <MapPicker value={location} onChange={setLocation} />
            <Input
              label="Address or landmark"
              placeholder="Street, building, or nearest landmark"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              maxLength={500}
            />
          </Card>

          <Card className="space-y-3 p-5">
            <p className="flex items-center gap-2 text-sm font-bold text-navy-950">
              <ShieldCheck className="h-4 w-4 text-teal-600" />
              How this works
            </p>
            <ul className="space-y-2 text-xs text-slate-600">
              <li className="flex gap-2">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                AI triage assigns a category, severity, priority, and SLA automatically.
              </li>
              <li className="flex gap-2">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                Photos are stored privately and shared only with the assigned department.
              </li>
              <li className="flex gap-2">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                You can follow every status change on the complaint timeline.
              </li>
            </ul>
          </Card>

          <Button type="submit" disabled={submitting} className="w-full">
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Submitting…
              </>
            ) : (
              <>
                <Send className="h-4 w-4" />
                Submit complaint
              </>
            )}
          </Button>
        </div>
      </div>
    </form>
  )
}
