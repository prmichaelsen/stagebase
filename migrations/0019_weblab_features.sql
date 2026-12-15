-- Weblab v2: feature registry table (iris-style, from scratch)
-- S-WLv2-1 (spec.weblab-feature-registry-v2~1dc50252)
-- iris migration pattern: 0024_weblab_features.sql

CREATE TABLE IF NOT EXISTS weblab_features (
  feature_key         TEXT PRIMARY KEY,
  description         TEXT NOT NULL DEFAULT '',
  kill_switch         INTEGER NOT NULL DEFAULT 0 CHECK (kill_switch IN (0, 1)),
  fail_mode           TEXT NOT NULL DEFAULT 'closed',
  default_treatment   TEXT NOT NULL DEFAULT 'control',
  ramp_bp             INTEGER NOT NULL DEFAULT 0
                        CHECK (ramp_bp BETWEEN 0 AND 10000),
  rollout_state       TEXT NOT NULL DEFAULT 'off'
                        CHECK (rollout_state IN (
                          'off', 'experiment', 'experiment_hold',
                          'launch', 'full', 'paused', 'killed'
                        )),
  rollout_step_index  INTEGER NOT NULL DEFAULT 0,
  rollout_started_at  TEXT,
  rollout_next_step_at TEXT,
  created_at          TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at          TEXT NOT NULL DEFAULT (datetime('now'))
);
