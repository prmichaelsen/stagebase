-- Migration 0012: host_email_confirm_tokens
-- Tokens for confirming a host's check-in email address.
-- Created when a host sets a new check-in email (checkin_email_pending).
-- Single-use; expire 24 h after creation.

CREATE TABLE IF NOT EXISTS host_email_confirm_tokens (
  id          TEXT PRIMARY KEY,                   -- uuid, opaque token
  host_id     TEXT NOT NULL REFERENCES hosts(id),
  email       TEXT NOT NULL,                      -- the email to be confirmed
  expires_at  INTEGER NOT NULL,                   -- unix seconds
  used_at     INTEGER,                            -- null = not yet used
  created_at  INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS hect_host ON host_email_confirm_tokens(host_id);
