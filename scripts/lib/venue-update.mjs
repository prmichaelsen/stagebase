/**
 * @scry.entry
 * id: code.stagebase-venue-update~88479ba2
 * kind: code
 * status: active
 * weight: 0.4
 * tags: ["topic:stagebase", "stagebase", "topic:venues", "venues"]
 * summary: >
 *   `listings.mjs venue update`: set a venue's street address and coordinates;
 *   a changed address with no new coordinates clears the old ones.
 *   newVenueCoords geocodes the venue that `propose` creates and warns, never
 *   throws, when there are no coordinates.
 *   Also: edit venue, null address, missing street address, --lat --lng,
 *   propose new venue, geocoding failure.
 * rationale: Data tracks may not run SQL, so they need a command to fix a venue address.
 * applies: >
 *   fixing a venue's address, filling a null address, changing how propose
 *   gives a new venue coordinates
 * seeded_questions:
 *   - "How do I set a Stagebase venue address?"
 *   - "listings.mjs venue update"
 *   - "Does propose geocode a new venue?"
 * @scry.entry.end
 */
/**
 * `listings.mjs venue update`: set a venue's street address and coordinates.
 * The database and geocoder are passed in by the caller.
 */

/** Returns { fields } or { error }. `lat` and `lng` are strings or null. */
export function parseVenueUpdate({ id, address, lat, lng }) {
  if (!id) return { error: 'venue update needs --id <venue id>' }
  const text = address?.trim()
  if (!text || text === 'None' || text.startsWith('--')) {
    return { error: 'venue update needs --address "<street, City, AZ zip>"' }
  }
  if (text.length > 200) return { error: `address exceeds 200 characters (${text.length})` }
  if ((lat == null) !== (lng == null)) return { error: 'pass --lat and --lng together, or neither' }
  if (lat == null) return { fields: { id, address: text, coords: null } }
  const coords = { lat: Number(lat), lng: Number(lng) }
  if (!(Math.abs(coords.lat) <= 90) || !(Math.abs(coords.lng) <= 180)) {
    return { error: `--lat/--lng are not coordinates: ${lat}, ${lng}` }
  }
  return { fields: { id, address: text, coords } }
}

/**
 * Coordinates for a venue that `propose` is about to create: { coords } or
 * { coords: null, warning }. A failed lookup never stops the listing.
 * `geocode` is null when lookups are off (--local).
 */
export async function newVenueCoords({ geocode }, { id, address, city }) {
  const fix = `venue update --id ${id} --address "<street, City, AZ zip>"`
  if (!address?.trim() || address.trim() === 'None') {
    return { coords: null, warning: `new venue has no address, so no distance is shown: ${fix}` }
  }
  let reason = geocode ? 'address not found' : 'lookups are off on --local'
  try {
    const coords = geocode && await geocode(address, city)
    if (coords) return { coords }
  } catch (e) {
    reason = e.message
  }
  return {
    coords: null,
    warning: `new venue has no coordinates (${reason}), so no distance is shown: ${fix} --lat <n> --lng <n>`,
  }
}

/**
 * Write the address. Coordinates come from --lat/--lng, else from `geocode`.
 * When neither gives any, a changed address clears the old coordinates,
 * which belong to the old address.
 */
export async function updateVenue({ query, exec, esc, geocode }, { id, address, coords }) {
  const [venue] = query(`SELECT id, name, city, address, lat, lng FROM venues WHERE id = ${esc(id)}`)
  if (!venue) return { error: `no venue with id ${id}` }

  let found = coords
  let geocodeError = null
  if (!found && geocode) {
    try {
      found = await geocode(address, venue.city)
    } catch (e) {
      geocodeError = e.message
    }
  }
  const unchanged = venue.address === address
  const next = found ?? (unchanged ? { lat: venue.lat, lng: venue.lng } : { lat: null, lng: null })
  const num = v => (v == null ? 'NULL' : Number(v))
  exec(
    `UPDATE venues SET address = ${esc(address)}, lat = ${num(next.lat)}, ` +
    `lng = ${num(next.lng)}, updated_at = unixepoch() WHERE id = ${esc(id)};`
  )
  const out = { updated: true, id, name: venue.name, address, lat: next.lat, lng: next.lng }
  if (next.lat == null) {
    out.warnings = [
      `no coordinates${geocodeError ? ` (${geocodeError})` : ''}: pass --lat and --lng, ` +
      `or run scripts/geocode-venues.mjs --id ${id} --write`,
    ]
  }
  return out
}
