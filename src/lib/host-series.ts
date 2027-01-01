/**
 * @scry.entry
 * id: code.stagebase-host-series~f0019360
 * kind: code
 * status: active
 * weight: 0.5
 * tags: ["topic:stagebase", "stagebase", "topic:host", "host", "host-dashboard", "skipped-dates"]
 * summary: >
 *   The query behind GET /api/host/series, the listings a signed-in host sees
 *   on "Your mics": claim, schedule, pause, next date that is on, next skipped
 *   date and reminder count. Also: listHostSeries, host dashboard, your mics,
 *   next_date, next_skip_date.
 * rationale: >
 *   The query was inline in api-handler.ts and untested, and it named columns
 *   that do not exist.
 * applies: >
 *   changing the host dashboard, debugging an empty "Your mics" page
 * seeded_questions:
 *   - "Where does the host dashboard get its listings?"
 *   - "api/host/series query"
 * @scry.entry.end
 */
import { todayPhoenix } from './dates'
import { NOT_SKIPPED_SQL } from './skipped'

export interface HostSeriesItem {
  claim_id: string
  claim_status: string
  claim_code: string | null
  series_id: string
  name: string
  start_time: string | null
  rrule: string | null
  venue_name: string
  venue_city: string
  is_paused: number
  /** Next date from today that is not cancelled or skipped (YYYY-MM-DD). */
  next_date: string | null
  /** Next date from today that the series skips (YYYY-MM-DD). */
  next_skip_date: string | null
  reminder_count: number
}

export async function listHostSeries(db: D1Database, hostId: string): Promise<HostSeriesItem[]> {
  const today = todayPhoenix()
  const { results } = await db.prepare(`
    SELECT
      hc.id          AS claim_id,
      hc.status      AS claim_status,
      hc.code        AS claim_code,
      s.id           AS series_id,
      s.name,
      s.start_time,
      s.rrule,
      v.name         AS venue_name,
      v.city         AS venue_city,
      CASE WHEN sp.series_id IS NOT NULL THEN 1 ELSE 0 END AS is_paused,
      (
        SELECT MIN(e.date) FROM events e
        WHERE e.series_id = s.id AND e.date >= ? AND e.status != 'cancelled'
        ${NOT_SKIPPED_SQL}
      ) AS next_date,
      (
        SELECT MIN(oe.date) FROM occurrence_exceptions oe
        WHERE oe.series_id = s.id AND oe.date >= ? AND oe.status = 'skipped'
      ) AS next_skip_date,
      (
        SELECT COUNT(*) FROM reminders r
        WHERE r.series_id = s.id AND r.unsubscribed_at IS NULL
      ) AS reminder_count
    FROM host_claims hc
    JOIN series s ON s.id = hc.series_id
    LEFT JOIN venues v ON v.id = s.venue_id
    LEFT JOIN series_pause sp ON sp.series_id = s.id
    WHERE hc.host_id = ?
    ORDER BY hc.created_at DESC
  `).bind(today, today, hostId).all<HostSeriesItem>()
  return results
}
