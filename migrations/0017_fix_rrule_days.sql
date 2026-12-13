-- Fix rrule BYDAY for two series with wrong day-of-week values.
-- Evidence from validator checks:
--   s_6889f2c7 (Fatso's Pizza Open Mic): Dec 3/10/17 2026 are Thursdays, not Wednesdays.
--   s_yuccataprm_mo (Yucca Tap Room Open Mic): Dec 7/14/21/28 2026 are Mondays, not Sundays.

UPDATE series
SET rrule = 'FREQ=WEEKLY;BYDAY=TH'
WHERE id = 's_6889f2c7';

UPDATE series
SET rrule = 'FREQ=WEEKLY;BYDAY=MO'
WHERE id = 's_yuccataprm_mo';
