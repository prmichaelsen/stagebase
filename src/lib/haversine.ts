/**
 * haversine — straight-line great-circle distance in miles.
 *
 * Returns the distance in miles between two lat/lng pairs using
 * the haversine formula. Accurate to within ~0.3% for distances
 * up to hundreds of miles (more than enough for the Phoenix metro).
 */

const EARTH_RADIUS_MILES = 3958.8

function toRad(deg: number): number {
  return (deg * Math.PI) / 180
}

export function haversineMiles(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return EARTH_RADIUS_MILES * c
}

/** Format miles for display: "0.4 mi" or "12.3 mi". */
export function formatMiles(miles: number): string {
  if (miles < 10) return `${miles.toFixed(1)} mi`
  return `${Math.round(miles)} mi`
}

/**
 * Format Mapbox driving miles for display.
 * Under 1 mi: one decimal ("0.6 mi"). 1 mi and over: whole miles ("12 mi").
 */
export function formatDrivingMiles(miles: number): string {
  if (miles < 1) return `${(Math.round(miles * 10) / 10).toFixed(1)} mi`
  return `${Math.round(miles)} mi`
}

/**
 * Format straight-line fallback miles for display (with "~" prefix).
 * Under 1 mi: one decimal ("~0.6 mi"). 1 mi and over: whole miles ("~9 mi").
 */
export function formatFallbackMiles(miles: number): string {
  if (miles < 1) return `~${(Math.round(miles * 10) / 10).toFixed(1)} mi`
  return `~${Math.round(miles)} mi`
}
