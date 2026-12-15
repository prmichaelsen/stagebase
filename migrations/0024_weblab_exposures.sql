-- Weblab v2: exposure ledger
-- S-WLv2-5 (spec.weblab-exposure-ledger-v2~6541a481)
-- iris migration pattern: 0029_weblab_exposures.sql
-- treatment TEXT NOT NULL (no CHECK — open set of treatment names per S-WLv2-5)

CREATE TABLE IF NOT EXISTS weblab_exposures (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  feature_key  TEXT NOT NULL,
  entity_type  TEXT NOT NULL CHECK (entity_type IN ('user', 'business')),
  entity_id    TEXT NOT NULL,
  evaluated_at TEXT NOT NULL,
  bucket       INTEGER,
  treatment    TEXT NOT NULL,
  source       TEXT NOT NULL CHECK (source IN (
    'kill_switch', 'email_override', 'entity_grant',
    'ramp', 'default', 'fail_safe'
  )),
  request_id   TEXT
);

CREATE INDEX IF NOT EXISTS idx_weblab_exposures_lookup
  ON weblab_exposures (feature_key, entity_id, evaluated_at);

CREATE INDEX IF NOT EXISTS idx_weblab_exposures_evaluated_at
  ON weblab_exposures (evaluated_at);
