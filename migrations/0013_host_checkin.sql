-- Migration 0013: host check-in tokens and send tracking
-- host_checkin_tokens: signed one-time links sent to hosts to report mic status.
-- host_checkin_sends: tracks which check-ins have been sent (idempotency guard).

-- One-time check-in page tokens (morning-after and week-before).
-- Expire after the event date; signed with the token id.
CREATE TABLE IF NOT EXISTS host_checkin_tokens (
  id              TEXT PRIMARY KEY,                    -- uuid, the URL token
  host_id         TEXT NOT NULL REFERENCES hosts(id),
  series_id       TEXT NOT NULL REFERENCES series(id),
  occurrence_date TEXT NOT NULL,                       -- YYYY-MM-DD the check-in is about
  kind            TEXT NOT NULL CHECK(kind IN ('morning_after', 'week_before')),
  expires_at      INTEGER NOT NULL,                    -- unix seconds
  used_at         INTEGER,                             -- null = not yet used
  created_at      INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS hct_host ON host_checkin_tokens(host_id);
CREATE INDEX IF NOT EXISTS hct_series_date ON host_checkin_tokens(series_id, occurrence_date);

-- Idempotency guard: one row per (series_id, occurrence_date, kind, channel).
-- Prevents duplicate sends when cron retries.
CREATE TABLE IF NOT EXISTS host_checkin_sends (
  id              TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(8)))),
  series_id       TEXT NOT NULL REFERENCES series(id),
  host_id         TEXT NOT NULL REFERENCES hosts(id),
  occurrence_date TEXT NOT NULL,                       -- YYYY-MM-DD
  kind            TEXT NOT NULL CHECK(kind IN ('morning_after', 'week_before')),
  channel         TEXT NOT NULL CHECK(channel IN ('email', 'sms')),
  sent_at         INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE (series_id, occurrence_date, kind, channel)
);
CREATE INDEX IF NOT EXISTS hcs_series ON host_checkin_sends(series_id, occurrence_date);
