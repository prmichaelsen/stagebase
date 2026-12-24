/**
 * @scry.entry
 * id: code.stagebase-listings-oneoff~3b357422
 * kind: code
 * status: active
 * weight: 0.6
 * tags: ["topic:stagebase", "stagebase", "topic:listings", "listings",
 *        "one-off", "oneoff", "dated-listing", "propose", "series_schedule",
 *        "no-rrule"]
 * summary: >
 *   Helpers for one-off (dated, non-recurring) Stagebase listings in
 *   scripts/listings.mjs. `propose` accepts a candidate with no
 *   series.rrule and `series.dates: ["YYYY-MM-DD", ...]` (or
 *   `series.date`): the series row has rrule NULL and a series_schedule
 *   row holds a ScheduleRule of kind 'oneoff' with those dates, which the
 *   nightly cron expands into exactly those events. `series promote`
 *   inserts the event rows at once. Also: one-off listing, single date
 *   open mic, dated event, no recurrence, series.dates, oneoff rule_json,
 *   one night only, Eventbrite single date, propose without rrule.
 * rationale: >
 *   Hosts who post each date on its own state no recurrence, and a guessed
 *   rrule puts dates on the site that no source supports. stagebase-scout
 *   was blocked on the Turquoise Wine Bar Jan 14, 2027 poetry mic
 *   (request of 2026-12-24).
 * applies: >
 *   proposing a one-off open mic, listing an event with no stated
 *   recurrence, promoting a one-off series, reading why a series has a
 *   null rrule
 * seeded_questions:
 *   - "How do I propose a one-off open mic with listings.mjs?"
 *   - "Where are a one-off listing's dates stored?"
 *   - "series.dates propose no rrule"
 * @scry.entry.end
 */

import { dateFitsByDay } from './schedule-drift.mjs'
import { addDays, endTime, eventInsertSql } from './schedule-change.mjs'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const HORIZON_DAYS = 90            // same 3-month window as src/cron-handler.ts
const VERDICT_WINDOW = 30 * 86400  // DEFAULT_WINDOW_SEC in src/lib/verdict.ts
const NEAR_MINUTES = 30            // same window as the recurring duplicate check

function isRealDate(d) {
  if (typeof d !== 'string' || !DATE_RE.test(d)) return false
  const [y, m, day] = d.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, day))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === day
}

function timeToMin(t) {
  if (!t) return null
  const [h, m] = String(t).split(':').map(Number)
  return h * 60 + m
}

function near(a, b) {
  return Math.abs((timeToMin(a) ?? 0) - (timeToMin(b) ?? 0)) < NEAR_MINUTES
}

/**
 * Read the one-off dates of a propose candidate.
 * Accepts `series.dates` (array) and/or `series.date` (one string).
 *
 * @returns null when the candidate names no date at all;
 *          { error } when a date or the start time is unusable;
 *          { dates } sorted and de-duplicated otherwise.
 */
export function parseOneoffDates(series, today) {
  const hasDates = series.dates != null
  const hasDate = series.date != null
  if (!hasDates && !hasDate) return null
  if (hasDates && !Array.isArray(series.dates)) {
    return { error: 'series.dates must be an array of YYYY-MM-DD strings, e.g. ["2027-01-14"]' }
  }
  const raw = [...(hasDates ? series.dates : []), ...(hasDate ? [series.date] : [])]
  if (raw.length === 0) return { error: 'series.dates is empty: give at least one YYYY-MM-DD date' }
  for (const d of raw) {
    if (!isRealDate(d)) return { error: `series.dates: "${d}" is not a real YYYY-MM-DD date` }
    if (d < today) return { error: `series.dates: ${d} is in the past (today in Phoenix is ${today})` }
  }
  if (!TIME_RE.test(series.start_time ?? '')) {
    return { error: 'series.start_time (HH:MM, 24-hour) is required for a one-off listing' }
  }
  return { dates: [...new Set(raw)].sort() }
}

/** The series_schedule.rule_json of a one-off (OneoffRule in src/lib/schedule.ts). */
export function oneoffRuleJson(dates, startTime, signupTime = startTime) {
  return JSON.stringify({ kind: 'oneoff', dates: [...dates].sort(), startTime, signupTime })
}

/** The dates of a one-off rule_json, or null when it is not a one-off rule. */
export function oneoffDatesOf(ruleJson) {
  if (!ruleJson) return null
  try {
    const rule = JSON.parse(ruleJson)
    return rule?.kind === 'oneoff' && Array.isArray(rule.dates) ? [...rule.dates].sort() : null
  } catch { return null }
}

/**
 * Compare a one-off candidate with what the venue already has.
 *
 * @param venueSeries  rows { id, name, status, rrule, start_time, rule_json }
 *                     of every series at the venue
 * @param venueEvents  rows { series_id, date, start_time } of events at the
 *                     venue on the candidate's dates whose series has no rrule
 *                     (one-offs entered by hand, with no schedule row)
 * @returns { duplicate, overlaps }
 *   duplicate  { existing_id, existing_name } when a one-off at the venue
 *              has one of the dates and starts within 30 minutes, else null
 *   overlaps   recurring series at the venue whose rule also lands on one
 *              of the dates within 30 minutes. A warning, never a refusal:
 *              the recurring rule may be an unevidenced guess.
 */
export function compareWithVenue({ dates, startTime }, venueSeries, venueEvents = []) {
  const byId = new Map(venueSeries.map(r => [r.id, r]))
  for (const r of venueSeries) {
    const theirs = oneoffDatesOf(r.rule_json)
    if (!theirs) continue
    if (theirs.some(d => dates.includes(d)) && near(startTime, r.start_time)) {
      return { duplicate: { existing_id: r.id, existing_name: r.name }, overlaps: [] }
    }
  }
  for (const e of venueEvents) {
    if (dates.includes(e.date) && near(startTime, e.start_time)) {
      return {
        duplicate: { existing_id: e.series_id, existing_name: byId.get(e.series_id)?.name ?? null },
        overlaps: [],
      }
    }
  }
  const overlaps = []
  for (const r of venueSeries) {
    if (!r.rrule || !near(startTime, r.start_time)) continue
    const hit = dates.filter(d => dateFitsByDay(r.rrule, d) === true)
    if (hit.length) overlaps.push({ id: r.id, name: r.name, status: r.status, rrule: r.rrule, dates: hit })
  }
  return { duplicate: null, overlaps }
}

/** Run compareWithVenue against the database. */
export function checkOneoffAgainstVenue(db, { venueId, dates, startTime }) {
  const { query, esc } = db
  const venueSeries = query(
    `SELECT s.id, s.name, s.status, s.rrule, s.start_time, ss.rule_json FROM series s ` +
    `LEFT JOIN series_schedule ss ON ss.series_id = s.id WHERE s.venue_id = ${esc(venueId)}`)
  if (!venueSeries.length) return { duplicate: null, overlaps: [] }
  const venueEvents = query(
    `SELECT e.series_id, e.date, e.start_time FROM events e JOIN series s ON s.id = e.series_id ` +
    `WHERE s.venue_id = ${esc(venueId)} AND s.rrule IS NULL ` +
    `AND e.date IN (${dates.map(esc).join(', ')})`)
  return compareWithVenue({ dates, startTime }, venueSeries, venueEvents)
}

/**
 * After a one-off series becomes active, insert its event rows so the site
 * shows the dates before the nightly cron runs. Same ids, window and status
 * rule as the cron, so the cron's own INSERT OR IGNORE is a no-op later.
 * Only the dates in the rule are written; nothing else is generated.
 *
 * @returns null when the series is not a one-off, else the dates inserted.
 */
export function insertOneoffEvents(db, id, today) {
  const { query, exec, esc } = db
  const [s] = query(
    `SELECT s.venue_id, s.name, s.category, s.tags, s.start_time, s.duration_min, ` +
    `s.source_url, ss.rule_json FROM series s ` +
    `LEFT JOIN series_schedule ss ON ss.series_id = s.id WHERE s.id = ${esc(id)}`)
  const dates = oneoffDatesOf(s?.rule_json)
  if (!dates) return null
  const horizon = addDays(today, HORIZON_DAYS)
  const have = new Set(query(`SELECT date FROM events WHERE series_id = ${esc(id)}`).map(r => r.date))
  const skips = new Set(query(`SELECT date FROM occurrence_exceptions WHERE series_id = ${esc(id)} ` +
    `AND status IN ('skipped', 'paused', 'ended')`).map(r => r.date))
  const toInsert = dates.filter(d => d >= today && d <= horizon && !have.has(d) && !skips.has(d))
  if (!toInsert.length) return []
  const verdict = query(`SELECT new_status FROM listing_checks WHERE series_id = ${esc(id)} ` +
    `AND new_status IN ('confirmed', 'likely') ` +
    `AND checked_at > unixepoch() - ${VERDICT_WINDOW} ORDER BY checked_at DESC LIMIT 1`)[0]
  const status = verdict?.new_status ?? 'unverified'
  const end = endTime(s.start_time, s.duration_min)
  exec(toInsert.map(date => eventInsertSql(esc, {
    seriesId: id, venueId: s.venue_id, name: s.name, category: s.category, tags: s.tags,
    date, startTime: s.start_time, endTime: end, status, sourceUrl: s.source_url,
  })).join('\n'))
  return toInsert
}
