/**
 * drive-time-cache — localStorage cache for Mapbox Matrix drive-time results.
 *
 * Cache key: `sb-dtime:${round(lat,3)},${round(lng,3)},${venueId}`
 * Cache value: `{minutes: number, ts: number}` (ts = epoch ms of storage)
 * TTL: 24 hours — results are stable enough for a day.
 *
 * Origin lat/lng is rounded to 3 decimal places (~110 m grid) so a user who
 * moves within a city block re-uses cached values rather than re-fetching.
 */

const KEY_PREFIX = 'sb-dtime:'
const TTL_MS = 24 * 60 * 60 * 1000

function round3(n: number): number {
  return Math.round(n * 1000) / 1000
}

function cacheKey(oLat: number, oLng: number, venueId: string): string {
  return `${KEY_PREFIX}${round3(oLat)},${round3(oLng)},${venueId}`
}

/** Return cached drive-time minutes, or null if absent/expired. */
export function getCachedMinutes(oLat: number, oLng: number, venueId: string): number | null {
  try {
    const raw = localStorage.getItem(cacheKey(oLat, oLng, venueId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as { minutes: number; ts: number }
    if (Date.now() - parsed.ts > TTL_MS) {
      localStorage.removeItem(cacheKey(oLat, oLng, venueId))
      return null
    }
    return parsed.minutes
  } catch {
    return null
  }
}

/** Store a drive-time result. */
export function setCachedMinutes(oLat: number, oLng: number, venueId: string, minutes: number): void {
  try {
    localStorage.setItem(cacheKey(oLat, oLng, venueId), JSON.stringify({ minutes, ts: Date.now() }))
  } catch {}
}

export interface VenueCoord {
  id: string
  lat: number
  lng: number
}

/**
 * Split venues into those with a cached result and those that need a fetch.
 * Returns `{cached, uncached}` where `cached` is a map of venue_id → minutes.
 */
export function partitionByCache(
  oLat: number,
  oLng: number,
  venues: VenueCoord[],
): { cached: Record<string, number>; uncached: VenueCoord[] } {
  const cached: Record<string, number> = {}
  const uncached: VenueCoord[] = []
  for (const v of venues) {
    const hit = getCachedMinutes(oLat, oLng, v.id)
    if (hit !== null) {
      cached[v.id] = hit
    } else {
      uncached.push(v)
    }
  }
  return { cached, uncached }
}
