/**
 * Verdict-to-event-status helpers.
 *
 * A single rule (statusFromVerdict) governs what status a generated event
 * should carry, based on the series' latest listing_checks verdict.
 * Both the cron generator step and the cron stale step use this helper
 * so they cannot disagree.
 *
 * Rules (from directive 2026-12-14):
 *   - No verdict, or verdict = 'unverified': → 'unverified'
 *   - Verdict within freshness window (30 days by default): → verdict as-is
 *   - Verdict stale (> window): demote one step
 *       confirmed → likely
 *       likely    → unverified
 *   - 'cancelled' is a lifecycle state, not passed here (handled upstream)
 */

export type EventStatus = 'confirmed' | 'likely' | 'unverified'

export const DEFAULT_WINDOW_SEC = 30 * 24 * 60 * 60  // 30 days

/**
 * Returns the status a generated event should carry.
 *
 * @param verdict    The latest listing_checks.new_status for the series,
 *                   or null if no check has ever been recorded.
 * @param verdictAt  Unix timestamp (seconds) when that verdict was recorded,
 *                   or null if no check.
 * @param nowSec     Current unix time in seconds (injected for testability).
 * @param windowSec  Freshness window in seconds (default: DEFAULT_WINDOW_SEC).
 */
export function statusFromVerdict(
  verdict: string | null,
  verdictAt: number | null,
  nowSec: number,
  windowSec: number = DEFAULT_WINDOW_SEC,
): EventStatus {
  if (!verdict || verdict === 'unverified' || verdictAt === null) {
    return 'unverified'
  }
  if (verdict !== 'confirmed' && verdict !== 'likely') {
    // Unrecognised or non-scoring verdict (e.g. 'cancelled' — handled upstream)
    return 'unverified'
  }
  const isFresh = verdictAt > nowSec - windowSec
  if (isFresh) return verdict as EventStatus
  // Stale: demote one step
  return verdict === 'confirmed' ? 'likely' : 'unverified'
}
