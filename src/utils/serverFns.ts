// Server functions — wrap every D1 read so TanStack route loaders work during
// both SSR and client-side navigation.
//
// TanStack Router re-runs route loaders in the browser on client nav;
// globalThis.__env__ only exists server-side. Using createServerFn ensures
// handlers always execute on the server.
//
// See: lesson.tanstack-start-loader-env-client-nav~f3c4200e

import { createServerFn } from '@tanstack/react-start'
import { listEvents, listSeries, listVenues, categoryCounts, getSeriesById, getSeriesUpcomingEvents } from './db'
import type { Event, Series, Venue } from './types'

/** Home page data: upcoming events (next 60 days) + category counts + all active series. */
export const getHomeDataFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<{
    events: Event[]
    cats: Array<{ category: string; count: number }>
    series: Series[]
  }> => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')
    const today = new Date().toISOString().slice(0, 10)
    const sixtyDays = new Date(Date.now() + 60 * 24 * 3600 * 1000).toISOString().slice(0, 10)
    const [events, cats, series] = await Promise.all([
      listEvents(env.DB, { date_from: today, date_to: sixtyDays, limit: 500 }),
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
    const today = new Date().toISOString().slice(0, 10)
    const twoWeeks = new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString().slice(0, 10)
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
    const today = new Date().toISOString().slice(0, 10)
    const twoWeeks = new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString().slice(0, 10)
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
    const today = new Date().toISOString().slice(0, 10)
    const [series, upcoming, exResult] = await Promise.all([
      getSeriesById(env.DB, data.seriesId),
      getSeriesUpcomingEvents(env.DB, data.seriesId, 6),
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
