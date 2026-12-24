/**
 * Schedule checks for `node scripts/listings.mjs drift-check`.
 *
 * Two report-only checks, kept pure so they can be unit-tested without D1:
 *
 *   scheduleMismatches(rows)  series whose series.rrule disagrees with
 *                             series_schedule.rule_json. The nightly cron
 *                             expands rule_json and ignores rrule, so a fix
 *                             made to only one of them keeps generating the
 *                             old day (Fatso's Pizza, 2026-12-16).
 *   weekdayOrphans(rows)      events whose date is not a day their series'
 *                             rrule allows: wrong weekday for BYDAY=TH, or not
 *                             the nth weekday for a monthly BYDAY=3SU.
 *
 * Weekday numbers follow schedule.ts: 0=Sun .. 6=Sat.
 */

import { parseByDayTokens } from './byday.mjs'

export const DAY_NUM = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 }
export const DAY_NAME = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const NUM_DAY = Object.fromEntries(Object.entries(DAY_NUM).map(([k, v]) => [v, k]))

/** FREQ value from an rrule ('WEEKLY', 'MONTHLY', ...) or null. */
export function rruleFreq(rrule) {
  const m = (rrule ?? '').match(/FREQ=([A-Z]+)/)
  return m ? m[1] : null
}

/** Weekday (0=Sun) of a YYYY-MM-DD date. */
export function weekdayOf(date) {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

/** Which occurrence of its weekday the date is in its month: 1..5. */
function nthInMonth(date) {
  return Math.floor((Number(date.slice(8, 10)) - 1) / 7) + 1
}

/** True when the date is the last occurrence of its weekday in its month. */
function isLastInMonth(date) {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + 7)).getUTCMonth() !== m - 1
}

/** Sorted, comma-joined token list, for comparing rule shapes. */
function key(list) {
  return [...list].sort().join(',')
}

/**
 * Compare series.rrule with series_schedule.rule_json.
 * rows: [{ series_id, rrule, rule_json }] (rule_json as stored, a string).
 * Returns [{ series_id, rrule, rule_json, problem }].
 */
export function scheduleMismatches(rows) {
  const out = []
  for (const r of rows) {
    if (!r.rule_json) continue
    let rule
    try { rule = JSON.parse(r.rule_json) } catch {
      out.push({ series_id: r.series_id, rrule: r.rrule, rule_json: r.rule_json, problem: 'rule_json is not valid JSON' })
      continue
    }
    const freq = rruleFreq(r.rrule)
    const flag = problem => out.push({ series_id: r.series_id, rrule: r.rrule, rule_json: r.rule_json, problem })
    // A one-off has dates and no recurrence: no rrule is the consistent state.
    if (rule.kind === 'oneoff' && !r.rrule) continue
    if (!freq) { flag(`no FREQ in rrule; rule_json kind is ${rule.kind}`); continue }

    if (rule.kind === 'weekly') {
      if (freq !== 'WEEKLY') { flag(`kind mismatch: rrule FREQ=${freq}, rule_json kind weekly`); continue }
      const byday = parseByDayTokens(r.rrule).map(t => DAY_NUM[t.day])
      const days = Array.isArray(rule.days) ? rule.days : []
      if (key(byday) !== key(days)) {
        flag(`days mismatch: rrule BYDAY=${byday.map(n => NUM_DAY[n]).join(',')} vs rule_json days [${days.join(',')}]`)
      }
    } else if (rule.kind === 'monthly') {
      if (freq !== 'MONTHLY') { flag(`kind mismatch: rrule FREQ=${freq}, rule_json kind monthly`); continue }
      if (rule.by !== 'weekday') continue
      const tokens = parseByDayTokens(r.rrule).map(t => `${t.ord}${t.day}`)
      const want = (rule.weeks ?? []).map(w => `${w}${NUM_DAY[rule.day]}`)
      if (key(tokens) !== key(want)) {
        flag(`days mismatch: rrule BYDAY=${tokens.join(',')} vs rule_json ${want.join(',')}`)
      }
    } else if (rule.kind === 'oneoff') {
      flag(`kind mismatch: rrule FREQ=${freq}, rule_json kind oneoff`)
    }
  }
  return out
}

/**
 * True when the date fits the rrule's BYDAY. A plain token (TH) matches the
 * weekday; an ordinal token (3SU, -1FR) also needs the nth/last weekday of
 * the month. Returns null when the rrule has no BYDAY (nothing to check).
 */
export function dateFitsByDay(rrule, date) {
  const tokens = parseByDayTokens(rrule)
  if (tokens.length === 0) return null
  const wd = weekdayOf(date)
  return tokens.some(t => {
    if (DAY_NUM[t.day] !== wd) return false
    if (t.ord == null) return true
    if (t.ord === -1) return isLastInMonth(date)
    return t.ord === nthInMonth(date)
  })
}

/**
 * rows: [{ event_id, series_id, rrule, date, status, source }], already
 * limited to today (Phoenix) and later. Returns the rows that don't fit
 * their series' BYDAY, with the weekday name added.
 */
export function weekdayOrphans(rows) {
  const out = []
  for (const r of rows) {
    if (dateFitsByDay(r.rrule, r.date) !== false) continue
    out.push({
      event_id: r.event_id, series_id: r.series_id, rrule: r.rrule,
      date: r.date, weekday: DAY_NAME[weekdayOf(r.date)],
      status: r.status, source: r.source,
    })
  }
  return out
}

/** Today's date in Phoenix (UTC-7, no DST), as YYYY-MM-DD. */
export function todayPhoenix(now = new Date()) {
  return new Date(now.getTime() - 7 * 60 * 60 * 1000).toISOString().slice(0, 10)
}
