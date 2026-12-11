/**
 * Source-type detection helpers.
 * Determines whether a source URL is a venue website, an aggregator, etc.
 */

/** Return a human-readable label for the type of source URL. */
export function sourceTypeLabel(url: string | null | undefined): string {
  if (!url) return 'Listing site'
  const lower = url.toLowerCase()
  if (lower.includes('eventbrite')) return 'Eventbrite'
  if (
    lower.includes('badslava') ||
    lower.includes('openmiclisting') ||
    lower.includes('openmic.io') ||
    lower.includes('gigtown')
  )
    return 'Listing site'
  return 'Venue website'
}
