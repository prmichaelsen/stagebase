// Server functions — wrap every D1 read so TanStack route loaders work during
// both SSR and client-side navigation.
//
// TanStack Router re-runs route loaders in the browser on client nav;
// globalThis.__env__ only exists server-side. Using createServerFn ensures
// handlers always execute on the server.
//
// See: lesson.tanstack-start-loader-env-client-nav~f3c4200e

import { createServerFn } from '@tanstack/react-start'
import { listEvents, listSeries, listVenues, categoryCounts, getSeriesById, getSeriesUpcomingEvents, getEventsForDate } from './db'
import { todayPhoenix, phoenixDatePlusDays } from './event-generator'
import { startTimeOn } from '../lib/seasonal.mjs'
import type { Event, Series, Venue } from './types'
import { rruleDayChips } from '../lib/rrule'

/** Home page data: upcoming events (next 60 days) + category counts + all active series. */
export const getHomeDataFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<{
    events: Event[]
    cats: Array<{ category: string; count: number }>
    series: Series[]
  }> => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')
    const today = todayPhoenix()
    const sixtyDays = phoenixDatePlusDays(60)
    const [events, cats, series] = await Promise.all([
      listEvents(env.DB, { date_from: today, date_to: sixtyDays, limit: 500, includeSkipped: true }),
      categoryCounts(env.DB),
      listSeries(env.DB),
    ])
    return { events, cats, series }
  })

/** Events filtered by category. */
export const getEventsByCategoryFn = createServerFn({ method: 'GET' })
  .validator((data: { category: string }) => data)
  .handler(async ({ data }): Promise<{ events: Event[] }> => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')
    const today = todayPhoenix()
    const twoWeeks = phoenixDatePlusDays(14)
    const events = await listEvents(env.DB, {
      category: data.category,
      date_from: today,
      date_to: twoWeeks,
    })
    return { events }
  })

/** Single event by ID. */
export const getEventFn = createServerFn({ method: 'GET' })
  .validator((data: { id: string }) => data)
  .handler(async ({ data }): Promise<{ event: Event | null }> => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')
    const { getEvent } = await import('./db')
    const event = await getEvent(env.DB, data.id)
    return { event }
  })

/** All active series (recurring schedule). */
export const getSeriesFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<{ series: Series[] }> => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')
    const series = await listSeries(env.DB)
    return { series }
  })

/** All venues. */
export const getVenuesFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<{ venues: Venue[] }> => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')
    const venues = await listVenues(env.DB)
    return { venues }
  })

/** Search events by keyword. */
export const searchEventsFn = createServerFn({ method: 'GET' })
  .validator((data: { q: string }) => data)
  .handler(async ({ data }): Promise<{ events: Event[] }> => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')
    const today = todayPhoenix()
    const twoWeeks = phoenixDatePlusDays(14)
    const events = await listEvents(env.DB, {
      q: data.q,
      date_from: today,
      date_to: twoWeeks,
      limit: 50,
    })
    return { events }
  })

/** Returns whether SMS sending is enabled (SMS_FROM_NUMBER is set). */
export const getSmsEnabledFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<{ smsEnabled: boolean }> => {
    const env = globalThis.__env__
    return { smsEnabled: Boolean(env?.SMS_FROM_NUMBER) }
  })

/** Series detail page: series + upcoming events + host status. */
export const getSeriesDetailFn = createServerFn({ method: 'GET' })
  .validator((data: { seriesId: string }) => data)
  .handler(async ({ data }): Promise<{
    series: Series | null
    upcoming: Event[]
    occurrenceExceptions: Array<{
      date: string
      status: 'skipped' | 'paused' | 'ended'
      note: string | null
    }>
    hostInfo: { name: string; updated_at: number | null } | null
  }> => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')
    const today = todayPhoenix()
    const [series, upcoming, exResult] = await Promise.all([
      getSeriesById(env.DB, data.seriesId),
      // 14 covers the 90 days the cron generates for a weekly series, so a
      // long run of skipped dates still leaves a date to lead with.
      getSeriesUpcomingEvents(env.DB, data.seriesId, 14),
      env.DB.prepare(
        `SELECT date, status, note FROM occurrence_exceptions
         WHERE series_id = ? AND date >= ? ORDER BY date ASC`
      ).bind(data.seriesId, today).all<{
        date: string
        status: 'skipped' | 'paused' | 'ended'
        note: string | null
      }>(),
    ])
    // Look up approved host for this series (host_claims table may not exist yet)
    let hostInfo: { name: string; updated_at: number | null } | null = null
    try {
      const row = await env.DB.prepare(`
        SELECT h.name, hc.decided_at AS updated_at
        FROM host_claims hc
        JOIN hosts h ON h.id = hc.host_id
        WHERE hc.series_id = ? AND hc.status = 'approved'
        ORDER BY hc.decided_at DESC
        LIMIT 1
      `).bind(data.seriesId).first<{ name: string; updated_at: number | null }>()
      if (row) hostInfo = row
    } catch {
      // Table doesn't exist yet — ignore
    }
    return { series, upcoming, occurrenceExceptions: exResult.results ?? [], hostInfo }
  })

// ── Host check-in token loader ────────────────────────────────────────────────

export type CheckinTokenData = {
  id: string
  host_id: string
  series_id: string
  occurrence_date: string
  kind: 'morning_after' | 'week_before'
  expires_at: number
  used_at: number | null
  host_name: string
  series_name: string
  start_time: string | null
}

export type CheckinTokenResult =
  | { status: 'ok';        data: CheckinTokenData }
  | { status: 'used';      data: CheckinTokenData }
  | { status: 'expired';   data: null }
  | { status: 'not_found'; data: null }

/** Load a host check-in token for the /-/host/checkin/$token route. */
export const getCheckinTokenFn = createServerFn({ method: 'GET' })
  .validator((data: { token: string }) => data)
  .handler(async ({ data }): Promise<CheckinTokenResult> => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')

    let row: CheckinTokenData | null = null
    try {
      row = await env.DB.prepare(`
        SELECT t.id, t.host_id, t.series_id, t.occurrence_date, t.kind,
               t.expires_at, t.used_at,
               h.name AS host_name,
               s.name AS series_name,
               s.start_time
        FROM host_checkin_tokens t
        JOIN hosts  h ON h.id = t.host_id
        JOIN series s ON s.id = t.series_id
        WHERE t.id = ?
      `).bind(data.token).first<CheckinTokenData>()
    } catch {
      // Table not yet present in older environments
      return { status: 'not_found', data: null }
    }

    if (!row) return { status: 'not_found', data: null }
    const now = Math.floor(Date.now() / 1000)
    if (row.expires_at < now) return { status: 'expired', data: null }
    if (row.used_at)          return { status: 'used',    data: row }
    return { status: 'ok', data: row }
  })

// ── By-venue page data ────────────────────────────────────────────────────────

export interface ByVenueSeries {
  id: string
  name: string
  category: string
  startTime: string | null
  days: string[]
}

export interface ByVenueVenue {
  id: string
  name: string
  address: string | null
  city: string
  series: ByVenueSeries[]
}

export interface ByVenueArea {
  name: string
  venues: ByVenueVenue[]
}

/** By-venue page: venues with their active series, grouped by city. */
export const getByVenueDataFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<{
    areas: ByVenueArea[]
    totalVenues: number
    totalSeries: number
  }> => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')

    type Row = {
      venue_id: string; venue_name: string; venue_address: string | null
      venue_city: string; series_id: string; series_name: string
      series_category: string; series_start_time: string | null
      series_seasonal_start: string | null
      series_rrule: string | null
    }
    const { results } = await env.DB.prepare(`
      SELECT
        v.id      AS venue_id,
        v.name    AS venue_name,
        v.address AS venue_address,
        v.city    AS venue_city,
        s.id      AS series_id,
        s.name    AS series_name,
        s.category AS series_category,
        s.start_time AS series_start_time,
        s.seasonal_start AS series_seasonal_start,
        s.rrule   AS series_rrule
      FROM venues v
      JOIN series s ON s.venue_id = v.id AND s.status = 'active'
      ORDER BY v.city ASC, v.name ASC, s.start_time ASC
    `).all<Row>()

    // Group: city → venue → series
    const areaMap = new Map<string, Map<string, ByVenueVenue>>()
    for (const r of results ?? []) {
      if (!areaMap.has(r.venue_city)) areaMap.set(r.venue_city, new Map())
      const venueMap = areaMap.get(r.venue_city)!
      if (!venueMap.has(r.venue_id)) {
        venueMap.set(r.venue_id, {
          id: r.venue_id,
          name: r.venue_name,
          address: r.venue_address,
          city: r.venue_city,
          series: [],
        })
      }
      venueMap.get(r.venue_id)!.series.push({
        id: r.series_id,
        name: r.series_name,
        category: r.series_category,
        startTime: startTimeOn(todayPhoenix(), r.series_start_time, r.series_seasonal_start),
        days: rruleDayChips(r.series_rrule),
      })
    }

    const areas: ByVenueArea[] = Array.from(areaMap.entries()).map(([name, venueMap]) => ({
      name,
      venues: Array.from(venueMap.values()),
    }))

    let totalVenues = 0
    let totalSeries = 0
    for (const area of areas) {
      totalVenues += area.venues.length
      for (const v of area.venues) totalSeries += v.series.length
    }

    return { areas, totalVenues, totalSeries }
  })

/**
 * Events for a specific date (any date, past or future).
 * Returns all statuses including cancelled — past events show what was on
 * that day as recorded.  Used when selectedDate is outside the 60-day window
 * loaded by getHomeDataFn.
 */
export const getEventsByDateFn = createServerFn({ method: 'GET' })
  .validator((data: { date: string }) => data)
  .handler(async ({ data }): Promise<{ events: Event[] }> => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')
    const events = await getEventsForDate(env.DB, data.date, { includeSkipped: true })
    return { events }
  })

// ── Occurrence aggregate + report page data ──────────────────────────────────

/** Data for the /-/report/$token response page. */
export type OccurrenceReportData = {
  series_id: string
  series_name: string
  occurrence_date: string
  occurrence_date_label: string
  answer: 'happened' | 'didnt' | 'didntgo' | null
  happened_count: number
  next_event: string | null
}

export type OccurrenceAgg =
  | { state: 'seen_happening'; count: number; occurrence_date: string }
  | { state: 'disagree';       happened: number; didnt: number; occurrence_date: string }
  | { state: 'not_happening';  count: number; occurrence_date: string }
  | { state: 'none' }

/**
 * Returns the crowd-sourced status badge for the most recent occurrence
 * of a series. Used on the /-/e/$seriesId detail page.
 *
 * Logic (matches HStates mock):
 *   - Query occurrence_reports for the most recent occurrence_date with ≥1 answer
 *   - If only "happened" answers: state = seen_happening
 *   - If only "didnt" answers: state = not_happening
 *   - If both: state = disagree
 *   - If no rows: state = none
 */
export const getOccurrenceAggFn = createServerFn({ method: 'GET' })
  .validator((data: { seriesId: string }) => data)
  .handler(async ({ data }): Promise<OccurrenceAgg> => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')

    try {
      // Most recent occurrence date with answered reports
      const dateRow = await env.DB.prepare(`
        SELECT occurrence_date
        FROM occurrence_reports
        WHERE series_id = ? AND answer IS NOT NULL
        ORDER BY occurrence_date DESC
        LIMIT 1
      `).bind(data.seriesId).first<{ occurrence_date: string }>()

      if (!dateRow) return { state: 'none' }
      const od = dateRow.occurrence_date

      const rows = await env.DB.prepare(`
        SELECT answer, COUNT(*) AS n
        FROM occurrence_reports
        WHERE series_id = ? AND occurrence_date = ? AND answer IN ('happened','didnt')
        GROUP BY answer
      `).bind(data.seriesId, od).all<{ answer: string; n: number }>()

      const counts: Record<string, number> = {}
      for (const r of rows.results ?? []) counts[r.answer] = r.n

      const h = counts['happened'] ?? 0
      const d = counts['didnt'] ?? 0

      if (h > 0 && d === 0) return { state: 'seen_happening', count: h, occurrence_date: od }
      if (d > 0 && h === 0) return { state: 'not_happening',  count: d, occurrence_date: od }
      if (h > 0 && d > 0)   return { state: 'disagree', happened: h, didnt: d, occurrence_date: od }
      return { state: 'none' }
    } catch {
      return { state: 'none' }
    }
  })
