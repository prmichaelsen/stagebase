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
 *   Also: edit venue, null address, missing street address, --lat --lng.
 * rationale: Data tracks may not run SQL, so they need a command to fix a venue address.
 * applies: fixing a venue's address, filling a null address
 * seeded_questions:
 *   - "How do I set a Stagebase venue address?"
 *   - "listings.mjs venue update"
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
