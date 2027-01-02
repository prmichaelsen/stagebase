/**
 * @scry.entry
 * id: code.stagebase-geocode~56d5055f
 * kind: code
 * status: active
 * weight: 0.4
 * tags: ["topic:stagebase", "stagebase", "topic:geocoding", "geocoding"]
 * summary: >
 *   Turn a street address into coordinates with Nominatim, retrying without the
 *   suite number. A match on the road alone counts as not found, and a match in
 *   the address's own zip is preferred. Used by propose, venue update and
 *   geocode-venues.mjs.
 *   Also: geocoding, lat lng, OpenStreetMap, searchQuery, stripSuite, pickMatch,
 *   wrong coordinates, road centre, duplicate address, STAGEBASE_GEOCODER_URL.
 * rationale: Keeps one copy of the Nominatim lookup and its usage-policy limits.
 * applies: geocoding a venue, changing how addresses are searched
 * seeded_questions:
 *   - "How does Stagebase geocode an address?"
 *   - "nominatim geocode venue"
 *   - "Why did the geocoder put a venue a mile from its address?"
 * @scry.entry.end
 */
/**
 * Address → coordinates with Nominatim (OpenStreetMap). Usage policy: at most
 * 1 request a second, with a user agent that names the application.
 * https://operations.osmfoundation.org/policies/nominatim/
 */
// Tests point STAGEBASE_GEOCODER_URL at a stub server.
const NOMINATIM = process.env.STAGEBASE_GEOCODER_URL ?? 'https://nominatim.openstreetmap.org/search'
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

/**
 * Choose among Nominatim's results, or null when none is the address.
 * A result of class 'highway' is the middle of the road, which can be a mile
 * from the house number. The same street address can also be mapped twice in
 * one city; the stored zip says which one is meant.
 */
export function pickMatch(results, zip) {
  const places = results.filter(r => r.class !== 'highway')
  const best = places.find(r => zip && r.address?.postcode === zip) ?? places[0]
  if (!best) return null
  return { lat: parseFloat(best.lat), lng: parseFloat(best.lon), matched: best.display_name }
}

async function nominatimSearch(q, zip) {
  const url = new URL(NOMINATIM)
  url.searchParams.set('q', q)
  url.searchParams.set('format', 'json')
  url.searchParams.set('limit', '5')
  url.searchParams.set('countrycodes', 'us')
  url.searchParams.set('addressdetails', '1')

  const res = await fetch(url.toString(), {
    headers: { 'User-Agent': UA, 'Accept': 'application/json' },
    signal: AbortSignal.timeout(15_000),
  })
  if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`)
  return pickMatch(await res.json(), zip)
}

/**
 * Returns { lat, lng, matched }, or null when the address is not found.
 * `matched` is the full address Nominatim matched, for a person to check.
 */
export async function geocodeAddress(address, city) {
  const q = searchQuery(address, city)
  const zip = address.match(/\b(\d{5})(-\d{4})?\s*$/)?.[1]
  const result = await nominatimSearch(q, zip)
  if (result) return result

  // Second attempt without the suite number (lesson.nominatim-suite-number-retry~da4cc441).
  const stripped = stripSuite(q)
  if (stripped === q) return null
  await sleep(DELAY_MS)
  return nominatimSearch(stripped, zip)
}
