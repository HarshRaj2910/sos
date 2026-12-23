import { Fragment, useEffect } from 'react';
import L from 'leaflet';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';

const sosIcon = L.divIcon({
  className: '',
  html: '<div class="sos-marker-wrap"><div class="sos-marker-pulse"></div><div class="sos-marker-dot"></div></div>',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

const SERVICE_COLORS = {
  police: '#0E9AA7',
  fire_station: '#D62828',
  ambulance: '#2E9E5B',
  hospital: '#0E9AA7',
  rescue_team: '#F4A100',
  blood_bank: '#D62828',
  donor: '#D62828',
};

function makeResponderIcon(serviceType) {
  const color = SERVICE_COLORS[serviceType] || '#0E9AA7';
  return L.divIcon({
    className: '',
    html: `<div style="width:18px;height:18px;border-radius:9999px;background:${color};border:3px solid #FFFFFF;box-shadow:0 2px 6px rgba(11,31,58,0.4);"></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

function Recenter({ lat, lng, zoom }) {
  const map = useMap();
  useEffect(() => {
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      map.flyTo([lat, lng], zoom, { duration: 0.7 });
    }
  }, [lat, lng, zoom, map]);
  return null;
}

/**
 * Reusable React-Leaflet map displaying SOS pins, responder markers, and route lines.
 * Supports optional darkMode for the control-room responder dashboard.
 */
export function MapView({
  alerts = [],
  unitLocation = null,
  unitLabel = 'Your Unit',
  unitServiceType = 'police',
  responders = [],
  selectedAlertId = null,
  onSelectAlert = null,
  heightClass = 'h-80',
  zoom = 13,
  darkMode = false,
}) {
  const selected = alerts.find((a) => a.id === selectedAlertId) || alerts[0];
  const centerLat = selected?.location?.lat ?? unitLocation?.lat ?? 22.5726;
  const centerLng = selected?.location?.lng ?? unitLocation?.lng ?? 88.3639;
  const defaultCenter = [centerLat, centerLng];

  // Auto-draw dashed route line from responder's own unit to selected alert on control-room map
  const ownRoutePoints =
    unitLocation && selected?.location
      ? [
          [unitLocation.lat, unitLocation.lng],
          [selected.location.lat, selected.location.lng],
        ]
      : null;

  return (
    <div
      className={`w-full ${heightClass} rounded-card overflow-hidden border z-0 ${
        darkMode ? 'border-white/15 bg-navy' : 'border-navy/10 bg-white shadow-card'
      }`}
    >
      <MapContainer
        center={defaultCenter}
        zoom={zoom}
        scrollWheelZoom
        className="w-full h-full z-0"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url={
            darkMode
              ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
              : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
          }
        />

        <Recenter lat={centerLat} lng={centerLng} zoom={zoom} />

        {ownRoutePoints && (
          <Polyline
            positions={ownRoutePoints}
            pathOptions={{
              color: '#0E9AA7',
              dashArray: '8 6',
              weight: 3,
            }}
          />
        )}

        {unitLocation && (
          <Marker
            position={[unitLocation.lat, unitLocation.lng]}
            icon={makeResponderIcon(unitServiceType)}
          >
            <Popup>
              <strong>{unitLabel}</strong>
              <br />
              {unitLocation.lat.toFixed(5)}, {unitLocation.lng.toFixed(5)}
            </Popup>
          </Marker>
        )}

        {responders.map((r) => {
          if (!r?.location) return null;
          const targetAlert = selected?.location;
          return (
            <Fragment key={r.id}>
              <Marker
                position={[r.location.lat, r.location.lng]}
                icon={makeResponderIcon(r.serviceType)}
              >
                <Popup>
                  <strong>{r.label}</strong>
                  <br />
                  <span className="capitalize">{r.serviceType?.replace('_', ' ')}</span>
                  <br />
                  {r.location.lat.toFixed(5)}, {r.location.lng.toFixed(5)}
                </Popup>
              </Marker>
              {targetAlert && (
                <Polyline
                  positions={[
                    [r.location.lat, r.location.lng],
                    [targetAlert.lat, targetAlert.lng],
                  ]}
                  pathOptions={{
                    color: SERVICE_COLORS[r.serviceType] || '#0E9AA7',
                    dashArray: '6 6',
                    weight: 3,
                  }}
                />
              )}
            </Fragment>
          );
        })}

        {alerts.map((alert) => {
          if (!alert.location) return null;
          return (
            <Marker
              key={alert.id}
              position={[alert.location.lat, alert.location.lng]}
              icon={sosIcon}
              eventHandlers={
                onSelectAlert
                  ? {
                      click: () => onSelectAlert(alert.id),
                    }
                  : undefined
              }
            >
              <Popup>
                <div className="text-sm space-y-1">
                  <div className="font-bold text-emergency">
                    SOS {alert.shortCode} ({alert.severity?.toUpperCase()})
                  </div>
                  <div>Type: {alert.emergencyType?.replace('_', ' ')}</div>
                  <div>
                    People: {alert.peopleCount} • Injuries:{' '}
                    {alert.hasInjuries ? 'Yes' : 'No'}
                  </div>
                  {alert.descriptionText && (
                    <div className="italic">&ldquo;{alert.descriptionText}&rdquo;</div>
                  )}
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}
