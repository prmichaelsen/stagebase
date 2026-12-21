// SQL fragment: hide a date a series has skipped (occurrence_exceptions row
// with status 'skipped', e.g. a venue's holiday break). The event row stays
// in the table so the series page can still list the date as "skipped" with
// its note; every feed, calendar, reminder and post leaves it out.
// Use with an events table aliased `e`.
export const NOT_SKIPPED_SQL = `AND NOT EXISTS (
      SELECT 1 FROM occurrence_exceptions x
      WHERE x.series_id = e.series_id AND x.date = e.date AND x.status = 'skipped')`

// SQL select columns for the events a series has skipped. Add after `e.*` in a
// query over `events e`. `is_skipped` is 1 on a skipped date and 0 otherwise.
// `skipped_note` is the public reason ("Holiday break"). `next_date` is the
// next date of the same series that is not skipped or cancelled, set only on
// a skipped date, so the card can say when the event is back.
export const SKIPPED_COLUMNS_SQL = `
  EXISTS (SELECT 1 FROM occurrence_exceptions x
          WHERE x.series_id = e.series_id AND x.date = e.date AND x.status = 'skipped') AS is_skipped,
  (SELECT x.note FROM occurrence_exceptions x
   WHERE x.series_id = e.series_id AND x.date = e.date AND x.status = 'skipped') AS skipped_note,
  (SELECT MIN(n.date) FROM events n
   WHERE n.series_id = e.series_id AND n.date > e.date AND n.status != 'cancelled'
     AND EXISTS (SELECT 1 FROM occurrence_exceptions x2
                 WHERE x2.series_id = e.series_id AND x2.date = e.date AND x2.status = 'skipped')
     AND NOT EXISTS (SELECT 1 FROM occurrence_exceptions x3
                     WHERE x3.series_id = n.series_id AND x3.date = n.date AND x3.status = 'skipped')) AS next_date`

type SkippedRow = { is_skipped?: number | boolean | null; skipped_note?: string | null; next_date?: string | null }

/** Turn the SKIPPED_COLUMNS_SQL columns of a row into the Event fields. */
export function skippedFields(r: SkippedRow): { skipped: boolean; skipped_note: string | null; next_date: string | null } {
  const skipped = Boolean(r.is_skipped)
  return {
    skipped,
    skipped_note: skipped ? (r.skipped_note ?? null) : null,
    next_date: skipped ? (r.next_date ?? null) : null,
  }
}
