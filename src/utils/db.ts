// D1 query functions for Stagebase.
// All functions return hydrated JS objects (tags: string[], not tags: string).
// Schema: migrations/0001_initial_schema.sql

import type { Event, EventForChat, Series, SeriesForChat, Venue } from './types'
import { todayPhoenix, phoenixDatePlusDays } from './event-generator'
import { NOT_SKIPPED_SQL, SKIPPED_COLUMNS_SQL, skippedFields } from '../lib/skipped'
import { startTimeOn } from '../lib/seasonal.mjs'

type EventRow = Omit<Event, 'tags'> & { tags: string }
type SeriesRow = Omit<Series, 'tags'> & { tags: string }

function parseTags(raw: string | null): string[] {
  if (!raw) return []
  try { return JSON.parse(raw) as string[] } catch { return [] }
}

function hydrateEvent(row: EventRow): Event {
  return { ...row, tags: parseTags(row.tags) }
}

function hydrateSeries(row: SeriesRow): Series {
  return { ...row, tags: parseTags(row.tags) }
}

// ── Venues ────────────────────────────────────────────────────────────────────

export async function listVenues(db: D1Database): Promise<Venue[]> {
  const { results } = await db
    .prepare(`SELECT * FROM venues ORDER BY name ASC`)
    .all<Venue>()
  return results
}

export async function getVenue(db: D1Database, id: string): Promise<Venue | null> {
  return db.prepare(`SELECT * FROM venues WHERE id = ?`).bind(id).first<Venue>()
}

// ── Series ────────────────────────────────────────────────────────────────────

export async function listSeries(
  db: D1Database,
  opts: { category?: string; venue_id?: string } = {},
): Promise<Series[]> {
  let sql = `
    SELECT s.*,
           v.name AS venue_name, v.address AS venue_address, v.city AS venue_city
    FROM series s
    JOIN venues v ON v.id = s.venue_id
    WHERE s.status = 'active'
  `
  const params: (string | number)[] = []
  if (opts.category) { sql += ` AND s.category = ?`; params.push(opts.category) }
  if (opts.venue_id) { sql += ` AND s.venue_id = ?`; params.push(opts.venue_id) }
  sql += ` ORDER BY v.name ASC, s.name ASC`

  const { results } = await db.prepare(sql).bind(...params).all<SeriesRow & {
    venue_name: string; venue_address: string | null; venue_city: string
  }>()
  return results.map(r => ({ ...hydrateSeries(r), venue_name: r.venue_name, venue_address: r.venue_address, venue_city: r.venue_city }))
}

// ── Events ────────────────────────────────────────────────────────────────────

export async function listEvents(
  db: D1Database,
  opts: {
    category?: string
    date?: string          // YYYY-MM-DD exact
    date_from?: string     // YYYY-MM-DD inclusive
    date_to?: string       // YYYY-MM-DD inclusive
    venue_id?: string
    status?: string
    q?: string
    limit?: number
    /** Keep dates a series skipped, marked with skipped/skipped_note/next_date. Default: hidden. */
    includeSkipped?: boolean
  } = {},
): Promise<Event[]> {
  let sql = `
    SELECT e.*,
           v.name  AS venue_name,
           v.address AS venue_address,
           v.city  AS venue_city,
           v.lat   AS venue_lat,
           v.lng   AS venue_lng,
           s.description AS series_description,
           ${SKIPPED_COLUMNS_SQL}
    FROM events e
    JOIN venues v ON v.id = e.venue_id
    LEFT JOIN series s ON s.id = e.series_id
    WHERE 1=1 ${opts.includeSkipped ? '' : NOT_SKIPPED_SQL}
  `
  const params: (string | number)[] = []

  if (opts.category) { sql += ` AND e.category = ?`; params.push(opts.category) }
  if (opts.date)     { sql += ` AND e.date = ?`;     params.push(opts.date) }
  if (opts.date_from){ sql += ` AND e.date >= ?`;    params.push(opts.date_from) }
  if (opts.date_to)  { sql += ` AND e.date <= ?`;    params.push(opts.date_to) }
  if (opts.venue_id) { sql += ` AND e.venue_id = ?`; params.push(opts.venue_id) }
  if (opts.status)   { sql += ` AND e.status = ?`;   params.push(opts.status) }
  else               { sql += ` AND e.status != 'cancelled'` }

  if (opts.q) {
    const pattern = `%${opts.q}%`
    sql += ` AND (e.name LIKE ? OR v.name LIKE ? OR s.description LIKE ?)`
    params.push(pattern, pattern, pattern)
  }

  sql += ` ORDER BY e.date ASC, e.start_time ASC`
  if (opts.limit) { sql += ` LIMIT ?`; params.push(opts.limit) }

  type EventWithJoins = EventRow & {
    venue_name: string; venue_address: string | null
    venue_city: string; venue_lat: number | null; venue_lng: number | null
    series_description: string | null
    is_skipped: number; skipped_note: string | null; next_date: string | null
  }
  const { results } = await db.prepare(sql).bind(...params).all<EventWithJoins>()
  return results.map(r => ({
    ...hydrateEvent(r),
    venue_name: r.venue_name,
    venue_address: r.venue_address,
    venue_city: r.venue_city,
    venue_lat: r.venue_lat,
    venue_lng: r.venue_lng,
    series_description: r.series_description,
    ...skippedFields(r),
  }))
}

export async function getSeriesById(
  db: D1Database,
  id: string,
): Promise<Series | null> {
  type Row = SeriesRow & {
    venue_name: string; venue_address: string | null; venue_city: string
    schedule_rule_json: string | null
  }
  const row = await db.prepare(`
    SELECT s.*,
           v.name AS venue_name, v.address AS venue_address, v.city AS venue_city,
           ss.rule_json AS schedule_rule_json
    FROM series s
    JOIN venues v ON v.id = s.venue_id
    LEFT JOIN series_schedule ss ON ss.series_id = s.id
    WHERE s.id = ?
  `).bind(id).first<Row>()
  if (!row) return null
  return {
    ...hydrateSeries(row),
    venue_name: row.venue_name,
    venue_address: row.venue_address,
    venue_city: row.venue_city,
    schedule_rule_json: row.schedule_rule_json ?? null,
  }
}

export async function getSeriesUpcomingEvents(
  db: D1Database,
  seriesId: string,
  limit = 5,
): Promise<Event[]> {
  const { results } = await db.prepare(`
    SELECT e.*,
           v.name AS venue_name, v.address AS venue_address, v.city AS venue_city,
           s.description AS series_description
    FROM events e
    JOIN venues v ON v.id = e.venue_id
    LEFT JOIN series s ON s.id = e.series_id
    WHERE e.series_id = ?
    AND e.date >= ?
    AND e.status != 'cancelled'
    ORDER BY e.date ASC, e.start_time ASC
    LIMIT ?
  `).bind(seriesId, todayPhoenix(), limit).all<EventRow & {
    venue_name: string; venue_address: string | null; venue_city: string; series_description: string | null
  }>()
  return results.map(r => ({
    ...hydrateEvent(r),
    venue_name: r.venue_name,
    venue_address: r.venue_address,
    venue_city: r.venue_city,
    series_description: r.series_description,
  }))
}

/**
 * The next confirmed date of a series after `afterDate`, never before today
 * and never a date the series has skipped. Null when there is none.
 */
export async function getNextConfirmedDate(
  db: D1Database,
  seriesId: string,
  afterDate: string,
): Promise<{ date: string; start_time: string | null } | null> {
  return db.prepare(`
    SELECT e.date, e.start_time FROM events e
    WHERE e.series_id = ? AND e.date > ? AND e.date >= ?
    AND e.status = 'confirmed'
    ${NOT_SKIPPED_SQL}
    ORDER BY e.date ASC LIMIT 1
  `).bind(seriesId, afterDate, todayPhoenix()).first<{ date: string; start_time: string | null }>()
}

export async function getEvent(db: D1Database, id: string): Promise<Event | null> {
  type EventWithJoins = EventRow & {
    venue_name: string; venue_address: string | null
    venue_city: string; series_description: string | null
    is_skipped: number; skipped_note: string | null; next_date: string | null
  }
  const row = await db.prepare(`
    SELECT e.*,
           v.name AS venue_name, v.address AS venue_address, v.city AS venue_city,
           s.description AS series_description,
           ${SKIPPED_COLUMNS_SQL}
    FROM events e
    JOIN venues v ON v.id = e.venue_id
    LEFT JOIN series s ON s.id = e.series_id
    WHERE e.id = ?
  `).bind(id).first<EventWithJoins>()
  if (!row) return null
  return {
    ...hydrateEvent(row),
    venue_name: row.venue_name,
    venue_address: row.venue_address,
    venue_city: row.venue_city,
    series_description: row.series_description,
    ...skippedFields(row),
  }
}

/** Category counts for events in the next 14 days. */
export async function categoryCounts(
  db: D1Database,
): Promise<Array<{ category: string; count: number }>> {
  const today = todayPhoenix()
  const twoWeeks = phoenixDatePlusDays(14)
  const { results } = await db.prepare(`
    SELECT e.category, COUNT(*) AS count
    FROM events e
    WHERE e.status != 'cancelled'
    AND e.date >= ?
    AND e.date <= ?
    ${NOT_SKIPPED_SQL}
    GROUP BY e.category
    ORDER BY count DESC
  `).bind(today, twoWeeks).all<{ category: string; count: number }>()
  return results
}

// ── AI chat context ───────────────────────────────────────────────────────────

/**
 * Load upcoming events (next 14 days) for the AI chat context.
 * Returns lightweight structs — only the fields the AI needs.
 */
export async function listEventsForChat(db: D1Database): Promise<EventForChat[]> {
  type Row = {
    id: string; series_id: string | null; name: string; date: string
    start_time: string | null; category: string; tags: string; status: string
    venue_name: string; venue_city: string; venue_address: string | null
    series_description: string | null
  }
  const today = todayPhoenix()
  const twoWeeks = phoenixDatePlusDays(14)
  const { results } = await db.prepare(`
    SELECT e.id, e.series_id, e.name, e.date, e.start_time,
           e.category, e.tags, e.status,
           v.name  AS venue_name, v.city AS venue_city, v.address AS venue_address,
           s.description AS series_description
    FROM events e
    JOIN venues v ON v.id = e.venue_id
    LEFT JOIN series s ON s.id = e.series_id
    WHERE e.status != 'cancelled'
    AND e.date >= ?
    AND e.date <= ?
    ${NOT_SKIPPED_SQL}
    ORDER BY e.date ASC, e.start_time ASC
    LIMIT 300
  `).bind(today, twoWeeks).all<Row>()

  return results.map(r => ({
    id:                 r.id,
    series_id:          r.series_id,
    name:               r.name,
    date:               r.date,
    start_time:         r.start_time,
    category:           r.category as EventForChat['category'],
    tags:               parseTags(r.tags),
    status:             r.status as EventForChat['status'],
    venue_name:         r.venue_name,
    venue_city:         r.venue_city,
    venue_address:      r.venue_address,
    series_description: r.series_description,
  }))
}

/**
 * All events on a specific date, including cancelled.
 * Used for past-date views where we show what was on that day,
 * status as-recorded (confirmed/likely/unverified/cancelled).
 */
export async function getEventsForDate(
  db: D1Database,
  date: string,
  opts: { includeSkipped?: boolean } = {},
): Promise<Event[]> {
  type EventWithJoins = EventRow & {
    venue_name: string; venue_address: string | null
    venue_city: string; series_description: string | null
    is_skipped: number; skipped_note: string | null; next_date: string | null
  }
  const { results } = await db.prepare(`
    SELECT e.*,
           v.name AS venue_name, v.address AS venue_address,
           v.city AS venue_city, s.description AS series_description,
           ${SKIPPED_COLUMNS_SQL}
    FROM events e
    JOIN venues v ON v.id = e.venue_id
    LEFT JOIN series s ON s.id = e.series_id
    WHERE e.date = ?
    ${opts.includeSkipped ? '' : NOT_SKIPPED_SQL}
    ORDER BY e.start_time ASC
  `).bind(date).all<EventWithJoins>()
  return results.map(r => ({
    ...hydrateEvent(r),
    venue_name: r.venue_name,
    venue_address: r.venue_address,
    venue_city: r.venue_city,
    series_description: r.series_description,
    ...skippedFields(r),
  }))
}

/** Load all active series for AI context (recurring schedule overview). */
export async function listSeriesForChat(db: D1Database): Promise<SeriesForChat[]> {
  type Row = {
    id: string; name: string; category: string; tags: string
    description: string | null; rrule: string | null; start_time: string | null
    seasonal_start: string | null
    venue_name: string; venue_city: string
  }
  const { results } = await db.prepare(`
    SELECT s.id, s.name, s.category, s.tags, s.description, s.rrule, s.start_time,
           s.seasonal_start, v.name AS venue_name, v.city AS venue_city
    FROM series s
    JOIN venues v ON v.id = s.venue_id
    WHERE s.status = 'active'
    ORDER BY v.name ASC, s.name ASC
    LIMIT 200
  `).all<Row>()

  return results.map(r => ({
    id:          r.id,
    name:        r.name,
    category:    r.category as SeriesForChat['category'],
    tags:        parseTags(r.tags),
    description: r.description,
    rrule:       r.rrule,
    start_time:  startTimeOn(todayPhoenix(), r.start_time, r.seasonal_start),
    venue_name:  r.venue_name,
    venue_city:  r.venue_city,
  }))
}
