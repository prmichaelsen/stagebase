-- Migration 0019: add forwarded_at to feedback for reflect external-inbox forwarding.
-- forwarded_at is set when the row was successfully forwarded (HTTP 200).
-- NULL = not yet forwarded (cron sweep will retry).
--
-- Pre-marks three rows so they are never sent:
--   fb_bd135c191591  Woodshed Tempe correction — already forwarded by hand 2026-12-13
--   fb_0b2706b70de1  automated test row
--   fb_87c2463dc599  automated test row

ALTER TABLE feedback ADD COLUMN forwarded_at INTEGER;

UPDATE feedback
SET forwarded_at = unixepoch()
WHERE id IN ('fb_bd135c191591', 'fb_0b2706b70de1', 'fb_87c2463dc599');
