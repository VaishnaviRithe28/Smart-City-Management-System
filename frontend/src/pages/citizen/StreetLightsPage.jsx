import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Crosshair,
  Lightbulb,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Wrench,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  Spinner,
} from '../../components/ui/index.jsx'
import CityMap from '../../components/maps/CityMap.jsx'
import { getApiMessage } from '../../services/api.js'
import { listStreetLights } from '../../services/assetService.js'
import { formatDateTime } from '../../lib/complaintMeta.jsx'

const STATUS_META = {
  working: { label: 'Working', tone: 'teal', map: 'teal' },
  faulty: { label: 'Faulty', tone: 'rose', map: 'rose' },
  maintenance: { label: 'Maintenance', tone: 'amber', map: 'amber' },
  retired: { label: 'Retired', tone: 'slate', map: 'slate' },
}

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  ...Object.entries(STATUS_META).map(([value, meta]) => ({
    value,
    label: meta.label,
  })),
]

export default function StreetLightsPage() {
  const [lights, setLights] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [userLocation, setUserLocation] = useState(null)
  const [locationError, setLocationError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    listStreetLights({ size: 200 })
      .then((result) => {
        if (active) setLights(result.items ?? [])
      })
      .catch((requestError) => {
        if (active) {
          setError(
            getApiMessage(requestError, 'Could not load the street light inventory.'),
          )
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadKey])

  function locateMe() {
    setLocationError('');
    if (!navigator.geolocation) {
      setLocationError('This browser does not support location lookup.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => setUserLocation({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
      () => setLocationError('Location permission was denied or GPS is unavailable.'),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  }

  const counts = useMemo(() => {
    const base = { total: lights.length, working: 0, faulty: 0, maintenance: 0 }
    for (const light of lights) {
      if (light.status === 'working') base.working += 1
      else if (light.status === 'faulty') base.faulty += 1
      else if (light.status === 'maintenance') base.maintenance += 1
    }
    return base
  }, [lights])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return lights.filter((light) => {
      if (statusFilter && light.status !== statusFilter) return false
      if (!term) return true
      return [light.asset_code, light.pole_number, light.ward_name]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term))
    })
  }, [lights, search, statusFilter])

  const markers = useMemo(
    () =>
      filtered.map((light) => ({
        id: light.id,
        latitude: light.latitude,
        longitude: light.longitude,
        tone: STATUS_META[light.status]?.map ?? 'slate',
        title: light.asset_code,
        subtitle: `Pole ${light.pole_number ?? '—'} · ${STATUS_META[light.status]?.label ?? light.status}`,
        detail: light.ward_name ?? 'Ward not set',
      })),
    [filtered],
  )

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-navy-900 p-6 text-white sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex items-start gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-amber-400/15 text-amber-300">
              <Lightbulb className="h-6 w-6" />
            </span>
            <div>
              <h1 className="text-2xl font-bold">Smart Street Lights</h1>
              <p className="mt-1 max-w-2xl text-sm text-slate-300">
                Live inventory of city street lights with fault status and ward mapping.
                Report a dark lamp, damaged pole, or flickering light to the maintenance team.
              </p>
            </div>
          </div>
          <Link to="/citizen/complaints/new?service=street_light">
            <Button>
              <Plus className="h-4 w-4" />
              Report a street light
            </Button>
          </Link>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Street lights" value={counts.total} tone="text-navy-950" />
        <StatCard label="Working" value={counts.working} tone="text-teal-600" />
        <StatCard label="Faulty" value={counts.faulty} tone="text-rose-600" />
        <StatCard label="Under maintenance" value={counts.maintenance} tone="text-amber-600" />
      </section>

      {error && <Alert tone="error">{error}</Alert>}
      {locationError && <Alert tone="warning">{locationError}</Alert>}

      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-[220px] flex-1">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">
              Search
            </span>
            <span className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Asset code, pole number, or ward"
                className="focus-ring w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm"
              />
            </span>
          </label>
          <label>
            <span className="mb-1.5 block text-sm font-medium text-slate-700">
              Status
            </span>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="focus-ring rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <Button variant="secondary" onClick={locateMe}>
            <Crosshair className="h-4 w-4" />
            Locate me
          </Button>
          <Button variant="secondary" onClick={() => setReloadKey((value) => value + 1)}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
        </div>
      </Card>

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner label="Loading street lights" />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
          <Card className="p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-bold text-navy-950">Inventory map</h2>
              <span className="text-xs text-slate-500">
                {filtered.length} of {lights.length} shown
              </span>
            </div>
            <CityMap
              markers={markers}
              height={420}
              center={userLocation ? [userLocation.latitude, userLocation.longitude] : undefined}
              userLocation={userLocation}
              emptyLabel="No street lights match these filters."
            />
            <p className="mt-2 text-xs text-slate-500">
              {markers.filter((marker) => Number.isFinite(marker.latitude) && Number.isFinite(marker.longitude)).length} of {filtered.length} street lights have saved coordinates. Locate me centres the map on your device; it does not change street-light locations.
            </p>
            <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600">
              {Object.entries(STATUS_META).map(([value, meta]) => (
                <span key={value} className="inline-flex items-center gap-1.5">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      meta.tone === 'teal'
                        ? 'bg-teal-600'
                        : meta.tone === 'rose'
                          ? 'bg-rose-600'
                          : meta.tone === 'amber'
                            ? 'bg-amber-500'
                            : 'bg-slate-400'
                    }`}
                  />
                  {meta.label}
                </span>
              ))}
            </div>
          </Card>

          <div className="space-y-3">
            {filtered.length === 0 ? (
              <Card className="flex flex-col items-center gap-3 p-8 text-center">
                <Wrench className="h-6 w-6 text-slate-400" />
                <p className="font-semibold text-navy-950">No street lights found</p>
                <p className="text-sm text-slate-600">
                  Try clearing the search or status filter.
                </p>
              </Card>
            ) : (
              filtered.map((light) => {
                const meta = STATUS_META[light.status] ?? {
                  label: light.status,
                  tone: 'slate',
                }
                return (
                  <Card key={light.id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-bold text-navy-950">{light.asset_code}</p>
                        <p className="text-xs text-slate-500">
                          Pole {light.pole_number ?? '—'} · {light.lamp_type ?? 'Lamp type not set'}
                        </p>
                      </div>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {light.ward_name ?? 'Ward not set'}
                      </span>
                      <span>Inspected {formatDateTime(light.last_inspected_at)}</span>
                    </div>
                    {light.status === 'faulty' && (
                      <Link
                        to="/citizen/complaints/new?service=street_light"
                        className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Report this fault
                      </Link>
                    )}
                  </Card>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function StatCard({ label, value, tone }) {
  return (
    <Card className="p-5">
      <p className={`text-3xl font-bold ${tone}`}>{value}</p>
      <p className="mt-1 text-xs font-medium text-slate-500">{label}</p>
    </Card>
  )
}
