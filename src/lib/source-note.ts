/**
 * Validation for series.source_note — a single public-facing sentence
 * written by the data tracks (stagebase-scout, stagebase-validator) saying
 * where a listing's information comes from and how it was checked.
 *
 * Rules:
 *   · 1–200 characters (empty/null/undefined is allowed — means "not set")
 *   · Must not name an aggregator domain as a substring
 *
 * The same aggregator list lives in scripts/listings.mjs (AGGREGATOR_BLOCKLIST).
 * Keep in sync.
 */

/** Aggregator domains forbidden in source notes. */
export const SOURCE_NOTE_BLOCKED_DOMAINS = [
  'badslava.com',
  'openmicfinder.com',
  'openmikes.org',
] as const

export const SOURCE_NOTE_MAX_CHARS = 200

/**
 * Validate a source_note value.
 * Returns null on success; an error string on failure.
 * Empty / null / undefined passes (the field is optional).
 */
export function validateSourceNote(note: string | null | undefined): string | null {
  if (note == null || note === '') return null
  const s = String(note).trim()
  if (s.length < 1) return 'source_note must not be empty if provided'
  if (s.length > SOURCE_NOTE_MAX_CHARS) {
    return `source_note exceeds ${SOURCE_NOTE_MAX_CHARS} characters (${s.length})`
  }
  for (const domain of SOURCE_NOTE_BLOCKED_DOMAINS) {
    if (s.toLowerCase().includes(domain)) {
      return `source_note must not name aggregator domain "${domain}"`
    }
  }
  return null
}
