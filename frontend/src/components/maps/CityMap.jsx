import { useEffect, useMemo } from 'react'
import { CircleMarker, MapContainer, Polygon, Popup, TileLayer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

const DEFAULT_CENTER = [19.0213, 72.8566]

function MapCenterUpdater({ center, zoom }) {
  const map = useMap()
  useEffect(() => {
    if (Array.isArray(center) && center.length === 2) {
      map.setView(center, zoom, { animate: true })
    }
  }, [center, map, zoom])
  return null
}

const COLORS = {
  teal: '#0d9488',
  amber: '#d97706',
  rose: '#e11d48',
  blue: '#2563eb',
  slate: '#64748b',
}

/**
 * Generic read-only map for city infrastructure. Markers are plain circle
 * markers so no icon assets are required.
 */
export default function CityMap({
  markers = [],
  polygons = [],
  height = 320,
  center,
  zoom = 12,
  emptyLabel = 'No mapped locations yet.',
  userLocation = null,
}) {
  const valid = useMemo(
    () =>
      markers.filter(
        (marker) =>
          Number.isFinite(marker.latitude) && Number.isFinite(marker.longitude),
      ),
    [markers],
  )

  const validPolygons = useMemo(
    () =>
      polygons.filter(
        (polygon) =>
          Array.isArray(polygon.rings) &&
          polygon.rings.length > 0 &&
          polygon.rings.every((ring) => Array.isArray(ring) && ring.length > 0),
      ),
    [polygons],
  )

  const mapCenter = useMemo(() => {
    if (center) return center
    if (valid.length === 0) return DEFAULT_CENTER
    const lat = valid.reduce((sum, item) => sum + item.latitude, 0) / valid.length
    const lng = valid.reduce((sum, item) => sum + item.longitude, 0) / valid.length
    return [lat, lng]
  }, [center, valid])

  if (valid.length === 0 && validPolygons.length === 0 && !userLocation) {
    return (
      <div
        className="grid place-items-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-sm text-slate-500"
        style={{ height }}
      >
        {emptyLabel}
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-lg border border-slate-300" style={{ height }}>
      <MapContainer
        center={mapCenter}
        zoom={zoom}
        scrollWheelZoom
        style={{ height: '100%', width: '100%' }}
      >
        <MapCenterUpdater center={mapCenter} zoom={zoom} />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {validPolygons.map((polygon) => (
          <Polygon
            key={polygon.id}
            positions={polygon.rings}
            pathOptions={{
              color: COLORS[polygon.tone] ?? COLORS.blue,
              weight: 2,
              fillColor: COLORS[polygon.tone] ?? COLORS.blue,
              fillOpacity: 0.06,
            }}
          >
            <Popup>
              <div className="min-w-[140px] space-y-1">
                <p className="font-semibold text-slate-900">{polygon.label}</p>
                {polygon.detail && (
                  <p className="text-xs text-slate-600">{polygon.detail}</p>
                )}
              </div>
            </Popup>
          </Polygon>
        ))}
        {userLocation && Number.isFinite(userLocation.latitude) && Number.isFinite(userLocation.longitude) && (
          <CircleMarker
            center={[userLocation.latitude, userLocation.longitude]}
            radius={8}
            pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#7c3aed', fillOpacity: 1 }}
          >
            <Popup><strong>Your current location</strong></Popup>
          </CircleMarker>
        )}
        {valid.map((marker) => (
          <CircleMarker
            key={marker.id}
            center={[marker.latitude, marker.longitude]}
            radius={9}
            pathOptions={{
              color: '#ffffff',
              weight: 2,
              fillColor: COLORS[marker.tone] ?? COLORS.teal,
              fillOpacity: 0.9,
            }}
          >
            <Popup>
              <div className="min-w-[160px] space-y-1">
                <p className="font-semibold text-slate-900">{marker.title}</p>
                {marker.subtitle && (
                  <p className="text-xs text-slate-600">{marker.subtitle}</p>
                )}
                {marker.detail && (
                  <p className="text-xs text-slate-500">{marker.detail}</p>
                )}
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  )
}
