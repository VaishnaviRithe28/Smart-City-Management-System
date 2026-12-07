import { useEffect, useMemo, useState } from 'react'
import { Layers, MapPin, RefreshCw } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  Spinner,
} from '../../components/ui/index.jsx'
import CityMap from '../../components/maps/CityMap.jsx'
import { getApiMessage } from '../../services/api.js'
import { getGisOverview } from '../../services/gisService.js'
import {
  PRIORITY_OPTIONS,
  SERVICE_OPTIONS,
  STATUS_OPTIONS,
} from '../../lib/complaintMeta.jsx'

const EMPTY_FILTERS = {
  service_type: '',
  status: '',
  priority: '',
  ward_id: '',
}

const TONE_DOT = {
  teal: 'bg-teal-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  blue: 'bg-blue-500',
  slate: 'bg-slate-400',
}

const LAYER_TITLES = {
  street_lights: 'Street lights',
  gardens: 'Gardens',
  parking: 'Parking zones',
  assets: 'Civic assets',
  complaints: 'Complaints',
  wards: 'Ward boundaries',
}

export default function CityGisPage() {
  const [overview, setOverview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [reloadKey, setReloadKey] = useState(0)
  const [selectedLayers, setSelectedLayers] = useState(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    const params = {}
    Object.entries(filters).forEach(([key, value]) => {
      if (value) params[key] = value
    })
    getGisOverview(params)
      .then((data) => {
        if (!active) return
        setOverview(data)
        setSelectedLayers(
          (current) => current ?? new Set(data.layers.map((layer) => layer.key)),
        )
      })
      .catch((requestError) => {
        if (active) {
          setError(getApiMessage(requestError, 'Could not load the city map.'))
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [filters, reloadKey])

  useEffect(() => {
    // Keep the ward filter valid for the current account and data set.
    if (!overview) return
    setFilters((current) => {
      if (!current.ward_id) return current
      const exists = overview.wards.some(
        (ward) => String(ward.id) === String(current.ward_id),
      )
      return exists ? current : { ...current, ward_id: '' }
    })
  }, [overview])

  const markers = useMemo(() => {
    if (!overview) return []
    return overview.features.filter(
      (feature) => !selectedLayers || selectedLayers.has(feature.layer),
    )
  }, [overview, selectedLayers])

  const polygons = useMemo(() => {
    if (!overview || !selectedLayers?.has('wards')) return []
    return overview.wards.flatMap((ward) =>
      ward.rings
        .filter((ring) => ring.length > 0)
        .map((ring, index) => ({
          id: `ward-${ward.id}-${index}`,
          rings: [ring],
          label: ward.name,
          detail: ward.code,
          tone: 'blue',
        })),
    )
  }, [overview, selectedLayers])

  const counts = useMemo(() => {
    const result = {}
    for (const layer of overview?.layers ?? []) {
      result[layer.key] = layer.count
    }
    return result
  }, [overview])

  const totalFeatures = useMemo(
    () =>
      (overview?.layers ?? [])
        .filter((layer) => layer.key !== 'wards')
        .reduce((sum, layer) => sum + layer.count, 0),
    [overview],
  )

  function toggleLayer(key) {
    setSelectedLayers((current) => {
      const next = new Set(current ?? [])
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }))
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-950">City GIS Map</h1>
          <p className="mt-1 text-sm text-slate-600">
            Asset markers use the coordinates saved in the database. Use the asset editor to capture GPS coordinates at the site. Women Safety reports and SOS events are never placed on this map.
          </p>
        </div>
        <Button variant="secondary" onClick={() => setReloadKey((value) => value + 1)}>
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Mapped features" value={totalFeatures} />
        <StatCard label="Complaint markers" value={counts.complaints ?? 0} />
        <StatCard label="Parking zones" value={counts.parking ?? 0} />
        <StatCard label="Ward boundaries" value={counts.wards ?? 0} />
      </section>

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <FilterSelect
            label="Complaint service"
            value={filters.service_type}
            onChange={(value) => updateFilter('service_type', value)}
            options={SERVICE_OPTIONS}
            allLabel="All services"
          />
          <FilterSelect
            label="Complaint status"
            value={filters.status}
            onChange={(value) => updateFilter('status', value)}
            options={STATUS_OPTIONS}
            allLabel="All statuses"
          />
          <FilterSelect
            label="Complaint priority"
            value={filters.priority}
            onChange={(value) => updateFilter('priority', value)}
            options={PRIORITY_OPTIONS}
            allLabel="All priorities"
          />
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">
              Ward
            </span>
            <select
              value={filters.ward_id}
              onChange={(event) => updateFilter('ward_id', event.target.value)}
              className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="">All wards</option>
              {(overview?.wards ?? []).map((ward) => (
                <option key={ward.id} value={ward.id}>
                  {ward.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="p-4">
          {loading ? (
            <div className="flex justify-center py-16">
              <Spinner label="Loading city map" />
            </div>
          ) : (
            <CityMap
              markers={markers}
              polygons={polygons}
              height={620}
              center={
                overview?.center
                  ? [overview.center.latitude, overview.center.longitude]
                  : undefined
              }
              emptyLabel="No mapped features match the current filters."
            />
          )}
          <p className="mt-3 text-xs text-slate-500">
            {markers.length} marker(s) and {polygons.length} ward boundary(ies) shown.
            Markers marked DEMO DATA come from the seeded demonstration data set.
          </p>
        </Card>

        <div className="space-y-4">
          <Card className="p-4">
            <div className="mb-3 flex items-center gap-2">
              <Layers className="h-4 w-4 text-teal-700" />
              <h2 className="font-bold text-navy-950">Map layers</h2>
            </div>
            <div className="space-y-2">
              {(overview?.layers ?? []).map((layer) => (
                <label
                  key={layer.key}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={selectedLayers?.has(layer.key) ?? false}
                    onChange={() => toggleLayer(layer.key)}
                    className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                  />
                  <span className={`h-2.5 w-2.5 rounded-full ${TONE_DOT[layer.tone] ?? TONE_DOT.slate}`} />
                  <span className="flex-1 text-slate-700">
                    {LAYER_TITLES[layer.key] ?? layer.label}
                  </span>
                  <Badge tone="slate">{layer.count}</Badge>
                </label>
              ))}
            </div>
          </Card>

          {(overview?.notices ?? []).length > 0 && (
            <Card className="p-4">
              <h2 className="mb-2 font-bold text-navy-950">Privacy notes</h2>
              <ul className="space-y-1.5 text-xs text-slate-600">
                {overview.notices.map((notice) => (
                  <li key={notice} className="flex gap-2">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500" />
                    {notice}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>

      <Card className="p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-navy-950">Visible map features</h2>
          <span className="text-xs text-slate-500">
            Showing {Math.min(markers.length, 40)} of {markers.length}
          </span>
        </div>
        {markers.length === 0 ? (
          <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
            No mapped features match the current filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2">Feature</th>
                  <th className="px-3 py-2">Layer</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Location</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {markers.slice(0, 40).map((feature) => (
                  <tr key={feature.id}>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        <span className="font-medium text-navy-950">
                          {feature.title}
                        </span>
                        {feature.is_demo && <Badge tone="amber">DEMO DATA</Badge>}
                      </div>
                      {feature.subtitle && (
                        <p className="mt-0.5 text-xs text-slate-500">
                          {feature.subtitle}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {LAYER_TITLES[feature.layer] ?? feature.layer}
                    </td>
                    <td className="px-3 py-2 capitalize text-slate-600">
                      {(feature.status ?? '—').replaceAll('_', ' ')}
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-500">
                      {feature.latitude.toFixed(5)}, {feature.longitude.toFixed(5)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}

function StatCard({ label, value }) {
  return (
    <Card className="p-5">
      <p className="text-3xl font-bold text-navy-950">{value}</p>
      <p className="mt-1 text-xs font-medium text-slate-500">{label}</p>
    </Card>
  )
}

function FilterSelect({ label, value, onChange, options, allLabel }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="focus-ring w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
      >
        <option value="">{allLabel}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}
