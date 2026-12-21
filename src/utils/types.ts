// Stagebase domain types — mirrors the D1 schema in migrations/0001_initial_schema.sql
// Tags are stored as JSON arrays in D1; hydrated to string[] by db.ts helpers.

export type EventCategory =
  | 'comedy_mic'
  | 'music_mic'
  | 'blues_jam'
  | 'open_jam'
  | 'singer_songwriter'
  | 'poetry_mic'
  | 'jazz_jam'
  | 'acoustic_night'
  | 'other'

export type EventStatus = 'confirmed' | 'likely' | 'unverified' | 'cancelled'
export type SeriesStatus = 'active' | 'paused' | 'ended' | 'cancelled'

export interface Venue {
  id: string
  name: string
  address: string | null
  lat: number | null
  lng: number | null
  city: string
  website: string | null
  social_handles: string | null  // raw JSON string from D1
  source_url: string | null
  last_confirmed_at: number | null  // unix epoch seconds
  created_at: number
  updated_at: number
}

export interface Host {
  id: string
  name: string
  email: string | null
  phone: string | null
  bio: string | null
  claimed_at: number | null
  venue_id: string | null
  source_url: string | null
  created_at: number
  updated_at: number
}

export interface Series {
  id: string
  venue_id: string
  host_id: string | null
  name: string
  category: EventCategory
  tags: string[]
  description: string | null
  rrule: string | null
  start_time: string | null   // HH:MM
  duration_min: number | null
  status: SeriesStatus
  source_url: string
  last_confirmed_at: number | null
  source_note: string | null
  host_names?: string | null  // public host names, comma-separated
  created_at: number
  updated_at: number
  // Joined fields (optional — present when queried with venue join)
  venue_name?: string
  venue_address?: string | null
  venue_city?: string
  // Joined from series_schedule (optional — present when schedule join is included)
  schedule_rule_json?: string | null
}

export interface Event {
  id: string
  series_id: string | null
  venue_id: string
  name: string
  category: EventCategory
  tags: string[]
  date: string              // YYYY-MM-DD
  start_time: string | null // HH:MM
  end_time: string | null   // HH:MM
  status: EventStatus
  confirmed_at: number | null
  source: string | null
  source_url: string
  created_at: number
  updated_at: number
  // Joined fields (optional — present when queried with venue join)
  venue_name?: string
  venue_address?: string | null
  venue_city?: string
  venue_lat?: number | null
  venue_lng?: number | null
  series_description?: string | null
  // Set by the events queries: the series skipped this date (e.g. a holiday break).
  skipped?: boolean
  skipped_note?: string | null  // public reason, e.g. "Holiday break"
  next_date?: string | null     // next non-skipped date of the series (YYYY-MM-DD), skipped dates only
}

/** Lightweight event shape for AI chat context. */
export interface EventForChat {
  id: string
  series_id: string | null
  name: string
  date: string
  start_time: string | null
  category: EventCategory
  tags: string[]
  status: EventStatus
  venue_name: string
  venue_city: string
  venue_address: string | null
  series_description: string | null
}

/** Lightweight series shape for AI chat context. */
export interface SeriesForChat {
  id: string
  name: string
  category: EventCategory
  tags: string[]
  description: string | null
  rrule: string | null
  start_time: string | null
  venue_name: string
  venue_city: string
}
