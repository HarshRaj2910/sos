import { useEffect, useState, useCallback, useMemo } from 'react';
import L from 'leaflet';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import {
  MapPin,
  ExternalLink,
  RefreshCw,
  Building2,
  AlertTriangle,
  Users,
  Search,
  Home,
} from 'lucide-react';
import { shelterApi } from '../api/disasterApi.js';
import { extractErrorMessage } from '../api/client.js';
import { getCurrentPosition } from '../services/geolocation.js';
import { formatDistance } from '../utils/distance.js';
import stateCityData from '../data/stateCityShelters.json';

function makeShelterIcon(shelter) {
  const color = !shelter.isOpen
    ? '#0B1F3A'
    : shelter.availableSpots === 0
      ? '#D62828'
      : shelter.availableSpots < shelter.capacity * 0.2
        ? '#F4A100'
        : '#2E9E5B';

  return L.divIcon({
    className: '',
    html: `<div style="width:20px;height:20px;border-radius:6px;background:${color};border:3px solid #FFFFFF;box-shadow:0 2px 6px rgba(11,31,58,0.35);"></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}

const cityFocusIcon = L.divIcon({
  className: '',
  html: '<div style="width:18px;height:18px;border-radius:9999px;background:#0E9AA7;border:3px solid #FFFFFF;box-shadow:0 2px 6px rgba(11,31,58,0.35);"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

function Recenter({ lat, lng, zoom = 12 }) {
  const map = useMap();
  useEffect(() => {
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      map.flyTo([lat, lng], zoom, { duration: 0.6 });
    }
  }, [lat, lng, zoom, map]);
  return null;
}

export function Shelters() {
  const [selectedState, setSelectedState] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [result, setResult] = useState(null); // { state, city, capacity, status }
  const [focusedCityPin, setFocusedCityPin] = useState(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupMsg, setLookupMsg] = useState('');

  // Live relief camps from backend
  const [shelters, setShelters] = useState([]);
  const [userLoc, setUserLoc] = useState(null);
  const [typeFilter, setTypeFilter] = useState('all');
  const [openOnly, setOpenOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const stateEntry = useMemo(
    () => stateCityData.find((s) => s.state === selectedState) || null,
    [selectedState]
  );

  const loadShelters = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (typeFilter !== 'all') params.type = typeFilter;
      if (openOnly) params.openOnly = 'true';
      if (userLoc) {
        params.lat = userLoc.lat;
        params.lng = userLoc.lng;
      }
      const data = await shelterApi.list(params);
      setShelters(data.shelters || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load live relief camps.'));
    } finally {
      setLoading(false);
    }
  }, [typeFilter, openOnly, userLoc]);

  useEffect(() => {
    loadShelters();
  }, [loadShelters]);

  function handleStateChange(next) {
    setSelectedState(next);
    setSelectedCity('');
    setResult(null);
    setFocusedCityPin(null);
    setLookupMsg('');
  }

  async function handleShowShelter(e) {
    e.preventDefault();
    setLookupMsg('');
    if (!stateEntry || !selectedCity) {
      setResult({ status: 'unavailable', state: selectedState, city: selectedCity });
      return;
    }

    const record = stateEntry.cities.find((c) => c.city === selectedCity);
    if (!record) {
      setResult({ status: 'unavailable', state: selectedState, city: selectedCity });
      return;
    }

    const matchingLive = shelters.filter(
      (s) =>
        s.name.toLowerCase().includes(record.city.toLowerCase()) ||
        s.address.toLowerCase().includes(record.city.toLowerCase())
    );

    setResult({
      status: record.shelter_capacity > 0 ? 'available' : 'none',
      state: selectedState,
      city: record.city,
      capacity: record.shelter_capacity,
      liveMatches: matchingLive.length,
    });

    // Optional map focus when online
    if (navigator.onLine) {
      setLookupBusy(true);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
            `${record.city}, ${selectedState}, India`
          )}`
        );
        if (res.ok) {
          const hits = await res.json();
          if (hits.length) {
            setFocusedCityPin({
              lat: Number(hits[0].lat),
              lng: Number(hits[0].lon),
              city: record.city,
              state: selectedState,
              capacity: record.shelter_capacity,
            });
          } else {
            setLookupMsg('Map pin not found for this city — use Google Maps link below.');
          }
        }
      } catch {
        setLookupMsg('Map lookup unavailable offline. Reported capacity is shown above.');
      } finally {
        setLookupBusy(false);
      }
    }
  }

  async function handleLocateMe() {
    try {
      const pos = await getCurrentPosition({ timeout: 8000 });
      setUserLoc({ lat: pos.lat, lng: pos.lng });
      setFocusedCityPin(null);
    } catch (err) {
      setError(err.message);
    }
  }

  const centerLat =
    focusedCityPin?.lat ?? userLoc?.lat ?? shelters[0]?.location?.lat ?? 22.5726;
  const centerLng =
    focusedCityPin?.lng ?? userLoc?.lng ?? shelters[0]?.location?.lng ?? 88.3639;
  const mapZoom = focusedCityPin ? 11 : 12;

  return (
    <div className="max-w-5xl mx-auto px-4 pt-6 pb-24 md:pb-12 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-xl bg-teal/15 text-teal flex items-center justify-center shrink-0">
            <Building2 className="w-6 h-6" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl font-bold text-navy">Shelter Finder</h1>
            <p className="text-base text-navy/70">
              Find shelter capacity by State and City.
            </p>
          </div>
        </div>
      </div>

      {/* Main Finder Card */}
      <form
        onSubmit={handleShowShelter}
        className="bg-white border border-navy/10 rounded-card p-6 shadow-card space-y-4"
      >
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="finder-state" className="block text-sm font-semibold text-navy mb-1.5">
              State
            </label>
            <select
              id="finder-state"
              value={selectedState}
              onChange={(e) => handleStateChange(e.target.value)}
              className="w-full min-h-[48px] rounded-xl border border-navy/20 bg-white px-3.5 text-base text-navy"
            >
              <option value="">Choose a state</option>
              {stateCityData.map((entry) => (
                <option key={entry.state} value={entry.state}>
                  {entry.state}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="finder-city" className="block text-sm font-semibold text-navy mb-1.5">
              City
            </label>
            <select
              id="finder-city"
              value={selectedCity}
              disabled={!stateEntry}
              onChange={(e) => setSelectedCity(e.target.value)}
              className="w-full min-h-[48px] rounded-xl border border-navy/20 bg-white px-3.5 text-base text-navy disabled:bg-surface disabled:text-navy/45"
            >
              <option value="">
                {stateEntry ? 'Choose a city' : 'Select a state first'}
              </option>
              {stateEntry?.cities.map((c) => (
                <option key={c.city} value={c.city}>
                  {c.city}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={!selectedState || !selectedCity || lookupBusy}
          className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 bg-teal hover:bg-teal/90 disabled:opacity-50 text-white font-bold text-base px-6 rounded-xl shadow-sm"
        >
          <Search className="w-5 h-5" aria-hidden="true" />
          {lookupBusy ? 'Searching...' : 'Show Shelter'}
        </button>

        {/* Honest DAY-NULM Amber Note */}
        <div className="bg-amber/15 border border-amber rounded-xl p-3.5 flex items-start gap-2.5 text-sm text-navy">
          <AlertTriangle className="w-5 h-5 text-amber shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Urban homeless shelters (DAY-NULM). Confirm with local authorities before
            travelling.
          </span>
        </div>
      </form>

      {/* Result Card / Friendly Empty States */}
      {result?.status === 'available' && (
        <section className="bg-white border border-safe rounded-card p-6 shadow-card space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-teal">{result.state}</p>
              <h2 className="text-2xl font-extrabold text-navy">{result.city}</h2>
            </div>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                `shelter ${result.city}, ${result.state}, India`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="min-h-[48px] inline-flex items-center gap-2 px-4 rounded-xl border border-navy/20 hover:bg-surface text-sm font-bold text-navy"
            >
              <span>Open in Google Maps</span>
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
            </a>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-surface border border-navy/10 rounded-xl p-5 text-center">
              <Home className="w-6 h-6 text-teal mx-auto mb-1" aria-hidden="true" />
              <div className="text-4xl font-extrabold text-navy">
                {result.liveMatches > 0 ? result.liveMatches : 1}
              </div>
              <div className="text-sm font-medium text-navy/70 mt-1">
                {result.liveMatches > 0
                  ? 'Live relief camps'
                  : 'Municipal listing'}
              </div>
            </div>

            <div className="bg-safe/10 border border-safe/40 rounded-xl p-5 text-center">
              <Users className="w-6 h-6 text-safe mx-auto mb-1" aria-hidden="true" />
              <div className="text-4xl font-extrabold text-navy">
                {result.capacity.toLocaleString()}
              </div>
              <div className="text-sm font-medium text-navy/75 mt-1">
                Reported capacity
              </div>
            </div>
          </div>

          {lookupMsg && <p className="text-sm text-navy/70">{lookupMsg}</p>}
        </section>
      )}

      {result?.status === 'none' && (
        <section className="bg-white border border-navy/10 rounded-card p-8 text-center shadow-card space-y-2">
          <Building2 className="w-12 h-12 text-amber mx-auto" aria-hidden="true" />
          <h2 className="text-xl font-bold text-navy">No shelter listed</h2>
          <p className="text-base text-navy/70">
            <strong>{result.city}</strong> ({result.state}) currently reports{' '}
            <strong>0</strong> shelter capacity in the DAY-NULM dataset. Please check a
            nearby city or contact local authorities.
          </p>
        </section>
      )}

      {result?.status === 'unavailable' && (
        <section className="bg-white border border-navy/10 rounded-card p-8 text-center shadow-card space-y-2">
          <AlertTriangle className="w-12 h-12 text-amber mx-auto" aria-hidden="true" />
          <h2 className="text-xl font-bold text-navy">City data not available</h2>
          <p className="text-base text-navy/70">
            Choose a valid State and City from the dropdowns above to check shelter
            availability.
          </p>
        </section>
      )}

      {/* Live Map Section */}
      <section id="live-map" className="space-y-3 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-navy">Nearby Relief Camps Map</h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLocateMe}
              className="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-semibold bg-navy text-white px-4 rounded-xl"
            >
              <MapPin className="w-4 h-4" aria-hidden="true" />
              Use my location
            </button>
            <button
              type="button"
              onClick={loadShelters}
              aria-label="Refresh relief camps"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center bg-white border border-navy/20 rounded-xl hover:bg-surface"
            >
              <RefreshCw className="w-4 h-4 text-navy" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {['all', 'flood', 'cyclone', 'medical', 'general'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`min-h-[40px] px-3.5 rounded-full text-sm font-semibold capitalize border transition ${
                typeFilter === t
                  ? 'bg-teal text-white border-teal'
                  : 'bg-white text-navy border-navy/15 hover:bg-surface'
              }`}
            >
              {t}
            </button>
          ))}
          <label className="min-h-[40px] px-3 inline-flex items-center gap-2 text-sm font-medium text-navy cursor-pointer">
            <input
              type="checkbox"
              checked={openOnly}
              onChange={(e) => setOpenOnly(e.target.checked)}
              className="w-4 h-4 accent-teal"
            />
            Open only
          </label>
        </div>

        {error && (
          <div
            role="alert"
            className="bg-emergency/10 border border-emergency text-navy text-sm rounded-xl p-3.5"
          >
            {error}
          </div>
        )}

        <div className="h-80 rounded-card overflow-hidden border border-navy/10 shadow-card z-0">
          <MapContainer center={[centerLat, centerLng]} zoom={mapZoom} className="w-full h-full z-0">
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <Recenter lat={centerLat} lng={centerLng} zoom={mapZoom} />

            {focusedCityPin && (
              <Marker
                position={[focusedCityPin.lat, focusedCityPin.lng]}
                icon={cityFocusIcon}
              >
                <Popup>
                  <div className="text-sm space-y-1">
                    <div className="font-bold text-teal">
                      {focusedCityPin.city}, {focusedCityPin.state}
                    </div>
                    <div>
                      Reported capacity:{' '}
                      <strong>{focusedCityPin.capacity.toLocaleString()}</strong>
                    </div>
                  </div>
                </Popup>
              </Marker>
            )}

            {shelters.map((s) =>
              s.location ? (
                <Marker
                  key={s.id}
                  position={[s.location.lat, s.location.lng]}
                  icon={makeShelterIcon(s)}
                >
                  <Popup>
                    <div className="text-sm space-y-1">
                      <div className="font-bold text-navy">{s.name}</div>
                      <div>{s.address}</div>
                      <div>
                        Open spots: <strong>{s.availableSpots}</strong> / {s.capacity}
                      </div>
                    </div>
                  </Popup>
                </Marker>
              ) : null
            )}
          </MapContainer>
        </div>

        {loading ? (
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="h-28 rounded-card bg-white border border-navy/10 skeleton-box" />
            <div className="h-28 rounded-card bg-white border border-navy/10 skeleton-box" />
          </div>
        ) : shelters.length === 0 ? (
          <div className="bg-white border border-navy/10 rounded-card p-8 text-center shadow-card space-y-1">
            <Building2 className="w-10 h-10 text-navy/35 mx-auto mb-1" aria-hidden="true" />
            <p className="text-base font-bold text-navy">No live camp pins yet</p>
            <p className="text-sm text-navy/65">
              Use the State &amp; City finder above for reported shelter capacity.
            </p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4">
            {shelters.map((s) => {
              const isFull = s.availableSpots === 0;
              const mapsUrl = s.location
                ? `https://www.google.com/maps/dir/?api=1&destination=${s.location.lat},${s.location.lng}`
                : null;
              return (
                <div
                  key={s.id}
                  className="bg-white border border-navy/10 rounded-card p-5 shadow-card space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-navy">{s.name}</h3>
                      <p className="text-sm text-navy/70">{s.address}</p>
                    </div>
                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded-full shrink-0 border ${
                        !s.isOpen
                          ? 'bg-surface text-navy/65 border-navy/15'
                          : isFull
                            ? 'bg-emergency/15 text-navy border-emergency'
                            : 'bg-safe/15 text-navy border-safe'
                      }`}
                    >
                      {!s.isOpen ? 'CLOSED' : isFull ? 'FULL' : 'OPEN'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-sm text-navy/80">
                    <span className="capitalize font-semibold">{s.type}</span>
                    <span>
                      <strong>{s.availableSpots}</strong> / {s.capacity} open
                    </span>
                    {userLoc && s.location && (
                      <span className="font-semibold text-teal">
                        {formatDistance(userLoc, s.location)}
                      </span>
                    )}
                  </div>
                  {mapsUrl && (
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[40px] inline-flex items-center gap-1.5 text-sm font-bold text-teal hover:underline"
                    >
                      Directions
                      <ExternalLink className="w-4 h-4" aria-hidden="true" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
