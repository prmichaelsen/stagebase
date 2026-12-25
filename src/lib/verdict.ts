/**
 * Verdict-to-event-status helpers.
 *
 * The rule lives in ./verdict-rule.mjs so the Worker and scripts/listings.mjs
 * share it: the latest listing check with an empty invalid_reason decides a
 * series' future event status.
 *
 *   - No verdict, or verdict = 'unverified': → 'unverified'
 *   - Verdict within freshness window (30 days by default): → verdict as-is
 *   - Verdict stale (> window): demote one step
 *       confirmed → likely
 *       likely    → unverified
 *   - 'cancelled' is a lifecycle state (handled upstream)
 */

export type EventStatus = 'confirmed' | 'likely' | 'unverified'

export { DEFAULT_WINDOW_SEC, statusFromVerdict } from './verdict-rule.mjs'
