import { useEffect, useMemo, useState } from 'react'
import {
  ClipboardList,
  Crosshair,
  Gauge,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  ScanLine,
  Search,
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
import CityMap from '../../components/maps/CityMap.jsx'
import { useToast } from '../../hooks/useToast.js'
import { getApiMessage } from '../../services/api.js'
import {
  analyzeParkingImage,
  createParkingZone,
  listParkingObservations,
  listParkingZones,
  updateParkingOccupancy,
  updateParkingZone,
} from '../../services/parkingService.js'
import { formatDateTime } from '../../lib/complaintMeta.jsx'

const DATA_SOURCES = [
  { value: 'manual', label: 'Manual count' },
  { value: 'computer_vision', label: 'Computer vision' },
  { value: 'demo', label: 'DEMO DATA' },
]

function occupancyTone(rate) {
  if (rate >= 85) return 'rose'
  if (rate >= 60) return 'amber'
  return 'teal'
}

const EMPTY_CREATE = {
  name: '',
  code: '',
  address: '',
  capacity: '',
  occupied_spaces: '0',
  hourly_rate: '',
  latitude: '',
  longitude: '',
}

export default function AdminParkingZonesPage() {
  const toast = useToast()
  const [zones, setZones] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const [editor, setEditor] = useState(null)
  const [editForm, setEditForm] = useState(EMPTY_CREATE)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  const [occupancyZone, setOccupancyZone] = useState(null)
  const [occupancyForm, setOccupancyForm] = useState({
    occupied_spaces: '0',
    data_source: 'manual',
    detected_vehicles: '',
    notes: '',
  })
  const [savingOccupancy, setSavingOccupancy] = useState(false)
  const [occupancyError, setOccupancyError] = useState('')

  const [analysisFile, setAnalysisFile] = useState(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [analysisResult, setAnalysisResult] = useState(null)
  const [analysisError, setAnalysisError] = useState('')

  const [observationsZone, setObservationsZone] = useState(null)
  const [observations, setObservations] = useState([])
  const [observationsLoading, setObservationsLoading] = useState(false)
  const [observationsError, setObservationsError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    listParkingZones({ active_only: false })
      .then((result) => {
        if (active) setZones(result.items ?? [])
      })
      .catch((requestError) => {
        if (active) {
          setError(getApiMessage(requestError, 'Could not load parking zones.'))
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadKey])

  useEffect(() => {
    if (!observationsZone) return undefined
    let active = true
    setObservationsLoading(true)
    setObservationsError('')
    listParkingObservations(observationsZone.id, 25)
      .then((rows) => {
        if (active) setObservations(rows)
      })
      .catch((requestError) => {
        if (active) {
          setObservationsError(
            getApiMessage(requestError, 'Could not load occupancy observations.'),
          )
        }
      })
      .finally(() => {
        if (active) setObservationsLoading(false)
      })
    return () => {
      active = false
    }
  }, [observationsZone, reloadKey])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return zones
    return zones.filter((zone) =>
      [zone.name, zone.code, zone.address]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term)),
    )
  }, [zones, search])

  const stats = useMemo(() => {
    const active = zones.filter((zone) => zone.is_active)
    return {
      zones: active.length,
      capacity: active.reduce((sum, zone) => sum + zone.capacity, 0),
      available: active.reduce((sum, zone) => sum + zone.available_spaces, 0),
    }
  }, [zones])

  const markers = useMemo(
    () =>
      filtered.map((zone) => ({
        id: zone.id,
        latitude: zone.latitude,
        longitude: zone.longitude,
        tone: occupancyTone(zone.occupancy_rate),
        title: zone.name,
        subtitle: `${zone.available_spaces} of ${zone.capacity} free`,
        detail: `${zone.occupancy_rate}% occupied · ${zone.data_source.replaceAll('_', ' ')}`,
      })),
    [filtered],
  )

  function openCreate() {
    setEditor({ mode: 'create' })
    setEditForm(EMPTY_CREATE)
    setSaveError('')
  }

  function openEdit(zone) {
    setEditor({ mode: 'edit', zone })
    setSaveError('')
    setEditForm({
      name: zone.name,
      code: zone.code,
      address: zone.address ?? '',
      capacity: String(zone.capacity),
      occupied_spaces: String(zone.occupied_spaces),
      hourly_rate: zone.hourly_rate != null ? String(zone.hourly_rate) : '',
      latitude: zone.latitude != null ? String(zone.latitude) : '',
      longitude: zone.longitude != null ? String(zone.longitude) : '',
    })
  }

  function openOccupancy(zone) {
    setOccupancyZone(zone)
    setOccupancyForm({
      occupied_spaces: String(zone.occupied_spaces),
      data_source: zone.data_source === 'demo' ? 'manual' : zone.data_source,
      detected_vehicles: String(zone.occupied_spaces),
      notes: '',
    })
    setOccupancyError('')
    setAnalysisFile(null)
    setAnalysisResult(null)
    setAnalysisError('')
  }

  function captureCurrentLocation() {
    if (!navigator.geolocation) {
      setSaveError('This browser does not support GPS location.');
      return;
    }
    setSaveError('');
    navigator.geolocation.getCurrentPosition(
      (position) => setEditForm((current) => ({
        ...current,
        latitude: position.coords.latitude.toFixed(6),
        longitude: position.coords.longitude.toFixed(6),
      })),
      () => setSaveError('Could not get GPS location. Allow location permission and try again.'),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  }

  async function handleSaveZone(event) {
    event.preventDefault()
    setSaveError('')
    if (!editForm.name.trim()) {
      setSaveError('Zone name is required.')
      return
    }
    if (editor?.mode === 'create' && !editForm.code.trim()) {
      setSaveError('Zone code is required.')
      return
    }
    setSaving(true)
    try {
      const latitude = editForm.latitude === '' ? null : Number(editForm.latitude)
      const longitude = editForm.longitude === '' ? null : Number(editForm.longitude)
      if (editor?.mode === 'create') {
        await createParkingZone({
          name: editForm.name.trim(),
          code: editForm.code.trim().toUpperCase(),
          address: editForm.address.trim() || null,
          capacity: Number(editForm.capacity || 0),
          occupied_spaces: Number(editForm.occupied_spaces || 0),
          hourly_rate: editForm.hourly_rate === '' ? null : Number(editForm.hourly_rate),
          latitude,
          longitude,
          data_source: 'manual',
        })
        toast.success('Parking zone created.')
      } else {
        await updateParkingZone(editor.zone.id, {
          name: editForm.name.trim(),
          address: editForm.address.trim() || null,
          capacity: Number(editForm.capacity || 0),
          hourly_rate: editForm.hourly_rate === '' ? null : Number(editForm.hourly_rate),
          is_active: editor.zone.is_active,
          latitude,
          longitude,
        })
        toast.success('Parking zone updated.')
      }
      setEditor(null)
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      const message = getApiMessage(requestError, 'Could not save the parking zone.')
      setSaveError(message)
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  async function handleToggleActive(zone) {
    try {
      await updateParkingZone(zone.id, { is_active: !zone.is_active })
      toast.success(zone.is_active ? 'Parking zone deactivated.' : 'Parking zone activated.')
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      toast.error(getApiMessage(requestError, 'Could not update the zone.'))
    }
  }

  async function handleAnalyzeImage() {
    if (!analysisFile) {
      setAnalysisError('Choose a parking photo first.')
      return
    }
    setAnalyzing(true)
    setAnalysisError('')
    setAnalysisResult(null)
    try {
      const result = await analyzeParkingImage(occupancyZone.id, analysisFile)
      setAnalysisResult(result)
      if (result.available) {
        const detected = Math.min(result.detected_vehicles, occupancyZone.capacity)
        setOccupancyForm((current) => ({
          ...current,
          occupied_spaces: String(detected),
          detected_vehicles: String(detected),
          data_source: 'computer_vision',
        }))
        setReloadKey((value) => value + 1)
        toast.success(
          `${result.detected_vehicles} vehicle(s) detected. The observation was recorded.`,
        )
      } else {
        toast.error(result.reason || 'Computer vision is not available right now.')
      }
    } catch (requestError) {
      const message = getApiMessage(requestError, 'Could not analyse the photo.')
      setAnalysisError(message)
      toast.error(message)
    } finally {
      setAnalyzing(false)
    }
  }

  async function handleSaveOccupancy(event) {
    event.preventDefault()
    setOccupancyError('')
    const occupied = Number(occupancyForm.occupied_spaces)
    if (!Number.isFinite(occupied) || occupied < 0) {
      setOccupancyError('Enter a valid occupied space count.')
      return
    }
    if (occupied > occupancyZone.capacity) {
      setOccupancyError(`Occupied spaces cannot exceed capacity (${occupancyZone.capacity}).`)
      return
    }
    setSavingOccupancy(true)
    try {
      await updateParkingOccupancy(occupancyZone.id, {
        occupied_spaces: occupied,
        data_source: occupancyForm.data_source,
        detected_vehicles:
          occupancyForm.detected_vehicles === ''
            ? occupied
            : Number(occupancyForm.detected_vehicles),
        notes: occupancyForm.notes.trim() || null,
      })
      toast.success('Occupancy updated and an observation recorded.')
      setOccupancyZone(null)
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      const message = getApiMessage(requestError, 'Could not update occupancy.')
      setOccupancyError(message)
      toast.error(message)
    } finally {
      setSavingOccupancy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-950">Parking Zones</h1>
          <p className="mt-1 text-sm text-slate-600">
            Create zones, update live occupancy, and review observation history. Demo
            records stay clearly labelled until a real count replaces them.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setReloadKey((value) => value + 1)}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            New zone
          </Button>
        </div>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <section className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-3xl font-bold text-navy-950">{stats.zones}</p>
          <p className="mt-1 text-xs font-medium text-slate-500">Active zones</p>
        </Card>
        <Card className="p-5">
          <p className="text-3xl font-bold text-navy-950">{stats.capacity}</p>
          <p className="mt-1 text-xs font-medium text-slate-500">Total capacity</p>
        </Card>
        <Card className="p-5">
          <p className="text-3xl font-bold text-teal-600">{stats.available}</p>
          <p className="mt-1 text-xs font-medium text-slate-500">Spaces available</p>
        </Card>
      </section>

      <Card className="p-4 sm:p-5">
        <label className="block max-w-md">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">
            Search zones
          </span>
          <span className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name, code, or address"
              className="focus-ring w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm"
            />
          </span>
        </label>
      </Card>

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner label="Loading parking zones" />
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
          <div className="space-y-3">
            {filtered.length === 0 ? (
              <Card className="p-8 text-center text-slate-500">
                No parking zones match this search.
              </Card>
            ) : (
              filtered.map((zone) => {
                const tone = occupancyTone(zone.occupancy_rate)
                return (
                  <Card key={zone.id} className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold text-navy-950">{zone.name}</p>
                          {!zone.is_active && <Badge tone="slate">Inactive</Badge>}
                          {zone.is_demo && <Badge tone="amber">DEMO DATA</Badge>}
                        </div>
                        <p className="text-xs text-slate-500">
                          {zone.code} · {zone.address || 'No address'}
                        </p>
                      </div>
                      <Badge tone={tone}>{zone.occupancy_rate}% occupied</Badge>
                    </div>

                    <div className="mt-3 grid gap-3 sm:grid-cols-4">
                      <Metric label="Capacity" value={zone.capacity} />
                      <Metric label="Occupied" value={zone.occupied_spaces} />
                      <Metric label="Available" value={zone.available_spaces} />
                      <Metric
                        label="Rate"
                        value={zone.hourly_rate != null ? `Rs ${zone.hourly_rate}` : '—'}
                      />
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Button variant="secondary" onClick={() => openOccupancy(zone)}>
                        <Gauge className="h-4 w-4" />
                        Update occupancy
                      </Button>
                      <Button variant="secondary" onClick={() => openEdit(zone)}>
                        <Pencil className="h-4 w-4" />
                        Edit
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => setObservationsZone(zone)}
                      >
                        <ClipboardList className="h-4 w-4" />
                        Observations
                      </Button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(zone)}
                        className="focus-ring ml-auto text-xs font-semibold text-slate-600 hover:text-teal-700"
                      >
                        {zone.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                    <p className="mt-2 text-xs text-slate-500">
                      Updated {formatDateTime(zone.last_updated_at)} · source{' '}
                      {zone.data_source.replaceAll('_', ' ')}
                    </p>
                  </Card>
                )
              })
            )}
          </div>

          <Card className="p-4">
            <h2 className="mb-3 font-bold text-navy-950">Occupancy map</h2>
            <CityMap
              markers={markers}
              height={520}
              emptyLabel="No mapped parking zones match this search."
            />
          </Card>
        </div>
      )}

      {observationsZone && (
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-bold text-navy-950">
                Observations · {observationsZone.name}
              </h2>
              <p className="text-xs text-slate-500">
                Most recent occupancy readings, newest first.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setObservationsZone(null)}
              className="focus-ring rounded-md p-1 text-slate-500 hover:bg-slate-100"
              aria-label="Close observations"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          {observationsError && (
            <p className="mt-2 text-sm text-rose-600">{observationsError}</p>
          )}
          {observationsLoading ? (
            <div className="mt-3">
              <Spinner label="Loading observations" />
            </div>
          ) : observations.length === 0 ? (
            <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
              No occupancy observations recorded yet.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Recorded</th>
                    <th className="px-3 py-2">Vehicles</th>
                    <th className="px-3 py-2">Occupancy</th>
                    <th className="px-3 py-2">Source</th>
                    <th className="px-3 py-2">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {observations.map((row) => (
                    <tr key={row.id}>
                      <td className="px-3 py-2 text-xs text-slate-500">
                        {formatDateTime(row.created_at)}
                      </td>
                      <td className="px-3 py-2">{row.detected_vehicles}</td>
                      <td className="px-3 py-2">
                        {Math.round(row.occupancy_estimate * 100)}%
                      </td>
                      <td className="px-3 py-2 capitalize text-slate-600">
                        {row.source.replaceAll('_', ' ')}
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-500">
                        {row.notes || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {editor && (
        <Modal
          title={editor.mode === 'create' ? 'Create parking zone' : 'Edit parking zone'}
          onClose={() => setEditor(null)}
        >
          <form onSubmit={handleSaveZone} className="space-y-3">
            <Input
              label="Zone name"
              value={editForm.name}
              onChange={(event) =>
                setEditForm((current) => ({ ...current, name: event.target.value }))
              }
            />
            {editor.mode === 'create' ? (
              <Input
                label="Zone code"
                value={editForm.code}
                onChange={(event) =>
                  setEditForm((current) => ({ ...current, code: event.target.value }))
                }
                hint="Letters, numbers, dash, or underscore. Stored uppercase."
              />
            ) : (
              <p className="text-xs text-slate-500">Code: {editor.zone.code}</p>
            )}
            <Input
              label="Address"
              value={editForm.address}
              onChange={(event) =>
                setEditForm((current) => ({ ...current, address: event.target.value }))
              }
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Capacity"
                type="number"
                min="0"
                value={editForm.capacity}
                onChange={(event) =>
                  setEditForm((current) => ({ ...current, capacity: event.target.value }))
                }
              />
              {editor.mode === 'create' ? (
                <Input
                  label="Occupied now"
                  type="number"
                  min="0"
                  value={editForm.occupied_spaces}
                  onChange={(event) =>
                    setEditForm((current) => ({
                      ...current,
                      occupied_spaces: event.target.value,
                    }))
                  }
                />
              ) : (
                <Input
                  label="Hourly rate (Rs)"
                  type="number"
                  min="0"
                  step="0.01"
                  value={editForm.hourly_rate}
                  onChange={(event) =>
                    setEditForm((current) => ({
                      ...current,
                      hourly_rate: event.target.value,
                    }))
                  }
                />
              )}
            </div>
            {editor.mode === 'create' && (
              <Input
                label="Hourly rate (Rs)"
                type="number"
                min="0"
                step="0.01"
                value={editForm.hourly_rate}
                onChange={(event) =>
                  setEditForm((current) => ({
                    ...current,
                    hourly_rate: event.target.value,
                  }))
                }
              />
            )}
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Latitude"
                type="number"
                step="any"
                min="-90"
                max="90"
                value={editForm.latitude}
                onChange={(event) =>
                  setEditForm((current) => ({ ...current, latitude: event.target.value }))
                }
              />
              <Input
                label="Longitude"
                type="number"
                step="any"
                min="-180"
                max="180"
                value={editForm.longitude}
                onChange={(event) =>
                  setEditForm((current) => ({ ...current, longitude: event.target.value }))
                }
              />
            </div>
            <Button type="button" variant="secondary" onClick={captureCurrentLocation}>
              <Crosshair className="h-4 w-4" /> Use current GPS location
            </Button>
            {saveError && <Alert tone="error">{saveError}</Alert>}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={() => setEditor(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {editor.mode === 'create' ? 'Create zone' : 'Save changes'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {occupancyZone && (
        <Modal
          title={`Update occupancy · ${occupancyZone.name}`}
          onClose={() => setOccupancyZone(null)}
        >
          <form onSubmit={handleSaveOccupancy} className="space-y-3">
            <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
              Capacity is {occupancyZone.capacity}. Recording a reading also creates an
              observation row for the zone history.
            </div>
            <div className="rounded-lg border border-dashed border-slate-300 p-3">
              <p className="text-sm font-semibold text-navy-950">AI photo analysis</p>
              <p className="mt-1 text-xs text-slate-500">
                Analyse a photo with the locally configured YOLO model. If no model is
                configured, manual counts still work and the analysis is skipped.
              </p>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => {
                  setAnalysisFile(event.target.files?.[0] ?? null)
                  setAnalysisResult(null)
                  setAnalysisError('')
                }}
                className="focus-ring mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-slate-700"
              />
              <Button
                type="button"
                variant="secondary"
                className="mt-2"
                onClick={handleAnalyzeImage}
                disabled={!analysisFile || analyzing}
              >
                {analyzing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ScanLine className="h-4 w-4" />
                )}
                Analyze photo
              </Button>
              {analysisError && (
                <p className="mt-2 text-xs text-rose-600">{analysisError}</p>
              )}
              {analysisResult && (
                <div className="mt-2 rounded-md bg-slate-50 p-2 text-xs text-slate-600">
                  <p className="font-medium text-slate-700">{analysisResult.summary}</p>
                  {analysisResult.available ? (
                    <p className="mt-1">
                      {analysisResult.detected_vehicles} vehicle(s) detected
                      {Object.keys(analysisResult.vehicle_counts || {}).length > 0
                        ? ` · ${Object.entries(analysisResult.vehicle_counts)
                            .map(([label, count]) => `${label}: ${count}`)
                            .join(', ')}`
                        : ''}
                    </p>
                  ) : (
                    <p className="mt-1 text-amber-700">
                      Detections were not applied. Manual entry is still available.
                    </p>
                  )}
                </div>
              )}
            </div>
            <Input
              label="Occupied spaces"
              type="number"
              min="0"
              max={occupancyZone.capacity}
              value={occupancyForm.occupied_spaces}
              onChange={(event) =>
                setOccupancyForm((current) => ({
                  ...current,
                  occupied_spaces: event.target.value,
                }))
              }
            />
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">
                Data source
              </span>
              <select
                value={occupancyForm.data_source}
                onChange={(event) =>
                  setOccupancyForm((current) => ({
                    ...current,
                    data_source: event.target.value,
                  }))
                }
                className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
              >
                {DATA_SOURCES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <Input
              label="Detected vehicles (optional)"
              type="number"
              min="0"
              value={occupancyForm.detected_vehicles}
              onChange={(event) =>
                setOccupancyForm((current) => ({
                  ...current,
                  detected_vehicles: event.target.value,
                }))
              }
            />
            <Textarea
              label="Notes (optional)"
              rows={2}
              value={occupancyForm.notes}
              onChange={(event) =>
                setOccupancyForm((current) => ({ ...current, notes: event.target.value }))
              }
              placeholder="Camera checkpoint, manual count, or verification note."
            />
            {occupancyError && <Alert tone="error">{occupancyError}</Alert>}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={() => setOccupancyZone(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingOccupancy}>
                {savingOccupancy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Save occupancy
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}

function Metric({ label, value }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="font-semibold text-navy-950">{value}</p>
    </div>
  )
}

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-navy-950/50 p-4 sm:items-center">
      <Card className="my-8 w-full max-w-lg p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold text-navy-950">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="focus-ring rounded-md p-1 text-slate-500 hover:bg-slate-100"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </Card>
    </div>
  )
}
