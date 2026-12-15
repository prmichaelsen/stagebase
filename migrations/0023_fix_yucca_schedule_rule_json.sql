-- Migration 0023: Fix Yucca Tap Room schedule_rule_json
--
-- Migration 0017 fixed the rrule column from BYDAY=SU to BYDAY=MO, but
-- did not update schedule_rule_json.  The JSON still had days:[0] (Sunday)
-- which made the UI show "Every Sunday" while events were generated on
-- Mondays from the rrule.
--
-- Fix: set days:[1] (Monday) and update startDate to 2000-01-03 (a Monday).

UPDATE series_schedule
SET rule_json = '{"kind":"weekly","everyWeeks":1,"days":[1],"startDate":"2000-01-03","startTime":"21:00","signupTime":"21:00"}'
WHERE series_id = 's_yuccataprm_mo';
