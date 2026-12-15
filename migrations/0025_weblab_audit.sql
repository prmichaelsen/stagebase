-- Weblab v2: audit log
-- S-WLv2-8 (spec.weblab-admin-cli~0813bd0e)
-- iris migration pattern: 0030_weblab_audit.sql (without seed row)

CREATE TABLE IF NOT EXISTS weblab_audit (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  feature_key   TEXT NOT NULL,
  changed_at    TEXT NOT NULL,
  changed_by    TEXT NOT NULL,
  field_changed TEXT NOT NULL,
  old_value     TEXT,
  new_value     TEXT
);
