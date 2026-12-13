-- Migration 0018: regenerate events for the two series fixed in 0017.
--
-- s_6889f2c7 (Fatso's Pizza): was BYDAY=WE, now TH — delete Wednesday events,
--   insert Thursday events covering today + 60 days forward.
-- s_yuccataprm_mo (Yucca Tap Room): was BYDAY=SU, now MO — delete Sunday events,
--   insert Monday events (INSERT OR IGNORE preserves already-confirmed Mondays).

-- Delete upcoming wrong-day events for Fatso's Pizza (all future events are Wednesday)
DELETE FROM events
WHERE series_id = 's_6889f2c7'
  AND date >= date('now');

-- Delete upcoming Sunday (wrong-day) events for Yucca Tap Room
DELETE FROM events
WHERE series_id = 's_yuccataprm_mo'
  AND date >= date('now')
  AND strftime('%w', date) = '0';

-- Insert correct Thursday events for Fatso's Pizza (60-day window, weekly)
-- date('now', 'weekday 4') = next Thursday from today (or today if today is Thu)
WITH RECURSIVE dates(d) AS (
  SELECT date(date('now'), 'weekday 4')
  UNION ALL
  SELECT date(d, '+7 days') FROM dates
  WHERE date(d, '+7 days') <= date('now', '+60 days')
)
INSERT OR IGNORE INTO events
  (id, series_id, venue_id, name, category, tags, date,
   start_time, end_time, status, source, source_url, created_at, updated_at)
SELECT
  'evt_s_6889f2c7_' || d,
  's_6889f2c7',
  'v_90b06dfa',
  'Fatso''s Pizza Open Mic',
  'music_mic',
  '[]',
  d,
  '18:00',
  NULL,
  'confirmed',
  'generator',
  'https://www.fatsospizza.com/calendar',
  unixepoch(),
  unixepoch()
FROM dates;

-- Insert correct Monday events for Yucca Tap Room (60-day window, weekly)
-- INSERT OR IGNORE preserves already-confirmed Monday events from validator
-- date('now', 'weekday 1') = next Monday from today (or today if today is Mon)
WITH RECURSIVE dates(d) AS (
  SELECT date(date('now'), 'weekday 1')
  UNION ALL
  SELECT date(d, '+7 days') FROM dates
  WHERE date(d, '+7 days') <= date('now', '+60 days')
)
INSERT OR IGNORE INTO events
  (id, series_id, venue_id, name, category, tags, date,
   start_time, end_time, status, source, source_url, created_at, updated_at)
SELECT
  'evt_s_yuccataprm_mo_' || d,
  's_yuccataprm_mo',
  'v_yuccataprm',
  'Yucca Tap Room Open Mic',
  'music_mic',
  '["free"]',
  d,
  '21:00',
  '23:00',
  'confirmed',
  'generator',
  'https://yuccatap.com',
  unixepoch(),
  unixepoch()
FROM dates;
