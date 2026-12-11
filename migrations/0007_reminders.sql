-- Stagebase reminders schema
-- subscribers + reminders + reminder_sends (cron-safe, idempotent delivery)

CREATE TABLE subscribers (
  id              TEXT PRIMARY KEY,  -- nanoid, sub_<8>
  email           TEXT,              -- at least one of email/phone required
  phone           TEXT,              -- E.164 format, e.g. +16025550000
  -- TCPA consent (required when phone is set)
  tcpa_consent    INTEGER NOT NULL DEFAULT 0,  -- 1 = consented
  tcpa_consent_at INTEGER,           -- unix epoch seconds
  tcpa_consent_text TEXT,            -- exact consent text shown at sign-up
  created_at      INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX idx_subscribers_email ON subscribers(email);
CREATE INDEX idx_subscribers_phone ON subscribers(phone);

CREATE TABLE reminders (
  id              TEXT PRIMARY KEY,  -- nanoid, rem_<8>
  subscriber_id   TEXT NOT NULL REFERENCES subscribers(id),
  series_id       TEXT REFERENCES series(id),     -- null for weekly roundup
  occurrence_date TEXT,              -- YYYY-MM-DD, null = every time
  -- channel: email|sms|both
  channel         TEXT NOT NULL DEFAULT 'email',
  -- lead: morning (10 AM Phoenix day-of) | 2h (2 hours before)
  lead            TEXT NOT NULL DEFAULT '2h',
  -- kind: event (default) | weekly_roundup
  kind            TEXT NOT NULL DEFAULT 'event',
  unsub_token     TEXT NOT NULL,     -- random hex, one-click unsubscribe
  created_at      INTEGER NOT NULL DEFAULT (unixepoch()),
  unsubscribed_at INTEGER            -- set when user unsubscribes
);

CREATE INDEX idx_reminders_subscriber ON reminders(subscriber_id);
CREATE INDEX idx_reminders_series ON reminders(series_id);
CREATE INDEX idx_reminders_unsub_token ON reminders(unsub_token);

-- Tracks each individual send so the 15-min cron is idempotent.
-- One row per (reminder_id × occurrence_date × channel).
CREATE TABLE reminder_sends (
  id              TEXT PRIMARY KEY,  -- nanoid, snd_<8>
  reminder_id     TEXT NOT NULL REFERENCES reminders(id),
  occurrence_date TEXT NOT NULL,     -- YYYY-MM-DD of the event being sent for
  channel         TEXT NOT NULL,     -- email|sms
  sent_at         INTEGER NOT NULL DEFAULT (unixepoch()),
  status          TEXT NOT NULL DEFAULT 'sent',  -- sent|failed
  error_msg       TEXT
);

CREATE UNIQUE INDEX idx_reminder_sends_dedup
  ON reminder_sends(reminder_id, occurrence_date, channel);
