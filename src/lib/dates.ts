/**
 * Date and time formatting helpers.
 *
 * Phoenix stays at UTC-7 year-round (no DST). All times are stored as local.
 *
 * IMPORTANT: Never use toISOString().slice(0,10) for "today" — that is UTC
 * and returns tomorrow's date after 5 PM Phoenix time. Use todayPhoenix().
 */

import { DAY_SHORT, DAY_LONG, MONTH_SHORT, RRULE_DAY } from './labels'

/** Today's date as YYYY-MM-DD in Phoenix local time (UTC-7, no DST). */
export function todayPhoenix(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Phoenix' }).format(new Date())
}

/**
 * YYYY-MM-DD → { date: 'Mon Dec 15', dow: 1 } in a locale-independent format.
 * Uses T12:00:00 to avoid UTC-midnight date-shift when parsing.
 */
export function parseDateLocal(dateStr: string): { dow: number; dayShort: string; monthShort: string; day: number } {
  const dt = new Date(dateStr + 'T12:00:00')
  return {
    dow:        dt.getDay(),
    dayShort:   DAY_SHORT[dt.getDay()],
    monthShort: MONTH_SHORT[dt.getMonth()],
    day:        dt.getDate(),
  }
}

/**
 * Format a 24h "HH:MM" time string to [display, ampm] tuple.
 * Returns ['TBA', ''] for missing times.
 * On-the-hour times omit the ":00": "19:00" → ["7", "PM"].
 * Off-the-hour times include minutes: "18:30" → ["6:30", "PM"].
 */
export function fmtTimeParts(t: string | null | undefined): [string, string] {
  if (!t) return ['TBA', '']
  const [h, m] = t.split(':').map(Number)
  const ap = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 || 12
  const hm = m === 0 ? `${h12}` : `${h12}:${String(m).padStart(2, '0')}`
  return [hm, ap]
}

/**
 * Format a 24h "HH:MM" time string to a single human-readable string.
 * "7 PM" on the hour, "6:30 PM" otherwise.
 * Returns 'TBA' for missing/null input.
 */
export function fmtTime(t: string | null | undefined): string {
  const [hm, ap] = fmtTimeParts(t)
  return ap ? `${hm} ${ap}` : hm
}

/** Format a YYYY-MM-DD date string to "Mon Dec 15". */
export function fmtDate(d: string): string {
  const { dayShort, monthShort, day } = parseDateLocal(d)
  return `${dayShort} ${monthShort} ${day}`
}

/** Format a Unix timestamp (seconds) to "Dec 15, 2026". */
export function fmtCheckedDate(ts: number | null): string {
  if (!ts) return 'not yet checked'
  const d = new Date(ts * 1000)
  return `${MONTH_SHORT[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`
}

/**
 * Format a YYYY-MM-DD date for search result headers.
 * "Tonight" if same as today; otherwise "Monday 12/15".
 */
export function formatSearchDate(date: string): string {
  const today = todayPhoenix()
  if (date === today) return 'Tonight'
  const { dow, day } = parseDateLocal(date)
  const month = parseInt(date.split('-')[1], 10)
  return `${DAY_LONG[dow]} ${month}/${day}`
}

/** Parse a FREQ=WEEKLY rrule to a human-readable recurrence label. */
export function rruleRecurrenceLabel(rrule: string | null): string | null {
  if (!rrule) return null
  const r = rrule.replace(/^RRULE:/, '')
  const freq   = r.match(/FREQ=(\w+)/)?.[1]
  const byday  = r.match(/BYDAY=([A-Z,]+)/)?.[1]
  if (freq === 'WEEKLY' && byday) {
    const days = byday.split(',').map(d => RRULE_DAY[d] ?? d).join(', ')
    return `Every ${days}`
  }
  if (freq === 'WEEKLY') return 'Every week'
  if (freq === 'MONTHLY') return 'Monthly'
  return null
}
