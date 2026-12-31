/**
 * Series field changes for `listings.mjs series update` (and record-check
 * with field flags). Updates the series, keeps series_schedule.rule_json in
 * step, and cascades to future events. With --rrule it also removes future
 * generator events the new rule no longer produces and adds the ones it
 * does, so the site is right before the nightly cron runs
 * (lesson.stagebase-rrule-fix-needs-series-schedule~ada217c0). --dates does
 * the same for a one-off listing's date list (oneoff-dates.mjs).
 *
 * D1 access comes in through `db` ({ query, exec, esc }) so this module
 * has no wrangler dependency of its own.
 * Part of code.stagebase-listings-schedule-change~3ba239b4.
 */

import { todayPhoenix } from './schedule-drift.mjs'
import {
  parseWeeklyRrule, weeklyRuleJson, ruleJsonWithStartTime, ruleJsonWithSignupTime, weeklyDates,
  addDays, endTime, eventInsertSql,
} from './schedule-change.mjs'
import { seriesTarget } from './series-status.mjs'
import { parseSeasonalStart, seasonalStartSql, startTimeOn } from '../../src/lib/seasonal.mjs'
import { weekdayWarnings } from './description.mjs'
import { oneoffDatesOf } from './oneoff.mjs'
import {
  parseDatesFlag, datesRefusal, ruleJsonWithDates, dropEvents, syncOneoffEvents,
} from './oneoff-dates.mjs'

const HORIZON_DAYS = 90       // same 3-month window as src/cron-handler.ts

/** Returns an error string for a bad field flag, or null. */
export function validateFields(f) {
  if (f.start_time != null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(f.start_time)) {
    return '--start-time must be HH:MM (24-hour)'
  }
  if (f.signup_time != null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(f.signup_time)) {
    return '--signup-time must be HH:MM (24-hour)'
  }
  if (f.hosts != null && f.hosts.trim() !== '' && f.hosts.length > 200) {
    return '--hosts must be 200 characters or fewer'
  }
  if (f.duration_min != null) {
    const n = Number(f.duration_min)
    if (!/^\d+$/.test(f.duration_min) || n < 1 || n > 720) return '--duration-min must be 1..720'
  }
  if (f.seasonal_start != null) {
    const p = parseSeasonalStart(f.seasonal_start)
    if (p.error) return `--seasonal-start: ${p.error}`
  }
  if (f.dates != null) {
    if (f.rrule != null) return 'give --dates or --rrule, not both'
    const p = parseDatesFlag(f.dates)
    if (p.error) return `--dates: ${p.error}`
  }
  if (f.rrule != null) {
    const p = parseWeeklyRrule(f.rrule)
    if (p.error) return `--rrule: ${p.error}`
  }
  return null
}

function readSeries({ query, esc }, id) {
  const [s] = query(
    `SELECT s.venue_id, s.name, s.category, s.tags, s.start_time, s.duration_min, ` +
    `s.source_url, s.status, s.rrule, s.description, s.seasonal_start, ss.rule_json FROM series s ` +
    `LEFT JOIN series_schedule ss ON ss.series_id = s.id WHERE s.id = ${esc(id)}`)
  return s
}

/**
 * The series_schedule.rule_json the series should hold after the field flags,
 * worked out before anything is written. A weekly series with no row (propose
 * makes none for rrule series) gets one from its rrule and start time when a
 * sign-up time is set; it produces the same dates as the cron's rrule
 * expander. Returns { ruleJson }, or { error } when --signup-time cannot be
 * applied.
 */
export function planScheduleRule(s, id, f) {
  const startTime = f.start_time ?? s.start_time
  const parsed = f.rrule != null ? parseWeeklyRrule(f.rrule) : null
  let ruleJson = s.rule_json
  if (parsed && s.rule_json) ruleJson = weeklyRuleJson(s.rule_json, parsed, startTime)
  else if (f.start_time != null && s.rule_json) ruleJson = ruleJsonWithStartTime(s.rule_json, startTime) ?? s.rule_json
  if (f.dates != null) ruleJson = ruleJsonWithDates(ruleJson, parseDatesFlag(f.dates).dates)
  if (f.signup_time == null) return { ruleJson }

  const no = why => ({ error: `--signup-time cannot be applied to ${id}: ${why}` })
  if (!ruleJson) {
    const weekly = parseWeeklyRrule(f.rrule ?? s.rrule)
    if (weekly.error) return no(`it has no series_schedule row, and one cannot be made from its rrule (${weekly.error})`)
    if (!startTime) return no('it has no start time (give --start-time too)')
    ruleJson = weeklyRuleJson(null, weekly, startTime)
  }
  const withSignup = ruleJsonWithSignupTime(ruleJson, f.signup_time)
  return withSignup ? { ruleJson: withSignup } : no('its series_schedule rule_json is not readable')
}

/**
 * Why the field flags cannot be applied to this series, or null. record-check
 * asks before it writes the check, so a refused flag leaves nothing half done.
 * A series that does not exist is left to the caller to report.
 */
export function fieldRefusal(db, id, f) {
  const s = readSeries(db, id)
  return s ? flagRefusal(s, id, f) ?? planScheduleRule(s, id, f).error ?? null : null
}

function flagRefusal(s, id, f) {
  return seasonalRefusal(s, id, f) ?? datesRefusal(s, id, f.dates, todayPhoenix())
}

/** Months only mean something for a series that repeats. */
function seasonalRefusal(s, id, f) {
  if (!f.seasonal_start || (f.rrule ?? s.rrule)) return null
  return `--seasonal-start cannot be applied to ${id}: it has no rrule`
}

/**
 * Apply field flags { category, name, description, tags, start_time, signup_time, hosts,
 * duration_min, rrule, dates } (null = unchanged). Returns a summary of what changed, with
 * "warnings" when a new name, description or rrule leaves the public text naming a
 * weekday the series does not run on. The text is not rewritten.
 */
export function applyFieldChanges(db, id, f) {
  const { query, exec, esc } = db
  const s = readSeries(db, id)
  if (!s) throw new Error(`Series not found: ${id}`)
  const refusal = flagRefusal(s, id, f)
  if (refusal) throw new Error(refusal)
  const { ruleJson, error } = planScheduleRule(s, id, f)
  if (error) throw new Error(error)
  const seasonal = f.seasonal_start != null ? parseSeasonalStart(f.seasonal_start).json : s.seasonal_start
  const today = todayPhoenix()
  const startTime = f.start_time ?? s.start_time
  const duration = f.duration_min != null ? Number(f.duration_min) : s.duration_min
  const parsed = f.rrule != null ? parseWeeklyRrule(f.rrule) : null
  const rrule = f.rrule != null ? f.rrule.toUpperCase() : null

  // Fields copied onto events
  const copied = []
  if (f.category != null) copied.push(`category = ${esc(f.category)}`)
  if (f.name != null) copied.push(`name = ${esc(f.name)}`)
  if (f.tags != null) copied.push(`tags = ${esc(f.tags)}`)
  if (f.start_time != null) copied.push(`start_time = ${esc(f.start_time)}`)

  const seriesSet = [...copied]
  // --hosts "A, B": public host names; empty string clears them.
  if (f.hosts != null) {
    const names = f.hosts.split(',').map(n => n.trim()).filter(Boolean).join(', ')
    seriesSet.push(`host_names = ${names ? esc(names) : 'NULL'}`)
  }
  // --description lives on the series only; "" clears it.
  if (f.description != null) {
    const text = f.description.trim()
    seriesSet.push(`description = ${text ? esc(text) : 'NULL'}`)
  }
  if (f.duration_min != null) seriesSet.push(`duration_min = ${duration}`)
  if (rrule != null) seriesSet.push(`rrule = ${esc(rrule)}`)
  if (f.seasonal_start != null) seriesSet.push(`seasonal_start = ${seasonal ? esc(seasonal) : 'NULL'}`)
  exec(`UPDATE series SET ${[...seriesSet, 'updated_at = unixepoch()'].join(', ')} WHERE id = ${esc(id)};`)

  // series_schedule.rule_json drives the cron; keep it in step.
  const scheduleUpdated = ruleJson !== s.rule_json
  if (scheduleUpdated) {
    exec(`INSERT INTO series_schedule (series_id, rule_json) VALUES (${esc(id)}, ${esc(ruleJson)}) ` +
      `ON CONFLICT(series_id) DO UPDATE SET rule_json = excluded.rule_json;`)
  }

  // Cascade to future events (Phoenix today and later).
  const evSet = [...copied]
  if (f.start_time != null || f.duration_min != null) evSet.push(`end_time = ${esc(endTime(startTime, duration))}`)
  // A seasonal series has a time per month, set date by date below.
  const retime = f.seasonal_start != null ||
    (seasonal != null && (f.start_time != null || f.duration_min != null))
  let eventsUpdated = 0
  if (evSet.length || retime) {
    eventsUpdated = query(`SELECT COUNT(*) AS cnt FROM events ` +
      `WHERE series_id = ${esc(id)} AND date >= ${esc(today)}`)[0]?.cnt ?? 0
    if (eventsUpdated > 0 && evSet.length) {
      exec(`UPDATE events SET ${evSet.join(', ')}, updated_at = unixepoch() ` +
        `WHERE series_id = ${esc(id)} AND date >= ${esc(today)};`)
    }
    if (eventsUpdated > 0 && retime) retimeEvents(db, id, today, duration)
  }

  const out = { schedule_updated: scheduleUpdated, rule_json: ruleJson, events_updated: eventsUpdated }
  if (rrule != null || f.name != null || f.description != null) {
    const warnings = weekdayWarnings(rrule ?? s.rrule, {
      name: f.name ?? s.name, description: f.description ?? s.description,
    })
    if (warnings.length) out.warnings = warnings
  }
  if (parsed) Object.assign(out, regenerate(db, id, s, { ...parsed, startDate: anchorOf(ruleJson) }, {
    today, startTime, duration, seasonal,
    name: f.name ?? s.name, category: f.category ?? s.category, tags: f.tags ?? s.tags,
  }))
  if (f.dates != null) {
    Object.assign(out, syncOneoffEvents(db, id, {
      before: oneoffDatesOf(s.rule_json), after: oneoffDatesOf(ruleJson), today, active: s.status === 'active',
    }))
  }
  return out
}

/** Set each future event's start and end to what its series gives that date. */
function retimeEvents({ exec, esc }, id, today, duration) {
  const from = `series_id = ${esc(id)} AND date >= ${esc(today)}`
  const start = `(SELECT ${seasonalStartSql('events.date', 's')} FROM series s WHERE s.id = ${esc(id)})`
  exec(`UPDATE events SET start_time = ${start}, updated_at = unixepoch() WHERE ${from};`)
  if (!duration) return
  exec(`UPDATE events SET end_time = strftime('%H:%M', start_time, '+${Number(duration)} minutes') ` +
    `WHERE ${from} AND start_time IS NOT NULL;`)
}

function anchorOf(ruleJson) {
  try {
    const r = JSON.parse(ruleJson ?? 'null')
    if (r?.kind === 'weekly' && r.startDate) return r.startDate
  } catch { /* fall through */ }
  return '2000-01-02'
}

/**
 * Bring future generator events in line with a new weekly rule. Events the
 * rule no longer produces are deleted, or cancelled when a listing check or
 * a reminder points at them. Missing dates inside the cron horizon are
 * inserted. Manual or scout events (source != 'generator') are left alone.
 */
function regenerate(db, id, s, rule, v) {
  const { query, exec, esc } = db
  const fits = d => weeklyDates(rule, d, d).length > 0
  const future = query(`SELECT id, date, source FROM events ` +
    `WHERE series_id = ${esc(id)} AND date >= ${esc(v.today)}`)
  const drop = dropEvents(db, id, future.filter(e => !fits(e.date)))
  const stmts = [...drop.stmts]

  let inserted = []
  if (s.status === 'active') {
    const have = new Set(future.map(e => e.date))
    const skips = new Set(query(`SELECT date FROM occurrence_exceptions WHERE series_id = ${esc(id)} ` +
      `AND date >= ${esc(v.today)} AND status IN ('skipped', 'paused', 'ended')`).map(r => r.date))
    inserted = weeklyDates(rule, v.today, addDays(v.today, HORIZON_DAYS))
      .filter(d => !have.has(d) && !skips.has(d))
    // Same status rule as the cron: the latest valid check decides.
    const { status } = seriesTarget(db, id)
    for (const d of inserted) {
      const startTime = startTimeOn(d, v.startTime, v.seasonal)
      stmts.push(eventInsertSql(esc, {
        seriesId: id, venueId: s.venue_id, name: v.name, category: v.category, tags: v.tags,
        date: d, startTime, endTime: endTime(startTime, v.duration), status, sourceUrl: s.source_url,
      }))
    }
  }
  if (stmts.length) exec(stmts.join('\n'))
  return {
    events_deleted: drop.deleted,
    events_cancelled: drop.cancelled,
    events_inserted: inserted,
  }
}
