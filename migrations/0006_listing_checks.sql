-- Migration 0006: append-only evidence/audit table for listing checks
-- Written by stagebase-worker 2026-12-11.
-- Used by stagebase-validator and stagebase-scout via scripts/listings.mjs.

CREATE TABLE IF NOT EXISTS listing_checks (
  id              TEXT PRIMARY KEY,
  series_id       TEXT NOT NULL REFERENCES series(id),
  event_id        TEXT REFERENCES events(id),
  old_status      TEXT,
  new_status      TEXT NOT NULL,
  source_url      TEXT NOT NULL,
  source_text     TEXT,
  fetched_at      TEXT,              -- ISO-8601 string from the caller
  checked_by      TEXT NOT NULL,     -- track name: stagebase-validator, stagebase-scout, etc.
  checked_at      INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX IF NOT EXISTS idx_listing_checks_series
  ON listing_checks(series_id);

CREATE INDEX IF NOT EXISTS idx_listing_checks_checked_at
  ON listing_checks(checked_at);

CREATE INDEX IF NOT EXISTS idx_listing_checks_new_status
  ON listing_checks(new_status);
