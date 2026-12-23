/**
 * Coordinate helper utilities.
 * MongoDB GeoJSON stores [longitude, latitude].
 * Leaflet and browser Geolocation use { lat, lng } / [latitude, longitude].
 * Always use these helpers so coordinates are never accidentally swapped.
 */

export function toGeoPoint(lat, lng) {
  return {
    type: 'Point',
    coordinates: [Number(lng), Number(lat)],
  };
}

export function fromGeoPoint(point) {
  if (!point || !Array.isArray(point.coordinates) || point.coordinates.length !== 2) {
    return null;
  }
  const [lng, lat] = point.coordinates;
  return { lat, lng };
}

export function isValidLatLng(lat, lng) {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}
