/**
 * Source URL helpers.
 */

/**
 * Extract the domain from a source URL.
 * Strips leading "www." or "m." and lowercases.
 * Returns null for a missing or unparseable URL.
 *
 * Examples:
 *   "https://www.badslava.com/..."  → "badslava.com"
 *   "https://m.facebook.com/..."    → "facebook.com"
 *   "https://events.venue.com/..."  → "events.venue.com"
 *   null                            → null
 */
export function sourceDomain(url: string | null | undefined): string | null {
  if (!url) return null
  try {
    const { hostname } = new URL(url)
    return hostname.replace(/^(www\.|m\.)/, '').toLowerCase()
  } catch {
    return null
  }
}

/**
 * Domains that are aggregator indexes, not primary evidence.
 * A URL whose domain is in this set is a lead — it shows the event exists
 * somewhere but does not confirm schedule, address, or current status.
 *
 * Keep this list in sync with AGGREGATOR_BLOCKLIST in scripts/listings.mjs.
 */
export const AGGREGATOR_DOMAINS: ReadonlySet<string> = new Set([
  'badslava.com',
  'openmicfinder.com',
  'openmikes.org',
])

/**
 * Returns true when a URL points to a known aggregator index.
 * Treats null / empty / unparseable URLs as false (not an aggregator).
 */
export function isAggregatorDomain(url: string | null | undefined): boolean {
  const domain = sourceDomain(url)
  if (!domain) return false
  return AGGREGATOR_DOMAINS.has(domain)
}
