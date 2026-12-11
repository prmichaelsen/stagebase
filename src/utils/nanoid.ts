/**
 * Lightweight ID generator for Workers edge runtime.
 * Uses crypto.getRandomValues (available in both browser + Workers).
 * Output: 21 URL-safe characters (same alphabet as nanoid).
 */

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-'

export function genId(prefix?: string): string {
  const bytes = new Uint8Array(21)
  crypto.getRandomValues(bytes)
  const id = Array.from(bytes, b => ALPHABET[b & 63]).join('')
  return prefix ? `${prefix}_${id}` : id
}

/** Deterministic event ID from series + date — safe to upsert idempotently. */
export function eventId(seriesId: string, date: string): string {
  // e.g. "evt_s_valleybar_su_2026-12-15"
  return `evt_${seriesId}_${date}`
}
