-- s_86c61626 Yucca Tap Room Blues Jam runs on the 3rd Sunday of each
-- month (rrule FREQ=MONTHLY;BYDAY=3SU). On 2026-12-11 the validator
-- inserted two future rows a day late, on Mondays:
--   2027-01-18 (3rd Sunday is 2027-01-17)
--   2027-02-15 (3rd Sunday is 2027-02-21)
-- No reminders, reminder_sends, check-in tokens, occurrence reports,
-- exceptions or listing_checks reference them (checked 2026-12-16).
-- The nightly generator now expands monthly nth-weekday rules and inserts
-- the correct dates (INSERT OR IGNORE), so only the wrong rows go.
DELETE FROM events
WHERE series_id = 's_86c61626'
  AND id IN ('evt_s_86c61626_2027-01-18', 'evt_s_86c61626_2027-02-15');
