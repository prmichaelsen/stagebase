-- Weblab v2: entity grants (per-visitor/user treatment overrides)
-- S-WLv2-3 (spec.weblab-override-tables~30cabfc0)
-- iris migration pattern: 0027_weblab_entity_grants.sql
--
-- For Stagebase: entity_type='user' with entity_id=sb_vid (anonymous visitor
-- UUID cookie). Used by the override-link flow so the originator can force
-- a treatment on their own device without login.

CREATE TABLE IF NOT EXISTS weblab_entity_grants (
  id          TEXT PRIMARY KEY,
  feature_key TEXT NOT NULL REFERENCES weblab_features (feature_key),
  entity_type TEXT NOT NULL CHECK (entity_type IN ('user', 'business')),
  entity_id   TEXT NOT NULL,
  treatment   TEXT NOT NULL,
  created_by  TEXT NOT NULL DEFAULT 'admin',
  revoked_at  TEXT,
  revoked_by  TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- partial unique index: at most one active grant per (feature_key, entity_type, entity_id)
CREATE UNIQUE INDEX IF NOT EXISTS
  idx_weblab_entity_grants_active
  ON weblab_entity_grants (feature_key, entity_type, entity_id)
  WHERE revoked_at IS NULL;
