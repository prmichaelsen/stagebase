-- Weblab v2: treatment registry
-- S-WLv2-2 (spec.weblab-treatment-registry~0fedbc7c)
-- iris migration pattern: 0025_weblab_treatments.sql

CREATE TABLE IF NOT EXISTS weblab_treatments (
  feature_key   TEXT NOT NULL REFERENCES weblab_features (feature_key),
  treatment_key TEXT NOT NULL,
  allocation_bp INTEGER NOT NULL DEFAULT 0
                  CHECK (allocation_bp BETWEEN 0 AND 10000),
  PRIMARY KEY (feature_key, treatment_key)
);
