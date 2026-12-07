import { useEffect, useMemo, useState } from 'react'
import {
  Crosshair,
  Flower2,
  Lightbulb,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Trees,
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
  listCivicAssets,
  listGardens,
  listStreetLights,
  updateCivicAsset,
  updateGarden,
  updateStreetLight,
} from '../../services/assetService.js'
import { formatDateTime } from '../../lib/complaintMeta.jsx'

const TABS = [
  { value: 'street_lights', label: 'Street Lights', icon: Lightbulb },
  { value: 'gardens', label: 'Gardens', icon: Flower2 },
  { value: 'assets', label: 'Civic Assets', icon: Trees },
]

const LIGHT_STATUS = {
  working: { label: 'Working', tone: 'teal' },
  faulty: { label: 'Faulty', tone: 'rose' },
  maintenance: { label: 'Maintenance', tone: 'amber' },
  retired: { label: 'Retired', tone: 'slate' },
}

const CONDITION = {
  good: { label: 'Good', tone: 'teal' },
  fair: { label: 'Fair', tone: 'amber' },
  damaged: { label: 'Damaged', tone: 'rose' },
  out_of_service: { label: 'Out of service', tone: 'rose' },
}

const EMPTY_GARDEN = {
  name: '',
  description: '',
  area_sqm: '',
  facilities_benches: '',
  facilities_lights: '',
  facilities_playground: false,
}

export default function AdminAssetsPage() {
  const toast = useToast()
  const [tab, setTab] = useState('street_lights')
  const [lights, setLights] = useState([])
  const [gardens, setGardens] = useState([])
  const [assets, setAssets] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const [editor, setEditor] = useState(null)
  const [editForm, setEditForm] = useState({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    Promise.all([
      listStreetLights({ size: 200 }),
      listGardens({ size: 200 }),
      listCivicAssets({ size: 200 }),
    ])
      .then(([lightRows, gardenRows, assetRows]) => {
        if (!active) return
        setLights(lightRows.items ?? [])
        setGardens(gardenRows.items ?? [])
        setAssets(assetRows.items ?? [])
      })
      .catch((requestError) => {
        if (active) {
          setError(getApiMessage(requestError, 'Could not load the civic asset inventory.'))
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadKey])

  const term = search.trim().toLowerCase()

  const filteredLights = useMemo(
    () =>
      lights.filter((light) =>
        !term
          ? true
          : [light.asset_code, light.pole_number, light.ward_name, light.status]
              .filter(Boolean)
              .some((value) => String(value).toLowerCase().includes(term)),
      ),
    [lights, term],
  )

  const filteredGardens = useMemo(
    () =>
      gardens.filter((garden) =>
        !term
          ? true
          : [garden.name, garden.code, garden.ward_name]
              .filter(Boolean)
              .some((value) => String(value).toLowerCase().includes(term)),
      ),
    [gardens, term],
  )

  const filteredAssets = useMemo(
    () =>
      assets.filter((asset) =>
        !term
          ? true
          : [asset.name, asset.code, asset.asset_type, asset.garden_name, asset.condition]
              .filter(Boolean)
              .some((value) => String(value).toLowerCase().includes(term)),
      ),
    [assets, term],
  )

  function openEditor(type, record) {
    setEditor({ type, record })
    setSaveError('')
    if (type === 'street_light') {
      setEditForm({
        status: record.status,
        pole_number: record.pole_number ?? '',
        lamp_type: record.lamp_type ?? '',
        last_inspected_at: record.last_inspected_at
          ? record.last_inspected_at.slice(0, 16)
          : '',
        latitude: record.latitude != null ? String(record.latitude) : '',
        longitude: record.longitude != null ? String(record.longitude) : '',
      })
    } else if (type === 'garden') {
      setEditForm({
        ...EMPTY_GARDEN,
        name: record.name,
        description: record.description ?? '',
        area_sqm: record.area_sqm ?? '',
        facilities_benches: record.facilities?.benches ?? '',
        facilities_lights: record.facilities?.lights ?? '',
        facilities_playground: Boolean(record.facilities?.playground),
        latitude: record.latitude != null ? String(record.latitude) : '',
        longitude: record.longitude != null ? String(record.longitude) : '',
      })
    } else {
      setEditForm({
        condition: record.condition,
        description: record.description ?? '',
      })
    }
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

  async function handleSave(event) {
    event.preventDefault()
    if (!editor) return
    setSaving(true)
    setSaveError('')
    try {
      if (editor.type === 'street_light') {
        await updateStreetLight(editor.record.id, {
          status: editForm.status,
          pole_number: editForm.pole_number.trim() || null,
          lamp_type: editForm.lamp_type.trim() || null,
          last_inspected_at: editForm.last_inspected_at || null,
          latitude: editForm.latitude === '' ? null : Number(editForm.latitude),
          longitude: editForm.longitude === '' ? null : Number(editForm.longitude),
        })
      } else if (editor.type === 'garden') {
        if (!editForm.name.trim()) {
          setSaveError('Garden name is required.')
          setSaving(false)
          return
        }
        const facilities = { ...(editor.record.facilities ?? {}) }
        facilities.benches = editForm.facilities_benches
          ? Number(editForm.facilities_benches)
          : 0
        facilities.lights = editForm.facilities_lights
          ? Number(editForm.facilities_lights)
          : 0
        facilities.playground = Boolean(editForm.facilities_playground)
        await updateGarden(editor.record.id, {
          name: editForm.name.trim(),
          description: editForm.description.trim() || null,
          area_sqm: editForm.area_sqm === '' ? null : Number(editForm.area_sqm),
          facilities,
          latitude: editForm.latitude === '' ? null : Number(editForm.latitude),
          longitude: editForm.longitude === '' ? null : Number(editForm.longitude),
        })
      } else {
        await updateCivicAsset(editor.record.id, {
          condition: editForm.condition,
          description: editForm.description.trim() || null,
        })
      }
      toast.success('Asset updated.')
      setEditor(null)
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      const message = getApiMessage(requestError, 'Could not save the asset.')
      setSaveError(message)
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  const lightMarkers = useMemo(
    () =>
      filteredLights.map((light) => ({
        id: light.id,
        latitude: light.latitude,
        longitude: light.longitude,
        tone: LIGHT_STATUS[light.status]?.tone ?? 'slate',
        title: light.asset_code,
        subtitle: `${LIGHT_STATUS[light.status]?.label ?? light.status} · ${light.ward_name ?? 'No ward'}`,
        detail: light.pole_number ? `Pole ${light.pole_number}` : undefined,
      })),
    [filteredLights],
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-950">Civic Assets</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage street light status, garden details, and garden asset condition. Changes
            are audit-logged.
          </p>
        </div>
        <Button variant="secondary" onClick={() => setReloadKey((value) => value + 1)}>
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-[240px] flex-1">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">
              Search
            </span>
            <span className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Code, name, ward, or status"
                className="focus-ring w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm"
              />
            </span>
          </label>
          <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
            {TABS.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => setTab(value)}
                className={`focus-ring inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-semibold transition ${
                  tab === value
                    ? 'bg-white text-navy-950 shadow-sm'
                    : 'text-slate-600 hover:text-navy-950'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner label="Loading assets" />
        </div>
      ) : tab === 'street_lights' ? (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="font-bold text-navy-950">Street lights</h2>
              <span className="text-xs text-slate-500">
                {filteredLights.length} of {lights.length}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Asset</th>
                    <th className="px-4 py-3">Ward</th>
                    <th className="px-4 py-3">Lamp</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Inspected</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLights.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        No street lights match this search.
                      </td>
                    </tr>
                  ) : (
                    filteredLights.map((light) => (
                      <tr key={light.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-navy-950">{light.asset_code}</p>
                          <p className="text-xs text-slate-500">
                            Pole {light.pole_number ?? '—'}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {light.ward_name ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {light.lamp_type ?? '—'}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={LIGHT_STATUS[light.status]?.tone ?? 'slate'}>
                            {LIGHT_STATUS[light.status]?.label ?? light.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {formatDateTime(light.last_inspected_at)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openEditor('street_light', light)}
                            className="focus-ring inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-white"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="mb-3 font-bold text-navy-950">Street light map</h2>
            <CityMap
              markers={lightMarkers}
              height={480}
              emptyLabel="No mapped street lights match this search."
            />
          </Card>
        </div>
      ) : tab === 'gardens' ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredGardens.length === 0 ? (
            <Card className="p-8 text-center text-slate-500 md:col-span-2 xl:col-span-3">
              No gardens match this search.
            </Card>
          ) : (
            filteredGardens.map((garden) => (
              <Card key={garden.id} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-navy-950">{garden.name}</p>
                    <p className="text-xs text-slate-500">
                      {garden.code} · {garden.ward_name ?? 'No ward'}
                    </p>
                  </div>
                  <Badge tone="teal">{garden.asset_count} assets</Badge>
                </div>
                <p className="mt-2 line-clamp-3 flex-1 text-sm text-slate-600">
                  {garden.description || 'No description set.'}
                </p>
                <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-600">
                  <span className="rounded-md bg-slate-100 px-2 py-1">
                    Benches: {garden.facilities?.benches ?? 0}
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-1">
                    Lights: {garden.facilities?.lights ?? 0}
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-1">
                    Playground: {garden.facilities?.playground ? 'Yes' : 'No'}
                  </span>
                </div>
                <Button
                  variant="secondary"
                  className="mt-4"
                  onClick={() => openEditor('garden', garden)}
                >
                  <Pencil className="h-4 w-4" />
                  Edit garden
                </Button>
              </Card>
            ))
          )}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="font-bold text-navy-950">Civic assets</h2>
            <span className="text-xs text-slate-500">
              {filteredAssets.length} of {assets.length}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Asset</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Garden</th>
                  <th className="px-4 py-3">Condition</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAssets.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No civic assets match this search.
                    </td>
                  </tr>
                ) : (
                  filteredAssets.map((asset) => (
                    <tr key={asset.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-navy-950">{asset.name}</p>
                        <p className="text-xs text-slate-500">{asset.code}</p>
                      </td>
                      <td className="px-4 py-3 capitalize text-slate-600">
                        {asset.asset_type.replaceAll('_', ' ')}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {asset.garden_name ?? '—'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={CONDITION[asset.condition]?.tone ?? 'slate'}>
                          {CONDITION[asset.condition]?.label ?? asset.condition}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openEditor('civic_asset', asset)}
                          className="focus-ring inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-white"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {editor && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-navy-950/50 p-4 sm:items-center">
          <Card className="my-8 w-full max-w-lg p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-navy-950">
                  {editor.type === 'street_light'
                    ? `Edit ${editor.record.asset_code}`
                    : editor.type === 'garden'
                      ? `Edit ${editor.record.name}`
                      : `Edit ${editor.record.name}`}
                </h2>
                <p className="text-xs text-slate-500">
                  Changes are recorded in the audit log.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="focus-ring rounded-md p-1 text-slate-500 hover:bg-slate-100"
                aria-label="Close editor"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-3">
              {editor.type === 'street_light' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <Input label="Latitude" type="number" step="any" value={editForm.latitude ?? ''} onChange={(event) => setEditForm((current) => ({ ...current, latitude: event.target.value }))} />
                    <Input label="Longitude" type="number" step="any" value={editForm.longitude ?? ''} onChange={(event) => setEditForm((current) => ({ ...current, longitude: event.target.value }))} />
                  </div>
                  <Button type="button" variant="secondary" onClick={captureCurrentLocation}>
                    <Crosshair className="h-4 w-4" /> Use current GPS location
                  </Button>
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-slate-700">
                      Status
                    </span>
                    <select
                      value={editForm.status}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          status: event.target.value,
                        }))
                      }
                      className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                    >
                      {Object.entries(LIGHT_STATUS).map(([value, meta]) => (
                        <option key={value} value={value}>
                          {meta.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Input
                    label="Pole number"
                    value={editForm.pole_number}
                    onChange={(event) =>
                      setEditForm((current) => ({
                        ...current,
                        pole_number: event.target.value,
                      }))
                    }
                  />
                  <Input
                    label="Lamp type"
                    value={editForm.lamp_type}
                    onChange={(event) =>
                      setEditForm((current) => ({
                        ...current,
                        lamp_type: event.target.value,
                      }))
                    }
                  />
                  <Input
                    label="Last inspected"
                    type="datetime-local"
                    value={editForm.last_inspected_at}
                    onChange={(event) =>
                      setEditForm((current) => ({
                        ...current,
                        last_inspected_at: event.target.value,
                      }))
                    }
                  />
                </>
              )}

              {editor.type === 'garden' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <Input label="Latitude" type="number" step="any" value={editForm.latitude ?? ''} onChange={(event) => setEditForm((current) => ({ ...current, latitude: event.target.value }))} />
                    <Input label="Longitude" type="number" step="any" value={editForm.longitude ?? ''} onChange={(event) => setEditForm((current) => ({ ...current, longitude: event.target.value }))} />
                  </div>
                  <Button type="button" variant="secondary" onClick={captureCurrentLocation}>
                    <Crosshair className="h-4 w-4" /> Use current GPS location
                  </Button>
                  <Input
                    label="Garden name"
                    value={editForm.name}
                    onChange={(event) =>
                      setEditForm((current) => ({ ...current, name: event.target.value }))
                    }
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
                  <Input
                    label="Area (square metres)"
                    type="number"
                    min="0"
                    step="1"
                    value={editForm.area_sqm}
                    onChange={(event) =>
                      setEditForm((current) => ({
                        ...current,
                        area_sqm: event.target.value,
                      }))
                    }
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="Benches"
                      type="number"
                      min="0"
                      value={editForm.facilities_benches}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          facilities_benches: event.target.value,
                        }))
                      }
                    />
                    <Input
                      label="Lights"
                      type="number"
                      min="0"
                      value={editForm.facilities_lights}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          facilities_lights: event.target.value,
                        }))
                      }
                    />
                  </div>
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={editForm.facilities_playground}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          facilities_playground: event.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    Playground available
                  </label>
                </>
              )}

              {editor.type === 'civic_asset' && (
                <>
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-slate-700">
                      Condition
                    </span>
                    <select
                      value={editForm.condition}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          condition: event.target.value,
                        }))
                      }
                      className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                    >
                      {Object.entries(CONDITION).map(([value, meta]) => (
                        <option key={value} value={value}>
                          {meta.label}
                        </option>
                      ))}
                    </select>
                  </label>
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
                </>
              )}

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
