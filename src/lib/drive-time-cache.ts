/**
 * drive-time-cache — localStorage cache for Mapbox Matrix drive-time results.
 *
 * Cache key: `sb-dtime:${round(lat,3)},${round(lng,3)},${venueId}`
 * Cache value: `{minutes, miles?, ts}` (ts = epoch ms of storage)
 * TTL: 24 hours — results are stable enough for a day.
 *
 * Origin lat/lng is rounded to 3 decimal places (~110 m grid) so a user who
 * moves within a city block re-uses cached values rather than re-fetching.
 *
 * Backward compat: older entries have `{minutes, ts}` with no `miles` field.
 * Those are still valid — miles will be undefined, triggering the straight-
 * line fallback display on the card until the entry refreshes.
 */

const KEY_PREFIX = 'sb-dtime:'
const TTL_MS = 24 * 60 * 60 * 1000

export interface DriveResult {
  minutes: number
  miles?: number
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000
}

function cacheKey(oLat: number, oLng: number, venueId: string): string {
  return `${KEY_PREFIX}${round3(oLat)},${round3(oLng)},${venueId}`
}

/** Return cached drive result, or null if absent/expired. */
export function getCachedDriveResult(
  oLat: number,
  oLng: number,
  venueId: string,
): DriveResult | null {
  try {
    const raw = localStorage.getItem(cacheKey(oLat, oLng, venueId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as { minutes: number; miles?: number; ts: number }
    if (Date.now() - parsed.ts > TTL_MS) {
      localStorage.removeItem(cacheKey(oLat, oLng, venueId))
      return null
    }
    return { minutes: parsed.minutes, miles: parsed.miles }
  } catch {
    return null
  }
}

/** Store a drive-time result with optional driving miles. */
export function setCachedDriveResult(
  oLat: number,
  oLng: number,
  venueId: string,
  minutes: number,
  miles?: number,
): void {
  try {
    localStorage.setItem(
      cacheKey(oLat, oLng, venueId),
      JSON.stringify({ minutes, miles, ts: Date.now() }),
    )
  } catch {}
}

export interface VenueCoord {
  id: string
  lat: number
  lng: number
}

/**
 * Split venues into those with a cached result and those that need a fetch.
 * Returns `{cached, uncached}` where `cached` maps venue_id → DriveResult.
 */
export function partitionByCache(
  oLat: number,
  oLng: number,
  venues: VenueCoord[],
): { cached: Record<string, DriveResult>; uncached: VenueCoord[] } {
  const cached: Record<string, DriveResult> = {}
  const uncached: VenueCoord[] = []
  for (const v of venues) {
    const hit = getCachedDriveResult(oLat, oLng, v.id)
    if (hit !== null) {
      cached[v.id] = hit
    } else {
      uncached.push(v)
    }
  }
  return { cached, uncached }
}
