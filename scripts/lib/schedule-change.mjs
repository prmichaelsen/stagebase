/**
 * @scry.entry
 * id: code.stagebase-listings-schedule-change~3ba239b4
 * kind: code
 * status: active
 * weight: 0.5
 * tags: ["topic:stagebase", "stagebase", "topic:listings", "listings",
 *        "topic:rrule", "rrule", "series_schedule", "rule_json",
 *        "browser-verified", "url-guard"]
 * summary: >
 *   Pure helpers for scripts/listings.mjs: parse a weekly rrule for
 *   `series update --rrule`, rebuild series_schedule.rule_json to match,
 *   list the dates a weekly rule produces (same alignment as the cron's
 *   expandWeekly in src/lib/schedule.ts), compute an event end_time, and
 *   decide whether record-check's curl 2xx URL guard applies (skipped for
 *   --browser-verified). field-changes.mjs uses weeklyRuleJson to make the
 *   series_schedule row a weekly series lacks when --signup-time is set, and
 *   refuses a field flag a series cannot take before anything is written.
 *   Also: sign-up time, no series_schedule row, change series day, change rrule, weekly
 *   interval, biweekly to weekly, end_time recompute, Cloudflare 403 curl,
 *   browser verified evidence.
 * rationale: >
 *   Kept out of listings.mjs so the logic is unit-tested without D1.
 *   Requested by stagebase-validator 2026-12-19 (Dubliner open mic).
 * applies: >
 *   changing a Stagebase series schedule, recording a check for a page
 *   that blocks curl, regenerating events after a schedule fix
 * seeded_questions:
 *   - "How do I change a Stagebase series rrule?"
 *   - "listings.mjs --rrule --browser-verified"
 *   - "Series has no series_schedule row to hold a sign-up time"
 * @scry.entry.end
 */

import { DAY_NUM } from './schedule-drift.mjs'

const EPOCH_SUNDAY = '2000-01-02'

/**
 * Parse FREQ=WEEKLY[;INTERVAL=n];BYDAY=XX[,YY] into { everyWeeks, days }.
 * Returns { error } for anything else (monthly rules, ordinal tokens,
 * unknown parts), so the caller refuses rather than guesses.
 */
export function parseWeeklyRrule(rrule) {
  const parts = String(rrule ?? '').split(';').filter(Boolean)
  const kv = {}
  for (const p of parts) {
    const [k, v] = p.split('=')
    if (!k || v == null) return { error: `bad rrule part "${p}"` }
    kv[k.toUpperCase()] = v.toUpperCase()
  }
  if (kv.FREQ !== 'WEEKLY') return { error: 'only FREQ=WEEKLY rrules can be set with --rrule' }
  for (const k of Object.keys(kv)) {
    if (!['FREQ', 'INTERVAL', 'BYDAY', 'WKST'].includes(k)) return { error: `unsupported rrule part ${k}` }
  }
  if (!kv.BYDAY) return { error: 'rrule needs BYDAY' }
  const days = []
  for (const tok of kv.BYDAY.split(',')) {
    if (!(tok in DAY_NUM)) return { error: `BYDAY token "${tok}" is not a plain weekday (SU..SA)` }
    if (!days.includes(DAY_NUM[tok])) days.push(DAY_NUM[tok])
  }
  const everyWeeks = kv.INTERVAL == null ? 1 : Number(kv.INTERVAL)
  if (!Number.isInteger(everyWeeks) || everyWeeks < 1) return { error: 'INTERVAL must be a whole number >= 1' }
  return { everyWeeks, days: days.sort((a, b) => a - b) }
}

/**
 * New rule_json string for a weekly rule. Keeps the old startDate anchor
 * and a signupTime that differed from the old startTime.
 */
export function weeklyRuleJson(oldRuleJson, parsed, startTime) {
  let old = {}
  try { old = oldRuleJson ? JSON.parse(oldRuleJson) : {} } catch { old = {} }
  const keepSignup = old.signupTime && old.signupTime !== old.startTime
  return JSON.stringify({
    kind: 'weekly',
    everyWeeks: parsed.everyWeeks,
    days: parsed.days,
    startDate: old.kind === 'weekly' && old.startDate ? old.startDate : EPOCH_SUNDAY,
    startTime,
    signupTime: keepSignup ? old.signupTime : startTime,
  })
}

/** rule_json with startTime changed (and signupTime when it tracked it). */
export function ruleJsonWithStartTime(ruleJson, startTime) {
  let rule
  try { rule = JSON.parse(ruleJson) } catch { return null }
  if (!rule.signupTime || rule.signupTime === rule.startTime) rule.signupTime = startTime
  rule.startTime = startTime
  return JSON.stringify(rule)
}

/** rule_json with an explicit sign-up time (null if the JSON is unreadable). */
export function ruleJsonWithSignupTime(ruleJson, signupTime) {
  let rule
  try { rule = JSON.parse(ruleJson) } catch { return null }
  rule.signupTime = signupTime
  return JSON.stringify(rule)
}

function addDays(date, n) {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

function weeksSince(date, epoch) {
  const [ey, em, ed] = epoch.split('-').map(Number)
  const [y, m, d] = date.split('-').map(Number)
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ey, em - 1, ed)) / (7 * 86400000))
}

/**
 * Dates from `from` to `to` inclusive that a weekly rule produces.
 * Same test as expandWeekly in src/lib/schedule.ts, so the script and
 * the nightly cron agree on which dates belong to the series.
 */
export function weeklyDates({ everyWeeks, days, startDate = EPOCH_SUNDAY }, from, to) {
  const out = []
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const [y, m, dd] = d.split('-').map(Number)
    const wd = new Date(Date.UTC(y, m - 1, dd)).getUTCDay()
    if (days.includes(wd) && weeksSince(d, startDate) % everyWeeks === 0) out.push(d)
  }
  return out
}

export { addDays }

/**
 * One INSERT OR IGNORE for a generated event row. The id is the cron's
 * (eventId in src/utils/nanoid.ts), so a row written here is the row the
 * nightly cron would have written.
 */
export function eventInsertSql(esc, e) {
  return `INSERT OR IGNORE INTO events (id, series_id, venue_id, name, category, tags, ` +
    `date, start_time, end_time, status, source, source_url, created_at, updated_at) VALUES (` +
    `${esc(`evt_${e.seriesId}_${e.date}`)}, ${esc(e.seriesId)}, ${esc(e.venueId)}, ${esc(e.name)}, ` +
    `${esc(e.category)}, ${esc(e.tags)}, ${esc(e.date)}, ${esc(e.startTime)}, ${esc(e.endTime)}, ` +
    `${esc(e.status)}, 'generator', ${esc(e.sourceUrl)}, unixepoch(), unixepoch());`
}

/** End time HH:MM from start + duration, wrapping past midnight; null if either is missing. */
export function endTime(startTime, durationMin) {
  if (!startTime || !durationMin) return null
  const [h, m] = startTime.split(':').map(Number)
  const t = h * 60 + m + Number(durationMin)
  return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}

/**
 * True when record-check must see HTTP 2xx from curl before recording.
 * unverified/cancelled never need it; --browser-verified skips it because
 * the checker loaded the page in a browser (sites behind Cloudflare 403 curl).
 */
export function urlGuardApplies(status, browserVerified) {
  if (status === 'unverified' || status === 'cancelled') return false
  return !browserVerified
}
