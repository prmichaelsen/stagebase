/**
 * Server-side helpers for the host schedule editor and skip-dates flow.
 *
 * All database writes are exposed as createServerFn() handlers so they
 * execute on the Worker, not in the browser.
 */

import { createServerFn } from '@tanstack/react-start'
import {
  upcomingOccurrences,
  type ScheduleRule,
  type OccurrenceException,
  type SeriesPause,
} from './schedule'
import { notifyReminderSubscribers } from './reminders'

// ── Types ─────────────────────────────────────────────────────────────────────

export interface SeriesScheduleRow {
  series_id: string
  rule_json: string
}

export interface OccurrenceExceptionRow {
  id: string
  series_id: string
  date: string
  status: 'skipped' | 'paused' | 'ended'
  note: string | null
  created_by: string | null
  created_at: number
}

export interface SeriesPauseRow {
  series_id: string
  until: string | null
  note: string | null
}

export interface SeriesBasicRow {
  id: string
  name: string
  venue_name: string | null
  category: string | null
}

// ── Read: get host schedule context ──────────────────────────────────────────

export const getHostScheduleFn = createServerFn({ method: 'GET' })
  .validator((data: { seriesId: string }) => data)
  .handler(async ({ data }) => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')
    const db = env.DB

    const [series, schedRow, exceptions, pauseRow, reminderCount] = await Promise.all([
      db.prepare(
        `SELECT id, name, venue_name, category FROM series WHERE id = ?`
      ).bind(data.seriesId).first<SeriesBasicRow>(),

      db.prepare(
        `SELECT series_id, rule_json FROM series_schedule WHERE series_id = ?`
      ).bind(data.seriesId).first<SeriesScheduleRow>(),

      db.prepare(
        `SELECT id, series_id, date, status, note, created_by, created_at
         FROM occurrence_exceptions
         WHERE series_id = ? ORDER BY date ASC`
      ).bind(data.seriesId).all<OccurrenceExceptionRow>(),

      db.prepare(
        `SELECT series_id, until, note FROM series_pause WHERE series_id = ?`
      ).bind(data.seriesId).first<SeriesPauseRow>(),

      db.prepare(
        `SELECT COUNT(*) AS cnt FROM reminders WHERE series_id = ? AND unsubscribed_at IS NULL`
      ).bind(data.seriesId).first<{ cnt: number }>(),
    ])

    if (!series) return null

    const rule: ScheduleRule | null = schedRow
      ? (JSON.parse(schedRow.rule_json) as ScheduleRule)
      : null

    const exRows = exceptions.results ?? []
    const exList: OccurrenceException[] = exRows.map(r => ({
      date:   r.date,
      status: r.status,
      note:   r.note,
    }))

    const pause: SeriesPause | null = pauseRow
      ? { until: pauseRow.until, note: pauseRow.note }
      : null

    // Build upcoming 30 dates for skip-dates page
    const today = new Date().toISOString().slice(0, 10)
    const upcoming = rule
      ? upcomingOccurrences(rule, exList, pause, today, 30)
      : []

    return {
      series,
      rule,
      exceptions: exRows,
      pause: pauseRow ?? null,
      upcoming,
      reminderCount: reminderCount?.cnt ?? 0,
    }
  })

// ── Write: save schedule rule ─────────────────────────────────────────────────

export const saveScheduleFn = createServerFn({ method: 'POST' })
  .validator((data: { seriesId: string; hostId: string; rule: ScheduleRule }) => data)
  .handler(async ({ data }) => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')
    const db = env.DB

    // Verify approved claim
    const claim = await db.prepare(
      `SELECT 1 FROM host_claims WHERE host_id = ? AND series_id = ? AND status = 'approved' LIMIT 1`
    ).bind(data.hostId, data.seriesId).first()
    if (!claim) throw new Error('Not authorized')

    const ruleJson = JSON.stringify(data.rule)
    await db.prepare(
      `INSERT INTO series_schedule (series_id, rule_json)
       VALUES (?, ?)
       ON CONFLICT(series_id) DO UPDATE SET rule_json = excluded.rule_json`
    ).bind(data.seriesId, ruleJson).run()

    // Update series.host_updated_at
    await db.prepare(
      `UPDATE series SET host_updated_at = ? WHERE id = ?`
    ).bind(Math.floor(Date.now() / 1000), data.seriesId).run()

    return { ok: true }
  })

// ── Write: skip one date ──────────────────────────────────────────────────────

export const skipDateFn = createServerFn({ method: 'POST' })
  .validator((data: {
    seriesId: string
    hostId: string
    date: string
    note: string
  }) => data)
  .handler(async ({ data }) => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')
    const db = env.DB

    const claim = await db.prepare(
      `SELECT 1 FROM host_claims WHERE host_id = ? AND series_id = ? AND status = 'approved' LIMIT 1`
    ).bind(data.hostId, data.seriesId).first()
    if (!claim) throw new Error('Not authorized')

    const id = crypto.randomUUID()
    const now = Math.floor(Date.now() / 1000)

    // Upsert — if already skipped, update note
    await db.prepare(
      `INSERT INTO occurrence_exceptions (id, series_id, date, status, note, created_by, created_at)
       VALUES (?, ?, ?, 'skipped', ?, ?, ?)
       ON CONFLICT(series_id, date) DO UPDATE SET
         status = 'skipped', note = excluded.note`
    ).bind(id, data.seriesId, data.date, data.note || null, data.hostId, now).run()

    // Notify subscribers
    await notifyReminderSubscribers(
      env,
      data.seriesId,
      data.date,
      'skipped',
      data.note || null,
    )

    return { ok: true }
  })

// ── Write: un-skip a date ─────────────────────────────────────────────────────

export const unskipDateFn = createServerFn({ method: 'POST' })
  .validator((data: { seriesId: string; hostId: string; date: string }) => data)
  .handler(async ({ data }) => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')
    const db = env.DB

    const claim = await db.prepare(
      `SELECT 1 FROM host_claims WHERE host_id = ? AND series_id = ? AND status = 'approved' LIMIT 1`
    ).bind(data.hostId, data.seriesId).first()
    if (!claim) throw new Error('Not authorized')

    await db.prepare(
      `DELETE FROM occurrence_exceptions WHERE series_id = ? AND date = ? AND status = 'skipped'`
    ).bind(data.seriesId, data.date).run()

    // Notify subscribers that it's back on
    await notifyReminderSubscribers(
      env,
      data.seriesId,
      data.date,
      'restored',
      null,
    )

    return { ok: true }
  })

// ── Write: end the series ─────────────────────────────────────────────────────

export const endSeriesFn = createServerFn({ method: 'POST' })
  .validator((data: { seriesId: string; hostId: string; note: string }) => data)
  .handler(async ({ data }) => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')
    const db = env.DB

    const claim = await db.prepare(
      `SELECT 1 FROM host_claims WHERE host_id = ? AND series_id = ? AND status = 'approved' LIMIT 1`
    ).bind(data.hostId, data.seriesId).first()
    if (!claim) throw new Error('Not authorized')

    const today = new Date().toISOString().slice(0, 10)
    const id = crypto.randomUUID()
    const now = Math.floor(Date.now() / 1000)

    // Insert 'ended' exception for today; upcomingOccurrences stops the stream here
    await db.prepare(
      `INSERT INTO occurrence_exceptions (id, series_id, date, status, note, created_by, created_at)
       VALUES (?, ?, ?, 'ended', ?, ?, ?)
       ON CONFLICT(series_id, date) DO UPDATE SET
         status = 'ended', note = excluded.note`
    ).bind(id, data.seriesId, today, data.note || null, data.hostId, now).run()

    // Update series status to ended
    await db.prepare(
      `UPDATE series SET status = 'ended', host_updated_at = ? WHERE id = ?`
    ).bind(now, data.seriesId).run()

    // Notify all subscribers
    await notifyReminderSubscribers(
      env,
      data.seriesId,
      today,
      'ended',
      data.note || null,
    )

    return { ok: true }
  })
