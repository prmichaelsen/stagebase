-- Host tables for Stagebase host feature (Build B: sign-in + claim)
-- Note: hosts and host_claims are also referenced by Build A's schedule
-- engine. These are Build B's definitions; A may add columns in a later
-- migration. Build E (check-ins) may add contact_pref to hosts.

CREATE TABLE IF NOT EXISTS hosts (
  id          TEXT PRIMARY KEY,          -- uuid
  name        TEXT NOT NULL,
  email       TEXT NOT NULL UNIQUE,
  phone       TEXT,
  created_at  INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS host_claims (
  id           TEXT PRIMARY KEY,         -- uuid
  host_id      TEXT NOT NULL REFERENCES hosts(id),
  series_id    TEXT NOT NULL,
  role         TEXT NOT NULL CHECK(role IN ('host','venue_staff','booker')),
  method       TEXT NOT NULL CHECK(method IN ('code','venue_email')),
  code         TEXT,                     -- SB-XXXX; null for venue_email method
  proof_url    TEXT,                     -- optional link where code was posted
  status       TEXT NOT NULL DEFAULT 'pending'
               CHECK(status IN ('pending','approved','rejected')),
  created_at   INTEGER NOT NULL DEFAULT (unixepoch()),
  decided_at   INTEGER
);
CREATE INDEX IF NOT EXISTS host_claims_series ON host_claims(series_id);
CREATE INDEX IF NOT EXISTS host_claims_host   ON host_claims(host_id);

-- Session tokens: one-time emailed sign-in links + active sessions
CREATE TABLE IF NOT EXISTS host_session_tokens (
  id          TEXT PRIMARY KEY,          -- uuid, also the opaque token
  host_id     TEXT NOT NULL REFERENCES hosts(id),
  kind        TEXT NOT NULL CHECK(kind IN ('signin','session')),
  expires_at  INTEGER NOT NULL,          -- unix seconds
  used_at     INTEGER,                   -- null = not yet used
  created_at  INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS hst_host ON host_session_tokens(host_id);

-- Admin review tokens: approve/reject links emailed to hi@stagebase.app
-- Single-use; expire 72 h after creation.
CREATE TABLE IF NOT EXISTS host_review_tokens (
  id          TEXT PRIMARY KEY,          -- uuid, opaque token
  claim_id    TEXT NOT NULL REFERENCES host_claims(id),
  action      TEXT NOT NULL CHECK(action IN ('approve','reject')),
  expires_at  INTEGER NOT NULL,
  used_at     INTEGER,
  created_at  INTEGER NOT NULL DEFAULT (unixepoch())
);
