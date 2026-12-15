/**
 * location — user starting-point storage and utilities.
 *
 * The user's location is stored in localStorage under the key
 * `sb-user-location` as `{ label, lat, lng }`.
 *
 * Never sent to the server in Phase 1 — haversine runs in the browser.
 */

export interface UserLocation {
  label: string
  lat: number
  lng: number
}

const LS_KEY = 'sb-user-location'

export function getStoredLocation(): UserLocation | null {
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as unknown
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      typeof (parsed as Record<string, unknown>).label === 'string' &&
      typeof (parsed as Record<string, unknown>).lat === 'number' &&
      typeof (parsed as Record<string, unknown>).lng === 'number'
    ) {
      return parsed as UserLocation
    }
    clearStoredLocation()
    return null
  } catch {
    return null
  }
}

export function saveLocation(loc: UserLocation): void {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(loc))
  } catch {}
}

export function clearStoredLocation(): void {
  try {
    localStorage.removeItem(LS_KEY)
  } catch {}
}

/**
 * Reverse-geocode a lat/lng to a city-level label using Nominatim.
 * Falls back to "Current location" on error.
 */
export async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const url =
      `https://nominatim.openstreetmap.org/reverse` +
      `?lat=${lat}&lon=${lng}&format=json&zoom=10`
    const res = await fetch(url, {
      headers: { 'User-Agent': 'stagebase.app/1.0' },
    })
    if (!res.ok) return 'Current location'
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = (await res.json()) as any
    const addr = data?.address ?? {}
    const city =
      addr.city ?? addr.town ?? addr.suburb ?? addr.county ?? ''
    const state = addr.state_code ?? addr.state ?? ''
    if (city && state) return `${city}, ${state}`
    if (city) return city
    return 'Current location'
  } catch {
    return 'Current location'
  }
}
