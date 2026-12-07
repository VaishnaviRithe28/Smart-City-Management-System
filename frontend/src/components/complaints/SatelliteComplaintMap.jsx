
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
} from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

const complaintIcon = L.divIcon({
  className: 'complaint-location-pin',
  html: `
    <div style="
      width: 24px;
      height: 24px;
      background: #e11d48;
      border: 3px solid white;
      border-radius: 50%;
      box-shadow: 0 2px 8px rgba(0,0,0,0.4);
    "></div>
  `,
  iconSize: [24, 24],
  iconAnchor: [12, 12],
})

export default function SatelliteComplaintMap({
  latitude,
  longitude,
}) {
  const lat = Number(latitude)
  const lng = Number(longitude)

  if (
    latitude == null ||
    longitude == null ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 || lat > 90 ||
    lng < -180 || lng > 180
  ) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
        Satellite inspection is unavailable because this complaint
        does not have valid GPS coordinates.
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-lg border border-slate-300">
        <MapContainer
          center={[lat, lng]}
          zoom={18}
          scrollWheelZoom
          style={{ height: '360px', width: '100%' }}
        >
          <TileLayer
            attribution='Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics'
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          />

          <Marker
            position={[lat, lng]}
            icon={complaintIcon}
          >
            <Popup>
              <strong>Reported complaint location</strong>
            </Popup>
          </Marker>
        </MapContainer>
      </div>

      <p className="text-xs text-slate-500">
        Satellite imagery is the latest imagery available from the
        provider, not a live camera feed. The pin shows the GPS
        coordinates submitted with the complaint.
      </p>
    </div>
  )
}
