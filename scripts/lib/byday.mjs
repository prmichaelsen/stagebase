/**
 * BYDAY helpers for scripts/listings.mjs near-duplicate checks.
 *
 * Handles plain weekly tokens (TH) and monthly ordinal tokens (2TH, -1FR),
 * e.g. FREQ=MONTHLY;BYDAY=2TH,4TH for "every 2nd and 4th Thursday".
 */

/**
 * Parse BYDAY into [{ ord, day }] where ord is null for a plain weekday
 * token or the signed ordinal (1..5, -1) for a monthly token.
 * Returns [] when the rrule has no BYDAY.
 */
export function parseByDayTokens(rrule) {
  const m = (rrule ?? '').match(/BYDAY=([-+0-9A-Z,]+)/)
  if (!m) return []
  const out = []
  for (const tok of m[1].split(',')) {
    const t = tok.match(/^([+-]?\d)?([A-Z]{2})$/)
    if (!t) continue
    out.push({ ord: t[1] == null ? null : parseInt(t[1], 10), day: t[2] })
  }
  return out
}

/**
 * True when two rrules can land on the same date: they share a weekday,
 * and on that weekday either side is plain weekly or both use the same
 * ordinal. Weekly TH overlaps monthly 2TH; monthly 1TH does not overlap
 * monthly 3TH.
 */
export function byDayOverlaps(a, b) {
  const ta = parseByDayTokens(a)
  const tb = parseByDayTokens(b)
  return ta.some(x => tb.some(y =>
    x.day === y.day && (x.ord == null || y.ord == null || x.ord === y.ord)))
}
