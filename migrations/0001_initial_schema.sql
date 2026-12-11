-- StageBase initial schema
-- Data model per design.valley-open-mic-list~3ec5f174, section 4

CREATE TABLE venues (
  id          TEXT PRIMARY KEY,       -- nanoid
  name        TEXT NOT NULL,
  address     TEXT,
  lat         REAL,
  lng         REAL,
  city        TEXT NOT NULL DEFAULT 'Phoenix',
  website     TEXT,
  social_handles TEXT,                -- JSON: {"instagram": "...", ...}
  source_url  TEXT,                   -- where we found it
  last_confirmed_at INTEGER,          -- unix epoch seconds
  created_at  INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at  INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE hosts (
  id          TEXT PRIMARY KEY,       -- nanoid
  name        TEXT NOT NULL,
  email       TEXT,
  phone       TEXT,
  bio         TEXT,
  claimed_at  INTEGER,
  venue_id    TEXT REFERENCES venues(id),
  source_url  TEXT,
  created_at  INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at  INTEGER NOT NULL DEFAULT (unixepoch())
);

-- category and tag enums enforced at the application layer

CREATE TABLE series (
  id          TEXT PRIMARY KEY,       -- nanoid
  venue_id    TEXT NOT NULL REFERENCES venues(id),
  host_id     TEXT REFERENCES hosts(id),
  name        TEXT NOT NULL,
  -- category: comedy_mic|music_mic|blues_jam|open_jam|singer_songwriter
  --           |poetry_mic|jazz_jam|acoustic_night|other
  category    TEXT NOT NULL,
  tags        TEXT NOT NULL DEFAULT '[]', -- JSON array of tag strings
  description TEXT,
  rrule       TEXT,                   -- iCal RRULE string, e.g. FREQ=WEEKLY;BYDAY=TU
  start_time  TEXT,                   -- HH:MM local time (Phoenix = America/Phoenix, no DST)
  duration_min INTEGER,
  -- status: active|paused|ended
  status      TEXT NOT NULL DEFAULT 'active',
  source_url  TEXT NOT NULL,          -- required: where we found it
  last_confirmed_at INTEGER,
  created_at  INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at  INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE events (
  id          TEXT PRIMARY KEY,       -- nanoid
  series_id   TEXT REFERENCES series(id),
  venue_id    TEXT NOT NULL REFERENCES venues(id),
  name        TEXT NOT NULL,
  category    TEXT NOT NULL,
  tags        TEXT NOT NULL DEFAULT '[]', -- JSON array
  date        TEXT NOT NULL,          -- YYYY-MM-DD
  start_time  TEXT,                   -- HH:MM local
  end_time    TEXT,
  -- status: confirmed|likely|unverified|cancelled
  status      TEXT NOT NULL DEFAULT 'likely',
  confirmed_at INTEGER,               -- last confirmed epoch
  source      TEXT,                   -- 'hand_seed'|'crawler'|'submission'|'validator'
  source_url  TEXT NOT NULL,          -- required: where we found it
  created_at  INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at  INTEGER NOT NULL DEFAULT (unixepoch())
);

-- Indexes for common query paths
CREATE INDEX idx_events_date ON events(date);
CREATE INDEX idx_events_category ON events(category);
CREATE INDEX idx_events_venue ON events(venue_id);
CREATE INDEX idx_events_series ON events(series_id);
CREATE INDEX idx_events_status ON events(status);
CREATE INDEX idx_series_venue ON series(venue_id);
CREATE INDEX idx_series_category ON series(category);
CREATE INDEX idx_series_status ON series(status);
