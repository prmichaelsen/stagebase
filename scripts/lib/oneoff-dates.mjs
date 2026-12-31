/**
 * @scry.entry
 * id: code.stagebase-oneoff-dates~8cadbed2
 * kind: code
 * status: active
 * weight: 0.5
 * tags: ["topic:stagebase", "stagebase", "topic:listings", "listings",
 *        "one-off", "oneoff", "dates", "series_schedule"]
 * summary: >
 *   Change the dates of a one-off Stagebase listing that already exists:
 *   `listings.mjs series update --id <id> --dates 2027-01-10,2027-01-17`.
 *   The list replaces the stored one. Start and sign-up times stay. An
 *   active listing gets rows for its new dates within 90 days, and future
 *   rows for dropped dates are deleted, or cancelled when a check or a
 *   reminder points at them. dropEvents is shared with --rrule. Also: add
 *   a date, more dates, --dates, venue posted next month, replace date
 *   list, remove a date from a one-off, revive a cancelled date.
 * rationale: >
 *   A one-off could be given dates only at propose, and proposing it again
 *   is refused as a duplicate. Requested by stagebase-validator 2026-12-31
 *   (UNA East Valley, three more January Sundays).
 * applies: >
 *   adding dates to a one-off listing, dropping a date from a one-off
 *   listing, changing how --rrule or --dates removes future events
 * seeded_questions:
 *   - "How do I add dates to an existing one-off Stagebase listing?"
 *   - "What happens to the event when a one-off's date is dropped?"
 *   - "listings.mjs series update --dates"
 * @scry.entry.end
 */

import { isRealDate, oneoffDatesOf, insertOneoffEvents } from './oneoff.mjs'
import { seriesTarget } from './series-status.mjs'

/** Read --dates "YYYY-MM-DD,YYYY-MM-DD": { dates } sorted without repeats, or { error }. */
export function parseDatesFlag(text) {
  const raw = String(text).split(',').map(d => d.trim())
  if (raw.some(d => d === '')) {
    return { error: 'needs YYYY-MM-DD dates separated by commas, with no empty item (quote the list if it has spaces)' }
  }
  const bad = raw.find(d => !isRealDate(d))
  if (bad != null) return { error: `"${bad}" is not a real YYYY-MM-DD date` }
  return { dates: [...new Set(raw)].sort() }
}

/** Why --dates cannot be applied to series `s` ({ rrule, rule_json }), or null. */
export function datesRefusal(s, id, text, today) {
  if (text == null) return null
  const no = why => `--dates cannot be applied to ${id}: ${why}`
  if (s.rrule) return no(`it repeats (${s.rrule}); --dates is for one-off listings`)
  const stored = oneoffDatesOf(s.rule_json)
  if (!stored) return no('it has no one-off date list in series_schedule')
  const { dates, error } = parseDatesFlag(text)
  if (error) return `--dates: ${error}`
  const past = dates.filter(d => d < today && !stored.includes(d))
  if (past.length) return no(`${past.join(', ')} is in the past and not already stored (today in Phoenix is ${today})`)
  return null
}

/** A one-off rule_json with its date list replaced; its times are kept. */
export function ruleJsonWithDates(ruleJson, dates) {
  return JSON.stringify({ ...JSON.parse(ruleJson), dates })
}

/**
 * Split generator events that no longer belong to a series into rows to
 * delete and rows to cancel (a listing check or a reminder points at them),
 * with the SQL that does it. Events from other sources are left alone.
 */
export function dropEvents({ query, esc }, id, events) {
  const deleted = []
  const cancelled = []
  for (const e of events) {
    if (e.source !== 'generator') continue
    const n = query(
      `SELECT (SELECT COUNT(*) FROM listing_checks WHERE event_id = ${esc(e.id)}) + ` +
      `(SELECT COUNT(*) FROM reminders WHERE series_id = ${esc(id)} ` +
      `AND occurrence_date = ${esc(e.date)}) AS n`)[0]?.n ?? 0
    ;(n > 0 ? cancelled : deleted).push(e)
  }
  const stmts = [
    ...deleted.map(e => `DELETE FROM events WHERE id = ${esc(e.id)};`),
    ...cancelled.map(e => `UPDATE events SET status = 'cancelled', updated_at = unixepoch() WHERE id = ${esc(e.id)};`),
  ]
  return { deleted: deleted.map(e => e.date), cancelled: cancelled.map(e => e.date), stmts }
}

/**
 * Bring future events in line with a one-off's new date list, after its
 * series and series_schedule rows are written. A date that is added again
 * after its row was cancelled gets that row back at the current status.
 */
export function syncOneoffEvents(db, id, { before, after, today, active }) {
  const { query, exec, esc } = db
  const added = after.filter(d => !before.includes(d))
  const removed = before.filter(d => !after.includes(d))
  const future = query(`SELECT id, date, source, status FROM events ` +
    `WHERE series_id = ${esc(id)} AND date >= ${esc(today)}`)
  const drop = dropEvents(db, id, future.filter(e => removed.includes(e.date)))
  const stmts = [...drop.stmts]

  const revive = active
    ? future.filter(e => added.includes(e.date) && e.source === 'generator' && e.status === 'cancelled')
    : []
  if (revive.length) {
    const { status } = seriesTarget(db, id)
    stmts.push(`UPDATE events SET status = ${esc(status)}, updated_at = unixepoch() ` +
      `WHERE id IN (${revive.map(e => esc(e.id)).join(', ')});`)
  }
  if (stmts.length) exec(stmts.join('\n'))

  return {
    dates: after, dates_added: added, dates_removed: removed,
    events_deleted: drop.deleted,
    events_cancelled: drop.cancelled,
    events_restored: revive.map(e => e.date),
    events_inserted: active ? insertOneoffEvents(db, id, today) : [],
  }
}
