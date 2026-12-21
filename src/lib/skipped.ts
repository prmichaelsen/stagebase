// SQL fragment: hide a date a series has skipped (occurrence_exceptions row
// with status 'skipped', e.g. a venue's holiday break). The event row stays
// in the table so the series page can still list the date as "skipped" with
// its note; every feed, calendar, reminder and post leaves it out.
// Use with an events table aliased `e`.
export const NOT_SKIPPED_SQL = `AND NOT EXISTS (
      SELECT 1 FROM occurrence_exceptions x
      WHERE x.series_id = e.series_id AND x.date = e.date AND x.status = 'skipped')`
