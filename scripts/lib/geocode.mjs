/**
 * @scry.entry
 * id: code.stagebase-geocode~56d5055f
 * kind: code
 * status: active
 * weight: 0.4
 * tags: ["topic:stagebase", "stagebase", "topic:geocoding", "geocoding"]
 * summary: >
 *   Turn a street address into coordinates with Nominatim, retrying without the
 *   suite number. Used by venue update and geocode-venues.mjs.
 *   Also: geocoding, lat lng, OpenStreetMap, searchQuery, stripSuite.
 * rationale: Keeps one copy of the Nominatim lookup and its usage-policy limits.
 * applies: geocoding a venue, changing how addresses are searched
 * seeded_questions:
 *   - "How does Stagebase geocode an address?"
 *   - "nominatim geocode venue"
 * @scry.entry.end
 */
/**
 * Address → coordinates with Nominatim (OpenStreetMap). Usage policy: at most
 * 1 request a second, with a user agent that names the application.
 * https://operations.osmfoundation.org/policies/nominatim/
 */
const NOMINATIM = 'https://nominatim.openstreetmap.org/search'
const UA = 'Stagebase/1.0 venue-geocoder (stagebase.app)'
export const DELAY_MS = 1100 // slightly over 1s to stay under the rate limit

export function sleep(ms) {
  return new Promise(r => setTimeout(r, ms))
}

/**
 * Strip suite/unit suffixes so Nominatim can find the base address.
 * Patterns: "Ste B-5", "#7", "Suite E-206", "UNIT 110", "Apt 3"
 */
export function stripSuite(addr) {
  return addr
    .replace(/,?\s*(Ste|Suite|Unit|Apt|#)\s*[\w-]+/gi, '')
    .replace(/,?\s+$/, '')
    .trim()
}

/**
 * Build the search string "street, city, AZ, USA". A stored address may or
 * may not end in ", <city>, AZ <zip>"; drop that tail so the city is named
 * once.
 */
export function searchQuery(address, city) {
  const town = city?.trim() || 'Phoenix'
  const esc = town.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const street = address
    .replace(/,?\s*\b(AZ|Arizona)\b\s*(\d{5}(-\d{4})?)?\s*$/i, '')
    .replace(new RegExp(`,\\s*${esc}\\s*$`, 'i'), '')
    .trim()
  return `${street}, ${town}, AZ, USA`
}

async function nominatimSearch(q) {
  const url = new URL(NOMINATIM)
  url.searchParams.set('q', q)
  url.searchParams.set('format', 'json')
  url.searchParams.set('limit', '1')
  url.searchParams.set('countrycodes', 'us')
  url.searchParams.set('addressdetails', '0')

  const res = await fetch(url.toString(), {
    headers: { 'User-Agent': UA, 'Accept': 'application/json' },
    signal: AbortSignal.timeout(15_000),
  })
  if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`)
  const data = await res.json()
  if (!data.length) return null
  return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) }
}

/** Returns { lat, lng }, or null when the address is not found. */
export async function geocodeAddress(address, city) {
  const q = searchQuery(address, city)
  const result = await nominatimSearch(q)
  if (result) return result

  // Second attempt without the suite number (lesson.nominatim-suite-number-retry~da4cc441).
  const stripped = stripSuite(q)
  if (stripped === q) return null
  await sleep(DELAY_MS)
  return nominatimSearch(stripped)
}
