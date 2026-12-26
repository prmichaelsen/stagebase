/**
 * The series description for `listings.mjs series update --description`,
 * and a warning for public text (name, description) that names a weekday
 * the series' rrule does not run on (stagebase-validator request,
 * 2026-12-26: a series moved to Sunday still said "Tuesday open mic").
 */

import { parseByDayTokens } from './byday.mjs'
import { DAY_NAME, DAY_NUM } from './schedule-drift.mjs'

export const MAX_DESCRIPTION = 500

/** Returns an error string for a bad description, or null. "" clears it. */
export function validateDescription(text, blockedDomains = []) {
  if (text == null) return null
  if (text.trim().length > MAX_DESCRIPTION) {
    return `--description must be ${MAX_DESCRIPTION} characters or fewer`
  }
  const domain = [...blockedDomains].find(d => text.toLowerCase().includes(d))
  return domain ? `--description must not name aggregator domain "${domain}"` : null
}

/**
 * Warnings for text that names a weekday outside the rrule's BYDAY days.
 * `texts` is { field: text }. An rrule without BYDAY (a one-off) says
 * nothing about weekdays, so it never warns.
 */
export function weekdayWarnings(rrule, texts) {
  const days = [...new Set(parseByDayTokens(rrule).map(t => DAY_NUM[t.day]))]
  if (!days.length) return []
  const runsOn = days.map(d => DAY_NAME[d]).join(', ')
  return Object.entries(texts).flatMap(([field, text]) =>
    DAY_NAME
      .filter((name, d) => !days.includes(d) && new RegExp(`\\b${name}s?\\b`, 'i').test(text ?? ''))
      .map(name => `${field} says "${name}" but the series runs on ${runsOn} (${rrule})`))
}
