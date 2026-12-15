-- Weblab v2: monitor gate
-- S-WLv2-7 (spec.weblab-monitor-gate~f80e220f)
-- iris migration pattern: 0028_weblab_monitors.sql
-- Ships empty (MVP posture): all rollout steps auto-advance.

CREATE TABLE IF NOT EXISTS weblab_monitors (
  feature_key TEXT NOT NULL REFERENCES weblab_features (feature_key),
  monitor_key TEXT NOT NULL,
  is_active   INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  UNIQUE (feature_key, monitor_key)
);
