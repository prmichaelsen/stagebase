/**
 * The one rule for what status a listing's future events carry: the latest
 * listing check with an empty invalid_reason decides. A later 'unverified'
 * check lowers the events; an older 'likely' or 'confirmed' check never
 * outranks it. A listing must not look more certain than its evidence.
 *
 * Plain .mjs so the Worker (through src/lib/verdict.ts and cron-handler.ts)
 * and scripts/listings.mjs share one definition.
 */

export const DEFAULT_WINDOW_SEC = 30 * 24 * 60 * 60 // 30 days

/**
 * Status for a verdict recorded at verdictAt:
 *   none, unverified, cancelled or unknown → 'unverified'
 *   fresh (inside the window)              → the verdict
 *   stale                                  → one step down
 *
 * @param {string | null} verdict  latest valid listing_checks.new_status
 * @param {number | null} verdictAt  unix seconds of that check
 * @param {number} nowSec
 * @param {number} [windowSec]
 * @returns {'confirmed' | 'likely' | 'unverified'}
 */
export function statusFromVerdict(verdict, verdictAt, nowSec, windowSec = DEFAULT_WINDOW_SEC) {
  if (verdict !== 'confirmed' && verdict !== 'likely') return 'unverified'
  if (verdictAt === null) return 'unverified'
  if (verdictAt > nowSec - windowSec) return verdict
  return verdict === 'confirmed' ? 'likely' : 'unverified'
}

/**
 * One row per series: its latest check with an empty invalid_reason.
 * `where` narrows it, e.g. "AND series_id = 's_x'". rowid breaks a tie
 * between two checks recorded in the same second.
 */
export function latestValidChecksSql(where = '') {
  return `SELECT series_id, new_status, checked_at FROM (
    SELECT series_id, new_status, checked_at,
           ROW_NUMBER() OVER (PARTITION BY series_id ORDER BY checked_at DESC, rowid DESC) AS rn
    FROM listing_checks
    WHERE (invalid_reason IS NULL OR invalid_reason = '') ${where}
  ) WHERE rn = 1`
}

/** Sources whose event status this rule owns. Other sources are left alone. */
const MANAGED = `source IN ('generator', 'crawler')`

/** Series that have future managed events. Bind: today (Phoenix). */
export const SERIES_WITH_FUTURE_EVENTS_SQL =
  `SELECT DISTINCT series_id FROM events WHERE date >= ? AND ${MANAGED}`

/**
 * WHERE clause for one series' future events that disagree with `status`.
 * A host's "happening" answer (events.confirmed_at) given after the latest
 * check is newer evidence for that date, so the event keeps its status.
 * Bind: series_id, today, status, checked_at of the latest check (or 0).
 */
export const MISALIGNED_EVENTS_WHERE =
  `series_id = ? AND date >= ? AND ${MANAGED}
   AND status IN ('confirmed', 'likely', 'unverified') AND status != ?
   AND (confirmed_at IS NULL OR confirmed_at <= ?)`
