import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Crosshair,
  Flower2,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Trees,
} from 'lucide-react'
import { Alert, Badge, Button, Card, Spinner } from '../../components/ui/index.jsx'
import CityMap from '../../components/maps/CityMap.jsx'
import { getApiMessage } from '../../services/api.js'
import { listCivicAssets, listGardens } from '../../services/assetService.js'

const CONDITION_TONE = {
  good: 'teal',
  fair: 'amber',
  damaged: 'rose',
  out_of_service: 'rose',
}

function facilityEntries(facilities) {
  if (!facilities || typeof facilities !== 'object') return []
  return Object.entries(facilities).filter(
    ([, value]) => value !== null && value !== undefined && value !== '',
  )
}

export default function GardensPage() {
  const [gardens, setGardens] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [userLocation, setUserLocation] = useState(null)
  const [locationError, setLocationError] = useState('')

  const [selected, setSelected] = useState(null)
  const [assets, setAssets] = useState([])
  const [assetsLoading, setAssetsLoading] = useState(false)
  const [assetsError, setAssetsError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    listGardens({ size: 200 })
      .then((result) => {
        if (active) setGardens(result.items ?? [])
      })
      .catch((requestError) => {
        if (active) {
          setError(getApiMessage(requestError, 'Could not load the garden inventory.'))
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
    if (!selected) return undefined
    let active = true
    setAssetsLoading(true)
    setAssetsError('')
    listCivicAssets({ garden_id: selected.id, size: 100 })
      .then((result) => {
        if (active) setAssets(result.items ?? [])
      })
      .catch((requestError) => {
        if (active) {
          setAssetsError(
            getApiMessage(requestError, 'Could not load assets for this garden.'),
          )
        }
      })
      .finally(() => {
        if (active) setAssetsLoading(false)
      })
    return () => {
      active = false
    }
  }, [selected])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return gardens
    return gardens.filter((garden) =>
      [garden.name, garden.code, garden.ward_name]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term)),
    )
  }, [gardens, search])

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

  const markers = useMemo(
    () =>
      filtered.map((garden) => ({
        id: garden.id,
        latitude: garden.latitude,
        longitude: garden.longitude,
        tone: 'teal',
        title: garden.name,
        subtitle: garden.code,
        detail: `${garden.asset_count} registered asset${garden.asset_count === 1 ? '' : 's'}`,
      })),
    [filtered],
  )

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-navy-900 p-6 text-white sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex items-start gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-teal-400/15 text-teal-300">
              <Flower2 className="h-6 w-6" />
            </span>
            <div>
              <h1 className="text-2xl font-bold">Smart Gardens</h1>
              <p className="mt-1 max-w-2xl text-sm text-slate-300">
                Explore parks and gardens, their facilities, and registered civic assets.
                Report damaged benches, broken play equipment, or maintenance issues.
              </p>
            </div>
          </div>
          <Link to="/citizen/complaints/new?service=garden">
            <Button>
              <Plus className="h-4 w-4" />
              Report a garden issue
            </Button>
          </Link>
        </div>
      </section>

      {error && <Alert tone="error">{error}</Alert>}
      {locationError && <Alert tone="warning">{locationError}</Alert>}

      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-[240px] flex-1">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">
              Search gardens
            </span>
            <span className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Garden name, code, or ward"
                className="focus-ring w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm"
              />
            </span>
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
          <Spinner label="Loading gardens" />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[420px_minmax(0,1fr)]">
          <Card className="p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-bold text-navy-950">Garden map</h2>
              <span className="text-xs text-slate-500">{filtered.length} gardens</span>
            </div>
            <CityMap
              markers={markers}
              height={400}
              center={userLocation ? [userLocation.latitude, userLocation.longitude] : undefined}
              userLocation={userLocation}
              emptyLabel="No gardens match this search."
            />
            <p className="mt-2 text-xs text-slate-500">
              {markers.filter((marker) => Number.isFinite(marker.latitude) && Number.isFinite(marker.longitude)).length} of {filtered.length} gardens have saved coordinates. Locate me centres the map on your device; it does not change garden locations.
            </p>
          </Card>

          <div className="space-y-3">
            {filtered.length === 0 ? (
              <Card className="flex flex-col items-center gap-3 p-8 text-center">
                <Trees className="h-6 w-6 text-slate-400" />
                <p className="font-semibold text-navy-950">No gardens found</p>
                <p className="text-sm text-slate-600">Try a different search term.</p>
              </Card>
            ) : (
              filtered.map((garden) => (
                <Card key={garden.id} className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-bold text-navy-950">{garden.name}</p>
                      <p className="text-xs text-slate-500">
                        {garden.code} · {garden.ward_name ?? 'Ward not set'}
                      </p>
                    </div>
                    <Badge tone="teal">{garden.asset_count} assets</Badge>
                  </div>
                  {garden.description && (
                    <p className="mt-2 line-clamp-2 text-sm text-slate-600">
                      {garden.description}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {facilityEntries(garden.facilities).map(([key, value]) => (
                      <span
                        key={key}
                        className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium capitalize text-slate-600"
                      >
                        {key.replaceAll('_', ' ')}: {String(value)}
                      </span>
                    ))}
                    {garden.area_sqm != null && (
                      <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
                        {Number(garden.area_sqm).toLocaleString()} m²
                      </span>
                    )}
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <Button
                      variant="secondary"
                      onClick={() =>
                        setSelected((current) =>
                          current?.id === garden.id ? null : garden,
                        )
                      }
                    >
                      {selected?.id === garden.id ? 'Hide assets' : 'View assets'}
                    </Button>
                    <Link
                      to="/citizen/complaints/new?service=garden"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Report an issue
                    </Link>
                  </div>
                </Card>
              ))
            )}
          </div>
        </div>
      )}

      {selected && (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-navy-950">
                Assets in {selected.name}
              </h2>
              <p className="text-sm text-slate-500">
                Registered benches, play equipment, and other garden infrastructure.
              </p>
            </div>
            <Button variant="secondary" onClick={() => setSelected(null)}>
              Close
            </Button>
          </div>

          {assetsError && (
            <div className="mt-3">
              <Alert tone="error">{assetsError}</Alert>
            </div>
          )}

          {assetsLoading ? (
            <div className="mt-4 flex justify-center py-6">
              <Spinner label="Loading assets" />
            </div>
          ) : assets.length === 0 ? (
            <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
              No civic assets are registered to this garden yet.
            </p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {assets.map((asset) => (
                <div
                  key={asset.id}
                  className="rounded-lg border border-slate-200 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-navy-950">{asset.name}</p>
                      <p className="text-xs capitalize text-slate-500">
                        {asset.asset_type.replaceAll('_', ' ')} · {asset.code}
                      </p>
                    </div>
                    <Badge tone={CONDITION_TONE[asset.condition] ?? 'slate'}>
                      {asset.condition.replaceAll('_', ' ')}
                    </Badge>
                  </div>
                  {asset.description && (
                    <p className="mt-2 line-clamp-2 text-xs text-slate-600">
                      {asset.description}
                    </p>
                  )}
                  <p className="mt-2 inline-flex items-center gap-1 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5" />
                    {asset.ward_name ?? 'Ward not set'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
