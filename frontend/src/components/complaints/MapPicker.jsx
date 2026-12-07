import { useState } from 'react'
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Crosshair, MapPin, X } from 'lucide-react'

const markerIcon = L.divIcon({
  className: 'urbanos-map-pin',
  html: '<span style="display:block;width:18px;height:18px;border-radius:9999px;background:#0aa88f;border:3px solid #ffffff;box-shadow:0 0 0 2px rgba(10,168,143,0.35);"></span>',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
})

const DEFAULT_CENTER = [31.49, 74.36]

function ClickToPlace({ onChange }) {
  useMapEvents({
    click(event) {
      onChange({
        lat: Number(event.latlng.lat.toFixed(6)),
        lng: Number(event.latlng.lng.toFixed(6)),
      })
    },
  })
  return null
}

export default function MapPicker({ value, onChange, height = 240 }) {
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState('')
  const center = value ? [value.lat, value.lng] : DEFAULT_CENTER

  function handleLocate() {
    setError('')
    if (!navigator.geolocation) {
      setError('This browser does not support location lookup.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false)
        onChange({
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
        })
      },
      () => {
        setLocating(false)
        setError('Location permission was denied. Click the map to place a pin instead.')
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          Click the map to drop a pin. Exact locations are stored privately.
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleLocate}
            disabled={locating}
            className="focus-ring inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:text-slate-400"
          >
            <Crosshair className="h-3.5 w-3.5" />
            {locating ? 'Locating…' : 'Use my location'}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="focus-ring inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <X className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>
      </div>

      <div
        className="overflow-hidden rounded-lg border border-slate-300"
        style={{ height }}
      >
        <MapContainer
          center={center}
          zoom={value ? 15 : 12}
          scrollWheelZoom
          style={{ height: '100%', width: '100%' }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ClickToPlace onChange={onChange} />
          {value && <Marker position={[value.lat, value.lng]} icon={markerIcon} />}
        </MapContainer>
      </div>

      <div className="mt-2 text-xs">
        {value ? (
          <span className="inline-flex items-center gap-1 text-teal-700">
            <MapPin className="h-3.5 w-3.5" />
            {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
          </span>
        ) : (
          <span className="text-slate-500">No map location selected.</span>
        )}
        {error && <p className="mt-1 text-rose-600">{error}</p>}
      </div>
    </div>
  )
}
