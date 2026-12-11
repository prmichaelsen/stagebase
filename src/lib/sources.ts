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
