-- Migration 0022: occurrence_reports
-- Stores crowd-sourced reports from reminder subscribers about whether
-- an open mic actually happened on a given date.
-- Sent the morning after an event to email subscribers who got a reminder.

CREATE TABLE IF NOT EXISTS occurrence_reports (
  id              TEXT PRIMARY KEY,
  series_id       TEXT NOT NULL REFERENCES series(id) ON DELETE CASCADE,
  occurrence_date TEXT NOT NULL,  -- YYYY-MM-DD
  report_token    TEXT NOT NULL UNIQUE,  -- random token used in email links
  subscriber_id   TEXT REFERENCES subscribers(id) ON DELETE SET NULL,
  answer          TEXT CHECK(answer IN ('happened','didnt','didntgo')),
  -- Extra detail for 'happened' answer
  happened_variations TEXT,  -- JSON array: ["different_start_time","there_was_a_cover", ...]
  happened_notes  TEXT,
  -- Extra detail for 'didnt' answer
  didnt_reason    TEXT CHECK(didnt_reason IN (
                    'nobody_running','venue_ended','it_moved','venue_closed'
                  )),
  didnt_notes     TEXT,
  -- Timestamps (unix epoch)
  sent_at         INTEGER,
  answered_at     INTEGER,
  created_at      INTEGER DEFAULT (unixepoch())
);

CREATE INDEX IF NOT EXISTS idx_occ_reports_series_date
  ON occurrence_reports(series_id, occurrence_date);

CREATE INDEX IF NOT EXISTS idx_occ_reports_token
  ON occurrence_reports(report_token);
