-- Feedback table: corrections (something wrong?) and suggestions (know one?)
-- Written by: stagebase-worker, 2026-12-11

CREATE TABLE feedback (
  id          TEXT PRIMARY KEY,          -- nanoid 8
  kind        TEXT NOT NULL              -- 'correction' | 'suggestion'
              CHECK (kind IN ('correction', 'suggestion')),
  series_id   TEXT REFERENCES series(id), -- null for suggestions
  reasons     TEXT NOT NULL DEFAULT '[]', -- JSON array of reason strings
  body        TEXT NOT NULL DEFAULT '',   -- free text from "Tell us more" / "Anything else"
  source_url  TEXT,                       -- "Where did you see that?" / link field
  email       TEXT,                       -- optional; for replies only
  created_at  INTEGER NOT NULL DEFAULT (unixepoch()),
  status      TEXT NOT NULL DEFAULT 'open'
              CHECK (status IN ('open', 'done', 'rejected')),
  handled_by  TEXT,                       -- e.g. 'stagebase-validator'
  note        TEXT                        -- handler's close note
);

CREATE INDEX idx_feedback_kind   ON feedback(kind);
CREATE INDEX idx_feedback_status ON feedback(status);
CREATE INDEX idx_feedback_series ON feedback(series_id);
CREATE INDEX idx_feedback_created ON feedback(created_at);
