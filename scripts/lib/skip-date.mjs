/**
 * @scry.entry
 * id: code.stagebase-listings-skip-date~2f5bad7c
 * kind: code
 * status: active
 * weight: 0.5
 * tags: ["topic:stagebase", "stagebase", "topic:listings", "listings",
 *        "occurrence_exceptions", "skip-date", "cancel-one-date"]
 * summary: >
 *   Helpers for `listings.mjs series skip-date` and `series unskip-date`:
 *   cancel one date of a recurring Stagebase series without touching the
 *   rest. Writes an occurrence_exceptions row ('skipped', public note), the
 *   same row the host skip endpoint writes. The event row is left alone;
 *   feeds hide the date, the series page shows it as skipped with the note,
 *   and the nightly cron never regenerates it. Also: cancel single date, venue holiday closure, no
 *   open mic this week, exdate, per-date cancel, skip one Wednesday.
 * rationale: >
 *   series update --status cancelled cancels the whole weekly series, and
 *   data tracks may only write through listings.mjs. Requested by
 *   stagebase-validator 2026-12-21 (Stir Crazy Dec 30).
 * applies: >
 *   cancelling one occurrence of a series, recording a venue's holiday
 *   closure, undoing a mistaken skip
 * seeded_questions:
 *   - "How do I cancel one date of a Stagebase series?"
 *   - "listings.mjs skip-date"
 * @scry.entry.end
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** Return an error string for a bad YYYY-MM-DD date, or null. */
export function validateDate(date) {
  if (!date || !DATE_RE.test(date)) return '--date must be YYYY-MM-DD'
  const d = new Date(`${date}T00:00:00Z`)
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date) return `--date is not a real date: ${date}`
  return null
}

/** Return an error string for a bad public note, or null. */
export function validateSkipNote(note) {
  if (typeof note !== 'string' || !note.trim()) return '--note is required: one public sentence saying what the source says'
  if (note.length > 200) return `--note is ${note.length} characters; the limit is 200`
  return null
}

/**
 * Mark one date of a series skipped. `db` is { query, exec, esc }. Writes the
 * same occurrence_exceptions row the host skip endpoint writes (status
 * 'skipped', public note). It does not touch the event row: the series page
 * lists the date as "skipped" with the note, every feed hides it (see
 * src/lib/skipped.ts), and the cron never regenerates it. Throws Error with a
 * readable message on refusal.
 */
export function skipDate(db, { id, date, note, createdBy, today }) {
  const { query, exec, esc } = db
  const dateErr = validateDate(date)
  if (dateErr) throw new Error(dateErr)
  const noteErr = validateSkipNote(note)
  if (noteErr) throw new Error(noteErr)
  if (date < today) throw new Error(`--date ${date} is in the past (today is ${today} in Phoenix)`)
  if (!query(`SELECT id FROM series WHERE id = ${esc(id)}`).length) throw new Error(`Series not found: ${id}`)

  exec(
    `INSERT INTO occurrence_exceptions (id, series_id, date, status, note, created_by, created_at) VALUES (` +
    `${esc(`ox_${id}_${date}`)}, ${esc(id)}, ${esc(date)}, 'skipped', ${esc(note)}, ${esc(createdBy)}, unixepoch()) ` +
    `ON CONFLICT(series_id, date) DO UPDATE SET status = 'skipped', note = excluded.note;`)
  return { skipped: true, series_id: id, date, note }
}

/**
 * Remove a skip row so the cron generates the date again on its next run.
 * The event row was never touched, so the date is back everywhere at once.
 */
export function unskipDate(db, { id, date }) {
  const { query, exec, esc } = db
  const dateErr = validateDate(date)
  if (dateErr) throw new Error(dateErr)
  const rows = query(`SELECT id FROM occurrence_exceptions WHERE series_id = ${esc(id)} AND date = ${esc(date)} AND status = 'skipped'`)
  if (!rows.length) throw new Error(`No skip on record for ${id} on ${date}`)
  exec(`DELETE FROM occurrence_exceptions WHERE series_id = ${esc(id)} AND date = ${esc(date)} AND status = 'skipped';`)
  return { unskipped: true, series_id: id, date, note: 'The date shows in feeds again.' }
}
