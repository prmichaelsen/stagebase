/**
 * Host context for Ask Stagebase chat.
 *
 * When a host is signed in, the chat system prompt includes their
 * approved series so the AI can resolve natural-language requests
 * ("skip the next hot city mic") to a specific series + date and
 * return a confirm_skip action.
 *
 * Series context shape (injected into prompt as JSON):
 *   [{ id, name, venue_name, schedule_summary, next_date | null,
 *      reminder_count }]
 *
 * next_date: first upcoming occurrence not already skipped, computed
 * via upcomingOccurrences() — same logic as the skip-dates page.
 */

import { upcomingOccurrences, type ScheduleRule } from './schedule'

export interface HostSeriesContext {
  id: string
  name: string
  venue_name: string
  schedule_summary: string
  next_date: string | null   // YYYY-MM-DD, or null if all upcoming skipped
  reminder_count: number
}

/** Row from D1 for host series context query */
interface SeriesCtxRow {
  id: string
  name: string
  venue_name: string
  rrule: string | null
  start_time: string | null
  rule_json: string | null
}

/** Row from D1 for occurrence exceptions */
interface ExRow {
  date: string
  status: 'skipped' | 'paused' | 'ended'
  note: string | null
}

/** Row for reminder count */
interface ReminderCountRow {
  series_id: string
  cnt: number
}

/** Row for series pause */
interface PauseRow {
  series_id: string
  until: string | null
}

function summarizeSchedule(rrule: string | null, startTime: string | null): string {
  if (!rrule) return 'schedule unknown'
  // e.g. "FREQ=WEEKLY;BYDAY=TH" → "Thursdays"
  const dayMap: Record<string, string> = {
    MO: 'Mondays', TU: 'Tuesdays', WE: 'Wednesdays',
    TH: 'Thursdays', FR: 'Fridays', SA: 'Saturdays', SU: 'Sundays',
  }
  const byDay = rrule.match(/BYDAY=([A-Z,]+)/)
  const dayStr = byDay
    ? byDay[1].split(',').map(d => dayMap[d] ?? d).join(', ')
    : 'weekly'
  return startTime ? `${dayStr} at ${startTime}` : dayStr
}

function today(): string {
  // Phoenix time (America/Phoenix = UTC-7, no DST)
  const now = new Date()
  const phoenix = new Date(now.getTime() - 7 * 60 * 60 * 1000)
  return phoenix.toISOString().slice(0, 10)
}

/**
 * Load host series context for chat prompt injection.
 * Returns null if the host has no approved series.
 */
export async function loadHostChatContext(
  hostId: string,
  db: D1Database,
): Promise<HostSeriesContext[] | null> {
  // 1. Fetch approved series for this host (name, venue, schedule)
  const seriesResult = await db.prepare(`
    SELECT s.id, s.name, v.name AS venue_name,
           s.rrule, s.start_time, ss.rule_json
    FROM host_claims hc
    JOIN series s ON s.id = hc.series_id
    LEFT JOIN venues v ON v.id = s.venue_id
    LEFT JOIN series_schedule ss ON ss.series_id = s.id
    WHERE hc.host_id = ? AND hc.status = 'approved'
      AND s.status = 'active'
    ORDER BY s.name ASC
    LIMIT 20
  `).bind(hostId).all<SeriesCtxRow>()

  const rows = seriesResult.results ?? []
  if (rows.length === 0) return null

  const seriesIds = rows.map(r => r.id)
  const placeholders = seriesIds.map(() => '?').join(',')

  // 2. Fetch exceptions and pauses for all series in one batch
  const [exResult, reminderResult, pauseResult] = await Promise.all([
    db.prepare(
      `SELECT series_id, date, status, note FROM occurrence_exceptions
       WHERE series_id IN (${placeholders}) ORDER BY series_id, date ASC`,
    ).bind(...seriesIds).all<ExRow & { series_id: string }>(),

    db.prepare(
      `SELECT series_id, COUNT(*) AS cnt FROM reminders
       WHERE series_id IN (${placeholders}) AND unsubscribed_at IS NULL
       GROUP BY series_id`,
    ).bind(...seriesIds).all<ReminderCountRow>(),

    db.prepare(
      `SELECT series_id, until FROM series_pause WHERE series_id IN (${placeholders})`,
    ).bind(...seriesIds).all<PauseRow>(),
  ])

  // Index by series_id
  const exMap = new Map<string, ExRow[]>()
  for (const ex of exResult.results ?? []) {
    const list = exMap.get(ex.series_id) ?? []
    list.push({ date: ex.date, status: ex.status, note: ex.note })
    exMap.set(ex.series_id, list)
  }
  const reminderMap = new Map<string, number>()
  for (const r of reminderResult.results ?? []) {
    reminderMap.set(r.series_id, r.cnt)
  }
  const pauseMap = new Map<string, string | null>()
  for (const p of pauseResult.results ?? []) {
    pauseMap.set(p.series_id, p.until)
  }

  const fromDate = today()

  return rows.map(row => {
    // Compute next_date: first upcoming non-skipped occurrence
    let nextDate: string | null = null
    if (row.rule_json) {
      try {
        const rule = JSON.parse(row.rule_json) as ScheduleRule
        const exceptions = (exMap.get(row.id) ?? []).map(e => ({
          date: e.date,
          status: e.status as 'skipped' | 'paused' | 'ended',
          note: e.note,
        }))
        const rawPause = pauseMap.get(row.id)
        const pause = rawPause !== undefined
          ? { until: rawPause ?? null, note: null }
          : null

        const upcoming = upcomingOccurrences(rule, exceptions, pause, fromDate, 10)
        // Find first occurrence that isn't already skipped or paused
        const first = upcoming.find(o => o.status === 'on')
        nextDate = first?.date ?? null
      } catch {
        nextDate = null
      }
    }

    return {
      id: row.id,
      name: row.name,
      venue_name: row.venue_name ?? 'unknown venue',
      schedule_summary: summarizeSchedule(row.rrule, row.start_time),
      next_date: nextDate,
      reminder_count: reminderMap.get(row.id) ?? 0,
    }
  })
}
