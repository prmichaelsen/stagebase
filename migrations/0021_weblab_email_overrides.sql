-- Weblab v2: email overrides
-- S-WLv2-3 (spec.weblab-override-tables~30cabfc0)
-- iris migration pattern: 0026_weblab_email_overrides.sql

CREATE TABLE IF NOT EXISTS weblab_email_overrides (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  feature_key TEXT NOT NULL REFERENCES weblab_features (feature_key),
  email       TEXT NOT NULL,
  treatment   TEXT NOT NULL,
  created_by  TEXT NOT NULL DEFAULT 'admin',
  revoked_at  TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- partial unique index: at most one active override per (feature_key, email)
CREATE UNIQUE INDEX IF NOT EXISTS
  idx_weblab_email_overrides_active
  ON weblab_email_overrides (feature_key, email)
  WHERE revoked_at IS NULL;
