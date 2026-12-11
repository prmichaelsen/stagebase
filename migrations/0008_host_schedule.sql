-- Migration 0008: host schedule engine and data model
--
-- Adds: hosts, host_claims, series_schedule, occurrence_exceptions,
--        series_pause; new detail columns on series.
--
-- series.rrule remains and is kept as backup; series_schedule.rule_json
-- is the authoritative source for new callers. Existing weekly series
-- are migrated into series_schedule by this migration.

-- ── New tables ──────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS hosts (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  email       TEXT NOT NULL UNIQUE,
  phone       TEXT,
  contact_pref TEXT NOT NULL DEFAULT 'email' CHECK (contact_pref IN ('email','text','both')),
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS host_claims (
  id          TEXT PRIMARY KEY,
  host_id     TEXT NOT NULL REFERENCES hosts(id),
  series_id   TEXT NOT NULL REFERENCES series(id),
  role        TEXT NOT NULL CHECK (role IN ('host','venue_staff','booker')),
  method      TEXT NOT NULL CHECK (method IN ('code','venue_email')),
  code        TEXT,
  proof_url   TEXT,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at  INTEGER NOT NULL,
  decided_at  INTEGER,
  UNIQUE(host_id, series_id)
);

-- rule_json holds a ScheduleRule object (see src/lib/schedule.ts).
-- One row per series; absence means fall back to series.rrule.
CREATE TABLE IF NOT EXISTS series_schedule (
  series_id   TEXT PRIMARY KEY REFERENCES series(id),
  rule_json   TEXT NOT NULL   -- JSON-encoded ScheduleRule
);

-- Per-occurrence overrides: skip, pause, or end a specific date.
CREATE TABLE IF NOT EXISTS occurrence_exceptions (
  id          TEXT PRIMARY KEY,
  series_id   TEXT NOT NULL REFERENCES series(id),
  date        TEXT NOT NULL,  -- YYYY-MM-DD
  status      TEXT NOT NULL CHECK (status IN ('skipped','paused','ended')),
  note        TEXT,
  created_by  TEXT,           -- host_id or 'admin'
  created_at  INTEGER NOT NULL,
  UNIQUE(series_id, date)
);

-- Whole-series pause: all occurrences ≥ today are paused until `until`
-- (or indefinitely if until IS NULL).
CREATE TABLE IF NOT EXISTS series_pause (
  series_id   TEXT PRIMARY KEY REFERENCES series(id),
  until       TEXT,           -- YYYY-MM-DD, NULL = indefinite
  note        TEXT
);

-- ── New columns on series ───────────────────────────────────────────────

-- (D1 SQLite: ALTER TABLE ADD COLUMN only, one at a time)
ALTER TABLE series ADD COLUMN category_detail TEXT;
ALTER TABLE series ADD COLUMN cost_kind TEXT CHECK (cost_kind IN ('free','cover','purchase'));
ALTER TABLE series ADD COLUMN cover_amount REAL;
ALTER TABLE series ADD COLUMN purchase_text TEXT;
ALTER TABLE series ADD COLUMN set_minutes INTEGER;
ALTER TABLE series ADD COLUMN set_songs INTEGER;
ALTER TABLE series ADD COLUMN bringer INTEGER DEFAULT 0 CHECK (bringer IN (0,1));
ALTER TABLE series ADD COLUMN bringer_count INTEGER;
ALTER TABLE series ADD COLUMN bucket INTEGER DEFAULT 0 CHECK (bucket IN (0,1));
ALTER TABLE series ADD COLUMN is_clean INTEGER DEFAULT 0 CHECK (is_clean IN (0,1));
ALTER TABLE series ADD COLUMN do_better INTEGER DEFAULT 0 CHECK (do_better IN (0,1));
ALTER TABLE series ADD COLUMN notes TEXT;
ALTER TABLE series ADD COLUMN host_updated_at INTEGER;

-- ── Seed series_schedule from existing weekly rrules ───────────────────
--
-- All current series use FREQ=WEEKLY;BYDAY=X (confirmed by audit 2026-12-11).
-- Convert to {kind:"weekly", everyWeeks:1, days:[N], startDate:"2000-01-02"}.
-- N is 0=Sun,1=Mon,2=Tue,3=Wed,4=Thu,5=Fri,6=Sat.
-- startDate is the same epoch used by event-generator.ts.

INSERT OR IGNORE INTO series_schedule (series_id, rule_json)
SELECT
  id,
  json_object(
    'kind',       'weekly',
    'everyWeeks', CASE
      WHEN rrule LIKE '%INTERVAL=2%' THEN 2
      WHEN rrule LIKE '%INTERVAL=3%' THEN 3
      WHEN rrule LIKE '%INTERVAL=4%' THEN 4
      ELSE 1
    END,
    'days',       json_array(CASE
      WHEN rrule LIKE '%BYDAY=SU%' THEN 0
      WHEN rrule LIKE '%BYDAY=MO%' THEN 1
      WHEN rrule LIKE '%BYDAY=TU%' THEN 2
      WHEN rrule LIKE '%BYDAY=WE%' THEN 3
      WHEN rrule LIKE '%BYDAY=TH%' THEN 4
      WHEN rrule LIKE '%BYDAY=FR%' THEN 5
      WHEN rrule LIKE '%BYDAY=SA%' THEN 6
    END),
    'startDate',  '2000-01-02',
    'startTime',  COALESCE(start_time, '00:00'),
    'signupTime', COALESCE(start_time, '00:00')
  )
FROM series
WHERE rrule IS NOT NULL
  AND rrule LIKE 'FREQ=WEEKLY%'
  AND rrule NOT LIKE '%BYDAY=%,%';  -- skip multi-day (comma in BYDAY) for now
