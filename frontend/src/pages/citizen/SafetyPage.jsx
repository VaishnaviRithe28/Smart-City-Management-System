import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Camera,
  Clock,
  Loader2,
  MapPin,
  PhoneCall,
  Plus,
  Pencil,
  Star,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Trash2,
  X,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  Input,
  Spinner,
  Textarea,
} from '../../components/ui/index.jsx'
import MapPicker from '../../components/complaints/MapPicker.jsx'
import SafetyImage from '../../components/safety/SafetyImage.jsx'
import { useToast } from '../../hooks/useToast.js'
import { getApiMessage } from '../../services/api.js'
import {
  cancelSos,
  createEmergencyContact,
  deleteEmergencyContact,
  listEmergencyContacts,
  updateEmergencyContact,
  createSafetyReport,
  createSos,
  listMySos,
  listSafetyCategories,
  listSafetyReports,
} from '../../services/safetyService.js'
import { formatDateTime, timeAgo } from '../../lib/complaintMeta.jsx'

const REPORT_STATUS = {
  reported: { label: 'Reported', tone: 'amber' },
  under_review: { label: 'Under review', tone: 'blue' },
  resolved: { label: 'Resolved', tone: 'teal' },
}

const SOS_STATUS = {
  active: { label: 'Active', tone: 'rose' },
  acknowledged: { label: 'Acknowledged', tone: 'amber' },
  resolved: { label: 'Resolved', tone: 'teal' },
  cancelled: { label: 'Cancelled', tone: 'slate' },
}

const MAX_PHOTOS = 5

export default function SafetyPage() {
  const toast = useToast()

  const [categories, setCategories] = useState([])
  const [reports, setReports] = useState([])
  const [reportsLoading, setReportsLoading] = useState(true)
  const [reportsError, setReportsError] = useState('')
  const [sosHistory, setSosHistory] = useState([])
  const [sosLoading, setSosLoading] = useState(true)
  const [sosError, setSosError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [emergencyContacts, setEmergencyContacts] = useState([])
  const [contactForm, setContactForm] = useState({ name: '', phone: '', relationship_label: '', is_primary: false, sms_consent: false })
  const [editingContactId, setEditingContactId] = useState(null)
  const [contactSaving, setContactSaving] = useState(false)
  const [contactsError, setContactsError] = useState('')

  const [form, setForm] = useState({
    category: '',
    description: '',
    address: '',
    anonymous: false,
    location: null,
  })
  const [files, setFiles] = useState([])
  const [fileInputKey, setFileInputKey] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  const [sosSubmitting, setSosSubmitting] = useState(false)
  const [sosFormError, setSosFormError] = useState('')
  const [cancellingId, setCancellingId] = useState(null)

  useEffect(() => {
    let active = true
    listEmergencyContacts()
      .then((result) => { if (active) setEmergencyContacts(result.items ?? []) })
      .catch((requestError) => { if (active) setContactsError(getApiMessage(requestError, 'Could not load emergency contacts.')) })
    return () => { active = false }
  }, [reloadKey])

  useEffect(() => {
    let active = true
    Promise.all([listSafetyCategories(), listSafetyReports({ size: 50 })])
      .then(([categoryRows, reportRows]) => {
        if (!active) return
        setCategories(categoryRows)
        setReports(reportRows.items ?? [])
      })
      .catch((requestError) => {
        if (active) {
          setReportsError(
            getApiMessage(requestError, 'Could not load your safety reports.'),
          )
        }
      })
      .finally(() => {
        if (active) setReportsLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadKey])

  useEffect(() => {
    let active = true
    setSosLoading(true)
    setSosError('')
    listMySos({ size: 20 })
      .then((result) => {
        if (active) setSosHistory(result.items ?? [])
      })
      .catch((requestError) => {
        if (active) setSosError(getApiMessage(requestError, 'Could not load SOS history.'))
      })
      .finally(() => {
        if (active) setSosLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadKey])

  const openSos = useMemo(
    () => sosHistory.filter((event) => ['active', 'acknowledged'].includes(event.status)),
    [sosHistory],
  )

  useEffect(() => {
    if (openSos.length === 0) return undefined
    const refreshTimer = window.setInterval(() => setReloadKey((value) => value + 1), 10000)
    return () => window.clearInterval(refreshTimer)
  }, [openSos.length])

  async function getQuickLocation() {
    if (!navigator.geolocation) return null

    // Use a recent cached fix when available. Do not keep an emergency request
    // waiting indefinitely for GPS; after 2.5 seconds, send SOS without location.
    return new Promise((resolve) => {
      let settled = false
      const finish = (value) => {
        if (settled) return
        settled = true
        clearTimeout(timeoutId)
        resolve(value)
      }
      const timeoutId = setTimeout(() => finish(null), 2500)
      navigator.geolocation.getCurrentPosition(
        (position) => finish({
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
        }),
        () => finish(null),
        { enableHighAccuracy: true, maximumAge: 120000, timeout: 2500 },
      )
    })
  }

  async function handleSendSos() {
    if (sosSubmitting) return
    setSosSubmitting(true)
    setSosFormError('')
    try {
      const location = await getQuickLocation()
      const createdSos = await createSos({
        latitude: location?.lat ?? null,
        longitude: location?.lng ?? null,
        address: null,
        message: null,
      })
      const contactAlerts = createdSos.contact_notifications ?? []
      const queuedCount = contactAlerts.filter((item) => item.sms_status === 'pending').length
      const smsSummary = createdSos.contact_notifications?.some((item) => item.demo_ack_url)
        ? `${contactAlerts.length} opted-in contact alert(s) queued for SMS simulation (no real SMS sent). Refresh SOS history after the worker runs to open the demo acknowledgement links.`
        : queuedCount
          ? `${queuedCount} opted-in emergency contact SMS alert(s) queued. Check the SOS history for delivery and acknowledgement status.`
          : contactAlerts.length
          ? 'Emergency contact SMS could not be submitted. Check gateway configuration and contact consent.'
          : 'No opted-in SMS contacts were available. Women Safety Cell staff and administrators were notified in the platform.'
      toast.success(`${location ? 'SOS created with your recent location. ' : 'SOS created; location was unavailable. '}${smsSummary}`)
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      const message = getApiMessage(requestError, 'Could not send the SOS alert.')
      setSosFormError(message)
      toast.error(message)
    } finally {
      setSosSubmitting(false)
    }
  }

  async function handleCancelSos(eventId) {
    setCancellingId(eventId)
    try {
      await cancelSos(eventId)
      toast.success('SOS cancelled. If you are still in danger, trigger it again immediately.')
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      toast.error(getApiMessage(requestError, 'Could not cancel this SOS.'))
    } finally {
      setCancellingId(null)
    }
  }

  async function handleSaveContact(event) {
    event.preventDefault()
    setContactsError('')
    setContactSaving(true)
    try {
      const payload = {
        ...contactForm,
        name: contactForm.name.trim(),
        phone: contactForm.phone.trim(),
        relationship_label: contactForm.relationship_label.trim() || null,
      }
      if (editingContactId) {
        await updateEmergencyContact(editingContactId, payload)
        toast.success('Emergency contact updated.')
      } else {
        await createEmergencyContact(payload)
        toast.success('Emergency contact saved.')
      }
      setContactForm({ name: '', phone: '', relationship_label: '', is_primary: false, sms_consent: false })
      setEditingContactId(null)
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      const message = getApiMessage(requestError, 'Could not save emergency contact.')
      setContactsError(message)
      toast.error(message)
    } finally {
      setContactSaving(false)
    }
  }

  function startEditContact(contact) {
    setEditingContactId(contact.id)
    setContactForm({
      name: contact.name,
      phone: contact.phone,
      relationship_label: contact.relationship_label ?? '',
      is_primary: contact.is_primary,
      sms_consent: contact.sms_consent ?? false,
    })
  }

  async function handleDeleteContact(contactId) {
    try {
      await deleteEmergencyContact(contactId)
      toast.success('Emergency contact deleted.')
      setReloadKey((value) => value + 1)
      if (editingContactId === contactId) {
        setEditingContactId(null)
        setContactForm({ name: '', phone: '', relationship_label: '', is_primary: false, sms_consent: false })
      }
    } catch (requestError) {
      toast.error(getApiMessage(requestError, 'Could not delete emergency contact.'))
    }
  }

  function handleFiles(event) {
    const picked = Array.from(event.target.files ?? [])
    setFormError('')
    if (picked.length > MAX_PHOTOS) {
      setFormError(`Attach at most ${MAX_PHOTOS} photographs.`)
    }
    setFiles(picked.slice(0, MAX_PHOTOS))
  }

  function clearFile(index) {
    setFiles((current) => current.filter((_, position) => position !== index))
    setFileInputKey((value) => value + 1)
  }

  async function handleSubmitReport(event) {
    event.preventDefault()
    setFormError('')
    if (!form.category) {
      setFormError('Choose the type of safety concern.')
      return
    }
    if (form.description.trim().length < 5) {
      setFormError('Describe the concern in at least a few words.')
      return
    }
    setSubmitting(true)
    try {
      await createSafetyReport({
        category: form.category,
        description: form.description.trim(),
        address: form.address.trim() || undefined,
        latitude: form.location?.lat,
        longitude: form.location?.lng,
        is_anonymous: form.anonymous,
        files,
      })
      toast.success('Safety report submitted to the Women Safety Cell.')
      setForm({
        category: '',
        description: '',
        address: '',
        anonymous: false,
        location: null,
      })
      setFiles([])
      setFileInputKey((value) => value + 1)
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      const message = getApiMessage(requestError, 'Could not submit the safety report.')
      setFormError(message)
      toast.error(message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-navy-900 p-6 text-white sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex items-start gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-rose-500/20 text-rose-300">
              <ShieldAlert className="h-6 w-6" />
            </span>
            <div>
              <h1 className="text-2xl font-bold">Women Safety</h1>
              <p className="mt-1 max-w-2xl text-sm text-slate-300">
                A private channel to the Women Safety Cell. Use SOS for an emergency and
                the non-emergency form for unsafe places, poor lighting, or harassment
                reports that need municipal follow-up.
              </p>
            </div>
          </div>
          <Badge tone="rose" className="bg-rose-500/15 text-rose-200">
            Restricted data handling
          </Badge>
        </div>
      </section>

      <Alert tone="warning">
        <span className="flex items-start gap-2">
          <PhoneCall className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            If you are in immediate danger, call your local emergency number first. The SOS
            button alerts Women Safety Cell staff and administrators inside this platform,
            but it does not replace police, ambulance, or fire services.
          </span>
        </span>
      </Alert>

      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-navy-950">
              <PhoneCall className="h-5 w-5 text-rose-600" /> Emergency contacts
            </h2>
            <p className="mt-1 text-sm text-slate-600">Save trusted people in advance. With their permission, they receive an SOS SMS and a link to acknowledge it. You can manage up to 5 contacts.</p>
          </div>
          <Badge tone="blue">Private to your account</Badge>
        </div>
        {contactsError && <Alert tone="danger" className="mt-3">{contactsError}</Alert>}
        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.9fr)]">
          <div className="space-y-2">
            {emergencyContacts.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-500">No emergency contacts saved yet.</p>
            ) : emergencyContacts.map((contact) => (
              <div key={contact.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{contact.name} {contact.is_primary && <Badge tone="teal">Primary</Badge>}</p>
                  <p className="text-sm text-slate-600">{contact.phone}{contact.relationship_label ? ` · ${contact.relationship_label}` : ''}</p><p className="text-xs text-slate-500">SMS consent: {contact.sms_consent ? 'Confirmed' : 'Not confirmed'}</p>
                </div>
                <div className="flex gap-1">
                  <Button variant="secondary" className="px-3 py-2" onClick={() => startEditContact(contact)} aria-label={`Edit ${contact.name}`}><Pencil className="h-4 w-4" /></Button>
                  <Button variant="secondary" className="px-3 py-2" onClick={() => handleDeleteContact(contact.id)} aria-label={`Delete ${contact.name}`}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
            ))}
          </div>
          <form onSubmit={handleSaveContact} className="space-y-3 rounded-lg bg-slate-50 p-4">
            <h3 className="font-semibold text-slate-900">{editingContactId ? 'Edit contact' : 'Add a contact'}</h3>
            <Input label="Contact name" value={contactForm.name} onChange={(event) => setContactForm((current) => ({ ...current, name: event.target.value }))} required placeholder="Full name" />
            <Input label="Mobile number" value={contactForm.phone} onChange={(event) => setContactForm((current) => ({ ...current, phone: event.target.value }))} required placeholder="e.g. +91 9876543210" />
            <Input label="Relationship (optional)" value={contactForm.relationship_label} onChange={(event) => setContactForm((current) => ({ ...current, relationship_label: event.target.value }))} placeholder="Family, friend, colleague" />
            <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" className="mt-1" required checked={contactForm.sms_consent} onChange={(event) => setContactForm((current) => ({ ...current, sms_consent: event.target.checked }))} /><span>I have this contact's permission to receive emergency SOS SMS alerts and acknowledgement links.</span></label>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={contactForm.is_primary} onChange={(event) => setContactForm((current) => ({ ...current, is_primary: event.target.checked }))} />
              <Star className="h-4 w-4 text-amber-500" /> Set as primary contact
            </label>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={contactSaving || (!editingContactId && emergencyContacts.length >= 5)}>
                {contactSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                {editingContactId ? 'Save changes' : 'Add contact'}
              </Button>
              {editingContactId && <Button type="button" variant="secondary" onClick={() => { setEditingContactId(null); setContactForm({ name: '', phone: '', relationship_label: '', is_primary: false, sms_consent: false }) }}>Cancel</Button>}
            </div>
            {!editingContactId && emergencyContacts.length >= 5 && <p className="text-xs text-slate-500">You have reached the 5-contact limit.</p>}
          </form>
        </div>
      </Card>

      {openSos.length > 0 && (
        <div className="space-y-3">
          {openSos.map((event) => (
            <Card key={event.id} className="border-rose-300 bg-rose-50 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-rose-600 text-white">
                    <Siren className="h-5 w-5 animate-pulse" />
                  </span>
                  <div>
                    <p className="font-bold text-rose-900">
                      {event.status === 'active'
                        ? 'Your SOS is active'
                        : 'Your SOS has been acknowledged'}
                    </p>
                    <p className="text-sm text-rose-800">
                      {event.public_id} · raised {timeAgo(event.created_at)}
                      {event.address ? ` · ${event.address}` : ''}
                    </p>
                    <p className="mt-1 text-xs text-rose-700">
                      Exact coordinates are hidden here and visible only to authorised
                      safety staff.
                    </p>
                    {event.contact_notifications?.length > 0 && (
                      <div className="mt-2 space-y-1 text-xs text-rose-800">
                        <p className="font-semibold">Emergency contact responses</p>
                        {event.contact_notifications.map((item, index) => (
                          <div key={`${event.id}-${index}`} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span>{item.contact_name}: {item.response === 'can_help' ? 'Can help' : item.response === 'cannot_help' ? 'Cannot help — escalation continues' : item.sms_status.replaceAll('_', ' ')}</span>
                            {item.sms_status === 'simulated' && item.demo_ack_url && (
                              <div className="mt-1 w-full rounded-md border border-amber-300 bg-amber-50 p-2 text-amber-950">
                                <p className="font-semibold">Simulated SMS preview — not sent to a phone</p>
                                <p className="mt-1 break-words">{item.demo_message_preview}</p>
                                <a
                                  href={item.demo_ack_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="mt-1 inline-block font-semibold underline underline-offset-2"
                                >
                                  Open demo acknowledgement
                                </a>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {event.contact_escalated_at && <p className="mt-1 text-xs font-semibold text-rose-800">No emergency contact acknowledged in time; an urgent Women Safety Cell escalation was triggered.</p>}
                  </div>
                </div>
                <Button
                  variant="secondary"
                  onClick={() => handleCancelSos(event.id)}
                  disabled={cancellingId === event.id}
                >
                  {cancellingId === event.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <X className="h-4 w-4" />
                  )}
                  Cancel SOS
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Card className="overflow-hidden border-rose-200">
        <div className="grid gap-0 md:grid-cols-[minmax(0,1fr)_320px]">
          <div className="p-6 sm:p-7">
            <h2 className="flex items-center gap-2 text-xl font-bold text-navy-950">
              <Siren className="h-5 w-5 text-rose-600" />
              Emergency SOS
            </h2>
            <p className="mt-2 max-w-xl text-sm text-slate-600">
              Triggering an SOS creates an emergency alert with your current location (if
              permitted) and notifies the Women Safety Cell and administrators immediately.
              It is handled separately from civic complaint assignment.
            </p>
            <div className="mt-5 space-y-3">
              <button
                type="button"
                onClick={handleSendSos}
                disabled={sosSubmitting}
                className="focus-ring inline-flex w-full items-center justify-center gap-3 rounded-xl bg-rose-600 px-6 py-5 text-lg font-bold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto"
              >
                {sosSubmitting ? (
                  <Loader2 className="h-6 w-6 animate-spin" />
                ) : (
                  <Siren className="h-6 w-6" />
                )}
                {sosSubmitting ? 'Sending SOS…' : 'Send SOS now'}
              </button>
              <p className="text-xs text-slate-600">
                No emergency form is required. The app attempts to capture your location
                briefly; if location is unavailable, it still sends the SOS.
              </p>
              {sosFormError && (
                <p role="alert" className="text-sm font-medium text-rose-700">{sosFormError}</p>
              )}
              <a
                href="tel:112"
                className="focus-ring inline-flex items-center gap-2 rounded-lg border border-rose-300 px-4 py-2 text-sm font-semibold text-rose-800 hover:bg-rose-50"
              >
                <PhoneCall className="h-4 w-4" />
                Call India emergency helpline 112
              </a>
            </div>
          </div>

          <div className="border-t border-rose-100 bg-rose-50/60 p-6 md:border-l md:border-t-0">
            <h3 className="flex items-center gap-2 text-sm font-bold text-rose-900">
              <ShieldCheck className="h-4 w-4" />
              How SOS is handled
            </h3>
            <ul className="mt-3 space-y-2 text-xs leading-5 text-rose-900/80">
              <li>• Separate emergency workflow, never part of officer task optimization.</li>
              <li>• Exact coordinates visible only to Women Safety Cell staff and admins.</li>
              <li>• You can cancel an accidental SOS while it is still open.</li>
              <li>• You receive a notification when staff acknowledge or resolve it.</li>
            </ul>
          </div>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-xl font-bold text-navy-950">
            <ShieldAlert className="h-5 w-5 text-rose-600" />
            Report a safety concern
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            For non-emergency concerns such as poor lighting, isolated areas, or repeated
            harassment. Reports go to the Women Safety Cell for review.
          </p>

          <form onSubmit={handleSubmitReport} className="mt-4 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">
                Type of concern
              </span>
              <select
                value={form.category}
                onChange={(event) =>
                  setForm((current) => ({ ...current, category: event.target.value }))
                }
                className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
              >
                <option value="">Select a category</option>
                {categories.map((category) => (
                  <option key={category.value} value={category.value}>
                    {category.label}
                  </option>
                ))}
              </select>
            </label>

            <Textarea
              label="What happened or what is unsafe?"
              rows={4}
              value={form.description}
              onChange={(event) =>
                setForm((current) => ({ ...current, description: event.target.value }))
              }
              placeholder="Describe the location, time of day, and concern. Do not include unnecessary personal information."
            />

            <Input
              label="Address or landmark (optional)"
              value={form.address}
              onChange={(event) =>
                setForm((current) => ({ ...current, address: event.target.value }))
              }
              placeholder="Street, landmark, or area name"
              hint="Address is shared with Women Safety Cell staff and remains hidden from public pages."
            />

            <div>
              <p className="mb-1.5 text-sm font-medium text-slate-700">
                Pin the location (optional)
              </p>
              <MapPicker
                value={form.location}
                onChange={(value) =>
                  setForm((current) => ({ ...current, location: value }))
                }
                height={220}
              />
              <p className="mt-1 text-xs text-slate-500">
                Exact coordinates are visible only to authorised Women Safety Cell staff.
                You will never see them published publicly.
              </p>
            </div>

            <div>
              <span className="mb-1.5 block text-sm font-medium text-slate-700">
                Photographs (optional, up to {MAX_PHOTOS})
              </span>
              <label className="focus-ring inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                <Camera className="h-4 w-4" />
                Select photos
                <input
                  key={fileInputKey}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="sr-only"
                  onChange={handleFiles}
                />
              </label>
              {files.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {files.map((file, index) => (
                    <li
                      key={`${file.name}-${index}`}
                      className="flex items-center justify-between gap-2 rounded-md bg-slate-50 px-3 py-1.5 text-xs text-slate-600"
                    >
                      <span className="truncate">{file.name}</span>
                      <button
                        type="button"
                        onClick={() => clearFile(index)}
                        className="focus-ring rounded p-1 text-slate-500 hover:bg-slate-200"
                        aria-label={`Remove ${file.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.anonymous}
                onChange={(event) =>
                  setForm((current) => ({ ...current, anonymous: event.target.checked }))
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <span>
                Submit anonymously to staff
                <span className="block text-xs text-slate-500">
                  Staff still see the report, but your name is hidden from the report view.
                </span>
              </span>
            </label>

            {formError && <Alert tone="error">{formError}</Alert>}

            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Submit safety report
            </Button>
          </form>
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-navy-950">
              <ShieldCheck className="h-4 w-4 text-teal-600" />
              Privacy commitments
            </h3>
            <ul className="mt-3 space-y-2 text-xs leading-5 text-slate-600">
              <li>• Safety reports and SOS events use a separate workflow from civic complaints.</li>
              <li>• Exact coordinates are never returned to public or unrelated staff views.</li>
              <li>• Only the Women Safety Cell and administrators can see private locations.</li>
              <li>• Officer workload optimization never includes SOS events or safety reports.</li>
              <li>• You can see your own reports and SOS history, but not exact coordinates.</li>
            </ul>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-navy-950">My SOS history</h3>
              <span className="text-xs text-slate-500">{sosHistory.length} total</span>
            </div>
            {sosError && (
              <p className="mt-2 text-sm text-rose-600">{sosError}</p>
            )}
            {sosLoading ? (
              <div className="mt-3">
                <Spinner label="Loading SOS history" />
              </div>
            ) : sosHistory.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">
                You have not triggered an SOS from this account.
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {sosHistory.map((event) => {
                  const meta = SOS_STATUS[event.status] ?? {
                    label: event.status,
                    tone: 'slate',
                  }
                  return (
                    <li key={event.id} className="rounded-lg border border-slate-200 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-600">
                          {event.public_id}
                        </span>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatDateTime(event.created_at)}
                        {event.address ? ` · ${event.address}` : ''}
                      </p>
                      {event.admin_notes && event.status === 'resolved' && (
                        <p className="mt-1 text-xs text-slate-600">{event.admin_notes}</p>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-navy-950">My safety reports</h2>
          <span className="text-xs text-slate-500">
            {reports.length} report{reports.length === 1 ? '' : 's'}
          </span>
        </div>
        {reportsError && (
          <div className="mt-3">
            <Alert tone="error">{reportsError}</Alert>
          </div>
        )}
        {reportsLoading ? (
          <div className="mt-4 flex justify-center py-8">
            <Spinner label="Loading safety reports" />
          </div>
        ) : reports.length === 0 ? (
          <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
            You have not submitted a safety report yet.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {reports.map((report) => {
              const meta = REPORT_STATUS[report.status] ?? {
                label: report.status,
                tone: 'slate',
              }
              return (
                <div
                  key={report.id}
                  className="rounded-lg border border-slate-200 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                        <span className="text-xs font-semibold text-slate-500">
                          {report.public_id}
                        </span>
                        {report.is_anonymous && <Badge tone="slate">Anonymous</Badge>}
                      </div>
                      <p className="mt-2 text-sm font-semibold text-navy-950">
                        {report.category.replaceAll('_', ' ')}
                      </p>
                      <p className="mt-1 text-sm text-slate-600">{report.description}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5" />
                      {timeAgo(report.created_at)}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {report.address || 'No address provided'}
                    </span>
                    <span>Exact coordinates restricted</span>
                  </div>

                  {report.images?.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {report.images.map((image) => (
                        <SafetyImage
                          key={image.id}
                          reportId={report.id}
                          image={image}
                          className="h-20 w-20 rounded-lg object-cover"
                          placeholderClassName="h-20 w-20 rounded-lg"
                        />
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Card>
    </div>
  )
}
