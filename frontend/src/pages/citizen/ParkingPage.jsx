import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Car,
  Crosshair,
  MapPin,
  Navigation,
  ParkingCircle,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import { Alert, Badge, Button, Card, Spinner } from '../../components/ui/index.jsx'
import CityMap from '../../components/maps/CityMap.jsx'
import { getApiMessage } from '../../services/api.js'
import { listParkingZones } from '../../services/parkingService.js'
import { formatDateTime } from '../../lib/complaintMeta.jsx'

function occupancyTone(rate) {
  if (rate >= 85) return 'rose'
  if (rate >= 60) return 'amber'
  return 'teal'
}

function formatDistance(metres) {
  if (metres == null) return null
  if (metres < 1000) return `${Math.round(metres)} m away`
  return `${(metres / 1000).toFixed(1)} km away`
}

export default function ParkingPage() {
  const [zones, setZones] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [onlyAvailable, setOnlyAvailable] = useState(false)
  const [coords, setCoords] = useState(null)
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    const params = { size: 200 }
    if (coords) {
      params.latitude = coords.lat
      params.longitude = coords.lng
    }
    listParkingZones(params)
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
  }, [coords, reloadKey])

  function handleLocate() {
    setLocationError('')
    if (!navigator.geolocation) {
      setLocationError('This browser does not support location lookup.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false)
        setCoords({
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
        })
      },
      () => {
        setLocating(false)
        setLocationError(
          'Location permission was denied. You can still browse all parking zones.',
        )
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return zones.filter((zone) => {
      if (onlyAvailable && zone.available_spaces <= 0) return false
      if (!term) return true
      return [zone.name, zone.code, zone.address]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term))
    })
  }, [zones, search, onlyAvailable])

  const stats = useMemo(() => {
    const totalCapacity = zones.reduce((sum, zone) => sum + zone.capacity, 0)
    const totalAvailable = zones.reduce((sum, zone) => sum + zone.available_spaces, 0)
    const average = zones.length
      ? zones.reduce((sum, zone) => sum + zone.occupancy_rate, 0) / zones.length
      : 0
    return { totalCapacity, totalAvailable, average: Math.round(average) }
  }, [zones])

  const markers = useMemo(
    () =>
      filtered.map((zone) => ({
        id: zone.id,
        latitude: zone.latitude,
        longitude: zone.longitude,
        tone: occupancyTone(zone.occupancy_rate),
        title: zone.name,
        subtitle: `${zone.available_spaces} of ${zone.capacity} spaces free`,
        detail: `${zone.occupancy_rate}% occupied${zone.distance_m != null ? ` · ${formatDistance(zone.distance_m)}` : ''}`,
      })),
    [filtered],
  )

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-navy-900 p-6 text-white sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex items-start gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-blue-400/15 text-blue-300">
              <ParkingCircle className="h-6 w-6" />
            </span>
            <div>
              <h1 className="text-2xl font-bold">Smart Parking</h1>
              <p className="mt-1 max-w-2xl text-sm text-slate-300">
                Live occupancy for municipal parking zones, published from sensor,
                camera, or manual counts. Report illegal parking or faulty parking
                infrastructure.
              </p>
            </div>
          </div>
          <Link to="/citizen/complaints/new?service=parking">
            <Button>
              <Plus className="h-4 w-4" />
              Report a parking issue
            </Button>
          </Link>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-3xl font-bold text-navy-950">{stats.totalCapacity}</p>
          <p className="mt-1 text-xs font-medium text-slate-500">Total spaces</p>
        </Card>
        <Card className="p-5">
          <p className="text-3xl font-bold text-teal-600">{stats.totalAvailable}</p>
          <p className="mt-1 text-xs font-medium text-slate-500">Spaces available now</p>
        </Card>
        <Card className="p-5">
          <p className="text-3xl font-bold text-amber-600">{stats.average}%</p>
          <p className="mt-1 text-xs font-medium text-slate-500">Average occupancy</p>
        </Card>
      </section>

      {error && <Alert tone="error">{error}</Alert>}

      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-[220px] flex-1">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">
              Search zones
            </span>
            <span className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Zone name, code, or address"
                className="focus-ring w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm"
              />
            </span>
          </label>
          <label className="inline-flex items-center gap-2 pb-2.5 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={onlyAvailable}
              onChange={(event) => setOnlyAvailable(event.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            Only available
          </label>
          {coords ? (
            <Button variant="secondary" onClick={() => setCoords(null)}>
              <X className="h-4 w-4" />
              Clear location
            </Button>
          ) : (
            <Button variant="secondary" onClick={handleLocate} disabled={locating}>
              <Crosshair className="h-4 w-4" />
              {locating ? 'Locating…' : 'Find nearest'}
            </Button>
          )}
          <Button variant="secondary" onClick={() => setReloadKey((value) => value + 1)}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
        </div>
        {coords && (
          <p className="mt-3 inline-flex items-center gap-1 text-xs text-teal-700">
            <Navigation className="h-3.5 w-3.5" />
            Sorting by distance from {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
          </p>
        )}
        {locationError && (
          <p className="mt-2 text-xs font-medium text-rose-600">{locationError}</p>
        )}
      </Card>

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner label="Loading parking zones" />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
          <Card className="p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-bold text-navy-950">Occupancy map</h2>
              <span className="text-xs text-slate-500">
                {filtered.length} of {zones.length} zones
              </span>
            </div>
            <CityMap
              markers={markers}
              height={430}
              center={coords ? [coords.lat, coords.lng] : undefined}
              userLocation={coords ? { latitude: coords.lat, longitude: coords.lng } : null}
              emptyLabel="No parking zones match these filters."
            />
            <p className="mt-2 text-xs text-slate-500">
              {markers.length} of {filtered.length} parking zones have saved map coordinates. Your purple marker shows your current device location.
            </p>
            <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-teal-600" /> Under 60%
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> 60–84%
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-600" /> 85%+
              </span>
            </div>
          </Card>

          <div className="space-y-3">
            {filtered.length === 0 ? (
              <Card className="flex flex-col items-center gap-3 p-8 text-center">
                <Car className="h-6 w-6 text-slate-400" />
                <p className="font-semibold text-navy-950">No parking zones found</p>
                <p className="text-sm text-slate-600">
                  Try clearing the search or the availability filter.
                </p>
              </Card>
            ) : (
              filtered.map((zone) => {
                const tone = occupancyTone(zone.occupancy_rate)
                return (
                  <Card key={zone.id} className="p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-bold text-navy-950">{zone.name}</p>
                        <p className="text-xs text-slate-500">
                          {zone.code}
                          {zone.distance_m != null && ` · ${formatDistance(zone.distance_m)}`}
                        </p>
                      </div>
                      <Badge tone={tone}>
                        {zone.available_spaces > 0
                          ? `${zone.available_spaces} free`
                          : 'Full'}
                      </Badge>
                    </div>

                    <div className="mt-3">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>
                          {zone.occupied_spaces} / {zone.capacity} occupied
                        </span>
                        <span>{zone.occupancy_rate}%</span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${
                            tone === 'rose'
                              ? 'bg-rose-500'
                              : tone === 'amber'
                                ? 'bg-amber-500'
                                : 'bg-teal-500'
                          }`}
                          style={{ width: `${Math.min(zone.occupancy_rate, 100)}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {zone.address || 'Address not set'}
                      </span>
                      {zone.hourly_rate != null && (
                        <span>Rs {Number(zone.hourly_rate).toFixed(0)} / hour</span>
                      )}
                      <span>Updated {formatDateTime(zone.last_updated_at)}</span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Badge tone={zone.data_source === 'demo' ? 'amber' : 'slate'}>
                        {zone.data_source === 'demo'
                          ? 'DEMO DATA'
                          : zone.data_source.replaceAll('_', ' ')}
                      </Badge>
                      {zone.is_demo && <Badge tone="amber">Demo record</Badge>}
                      <Link
                        to="/citizen/complaints/new?service=parking"
                        className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Report issue
                      </Link>
                    </div>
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
