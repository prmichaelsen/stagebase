/**
 * Forward visitor feedback reports and host listing submissions to reflect's
 * external inbox.
 *
 * Four entry points:
 *   forwardFeedbackToReflect(env, row)   — visitor feedback, once per submit
 *       via ctx.waitUntil().
 *   runFeedbackForwardSweep(env)         — 15-min cron; retries unforwarded
 *       feedback from the last 7 days.
 *   forwardSubmissionToReflect(env, row) — listing submission, once per new
 *       series via ctx.waitUntil().
 *   runSubmissionForwardSweep(env)       — 15-min cron; retries host-submitted
 *       pending series from the last 7 days with forwarded_at IS NULL.
 *
 * Contract: reflect's endpoint at REFLECT_INBOX_URL accepts POST with Bearer
 * token, returns 200 on success (a repeated id is a safe no-op).
 * On any non-200 or network error we log a warning and leave forwarded_at
 * null so the sweep picks it up.
 *
 * Email and phone values are never included in any payload.
 */

import { describeSchedule, type ScheduleRule } from './schedule'

const REFLECT_INBOX_URL =
  'https://prmichaelsen.reflecttech.ai/api/external-inbox'

export interface FeedbackForwardRow {
  id: string
  kind: string
  series_id: string | null
  /** JSON-stringified array of reason strings */
  reasons: string
  body: string
  /** 1 if the visitor supplied an email address, 0 otherwise */
  has_contact_email: number
  /** Unix epoch seconds */
  created_at: number
}

/** Look up series name from D1; returns null when series_id is null or absent. */
async function getSeriesName(
  db: D1Database,
  seriesId: string | null,
): Promise<string | null> {
  if (!seriesId) return null
  const row = await db
    .prepare('SELECT name FROM series WHERE id = ?')
    .bind(seriesId)
    .first<{ name: string }>()
  return row?.name ?? null
}

/** Build the JSON payload. Email is never included. */
function buildPayload(
  row: FeedbackForwardRow,
  seriesName: string | null,
): Record<string, unknown> {
  let reasons: unknown[]
  try {
    const parsed = JSON.parse(row.reasons || '[]')
    reasons = Array.isArray(parsed) ? parsed : []
  } catch {
    reasons = []
  }

  return {
    source: 'stagebase.app',
    type: 'feedback',
    feedback_id: row.id,
    kind: row.kind,
    series_id: row.series_id ?? null,
    series_name: seriesName,
    reasons,
    body: row.body.slice(0, 4000),
    has_contact_email: row.has_contact_email !== 0,
    created_at: new Date(row.created_at * 1000).toISOString(),
  }
}

/** Set forwarded_at to now. */
async function markForwarded(db: D1Database, feedbackId: string): Promise<void> {
  await db
    .prepare('UPDATE feedback SET forwarded_at = unixepoch() WHERE id = ?')
    .bind(feedbackId)
    .run()
}

/**
 * Forward one feedback row to reflect.
 * On 200: set forwarded_at.
 * On non-200 or any thrown error: log a warning and leave forwarded_at null.
 */
export async function forwardFeedbackToReflect(
  env: Env,
  row: FeedbackForwardRow,
): Promise<void> {
  if (!env.REFLECT_INBOX_TOKEN) return // token not yet configured; skip silently

  try {
    const seriesName = await getSeriesName(env.DB, row.series_id)
    const payload = buildPayload(row, seriesName)

    const res = await fetch(REFLECT_INBOX_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.REFLECT_INBOX_TOKEN}`,
      },
      body: JSON.stringify(payload),
    })

    if (res.ok) {
      await markForwarded(env.DB, row.id)
      console.log(
        JSON.stringify({
          event: 'feedback_forwarded',
          feedback_id: row.id,
          status: res.status,
        }),
      )
    } else {
      const text = await res.text().catch(() => '')
      console.warn(
        JSON.stringify({
          event: 'feedback_forward_failed',
          feedback_id: row.id,
          status: res.status,
          body: text.slice(0, 200),
        }),
      )
      // Leave forwarded_at null — sweep will retry.
    }
  } catch (e) {
    // Network error / timeout — leave forwarded_at null for retry.
    console.warn(
      JSON.stringify({
        event: 'feedback_forward_error',
        feedback_id: row.id,
        error: String(e),
      }),
    )
  }
}

/**
 * Cron sweep: retry any unforwarded feedback from the last 7 days.
 * Called by the 15-minute cron alongside runReminderSweep.
 */
export async function runFeedbackForwardSweep(env: Env): Promise<void> {
  if (!env.REFLECT_INBOX_TOKEN) return

  const sevenDaysAgo = Math.floor(Date.now() / 1000) - 7 * 24 * 60 * 60

  const { results } = await env.DB
    .prepare(`
      SELECT id, kind, series_id, reasons, body,
             CASE WHEN email IS NOT NULL THEN 1 ELSE 0 END AS has_contact_email,
             created_at
      FROM feedback
      WHERE forwarded_at IS NULL AND created_at >= ?
      ORDER BY created_at ASC
      LIMIT 50
    `)
    .bind(sevenDaysAgo)
    .all<FeedbackForwardRow>()

  if (!results.length) return

  for (const row of results) {
    await forwardFeedbackToReflect(env, row)
  }

  console.log(
    JSON.stringify({
      event: 'feedback_forward_sweep_done',
      attempted: results.length,
    }),
  )
}

// ── Listing-submission forward ────────────────────────────────────────────────

/**
 * Data for one host-submitted series to forward.
 * Host email and phone values are never included in the payload;
 * only the boolean flags has_host_email / has_host_phone are sent.
 */
export interface ListingSubmissionRow {
  series_id: string
  series_name: string
  venue_name: string
  city: string
  category: string
  /** Serialised ScheduleRule JSON (from series_schedule); null when not yet set. */
  rule_json: string | null
  /** Plain-text summary of the submission details fields (max 4000 chars). */
  details_text: string
  /** 1 if the host supplied an email address, 0 otherwise. */
  has_host_email: 0 | 1
  /** 1 if the host supplied a phone number, 0 otherwise. */
  has_host_phone: 0 | 1
  /** Unix epoch seconds at which the series was created. */
  created_at: number
}

/** Derive a plain-English schedule description from rule_json. */
function scheduleText(ruleJson: string | null): string | null {
  if (!ruleJson) return null
  try {
    const rule = JSON.parse(ruleJson) as ScheduleRule
    return describeSchedule(rule)
  } catch {
    return null
  }
}

/** Build the listing_submission payload. Host email/phone values never included. */
function buildSubmissionPayload(row: ListingSubmissionRow): Record<string, unknown> {
  return {
    source: 'stagebase.app',
    type: 'listing_submission',
    submission_id: row.series_id,
    series_id: row.series_id,
    series_name: row.series_name,
    venue_name: row.venue_name,
    city: row.city,
    category: row.category,
    schedule_text: scheduleText(row.rule_json),
    details: row.details_text.slice(0, 4000),
    has_host_email: row.has_host_email !== 0,
    has_host_phone: row.has_host_phone !== 0,
    created_at: new Date(row.created_at * 1000).toISOString(),
  }
}

/** Set series.forwarded_at to now after a successful forward. */
async function markSubmissionForwarded(db: D1Database, seriesId: string): Promise<void> {
  await db
    .prepare('UPDATE series SET forwarded_at = unixepoch() WHERE id = ?')
    .bind(seriesId)
    .run()
}

/**
 * Forward one listing submission to reflect.
 * On 200: set series.forwarded_at.
 * On non-200 or any thrown error: log a warning and leave forwarded_at null.
 * Never throws — safe to use inside ctx.waitUntil().
 */
export async function forwardSubmissionToReflect(
  env: Env,
  row: ListingSubmissionRow,
): Promise<void> {
  if (!env.REFLECT_INBOX_TOKEN) return

  try {
    const payload = buildSubmissionPayload(row)

    const res = await fetch(REFLECT_INBOX_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.REFLECT_INBOX_TOKEN}`,
      },
      body: JSON.stringify(payload),
    })

    if (res.ok) {
      await markSubmissionForwarded(env.DB, row.series_id)
      console.log(
        JSON.stringify({
          event: 'submission_forwarded',
          series_id: row.series_id,
          status: res.status,
        }),
      )
    } else {
      const text = await res.text().catch(() => '')
      console.warn(
        JSON.stringify({
          event: 'submission_forward_failed',
          series_id: row.series_id,
          status: res.status,
          body: text.slice(0, 200),
        }),
      )
      // Leave forwarded_at null — sweep will retry.
    }
  } catch (e) {
    // Network error / timeout — leave forwarded_at null for retry.
    console.warn(
      JSON.stringify({
        event: 'submission_forward_error',
        series_id: row.series_id,
        error: String(e),
      }),
    )
  }
}

type SubmissionSweepRow = {
  series_id:     string
  series_name:   string
  venue_name:    string
  city:          string
  category:      string
  rule_json:     string | null
  has_host_email: number
  has_host_phone: number
  created_at:    number
}

/**
 * Cron sweep: retry any host-submitted pending series from the last 7 days
 * that have not yet been forwarded to reflect.
 *
 * Scout-proposed series (no host_claims row for the series) are excluded.
 * Called by the 15-minute cron alongside runFeedbackForwardSweep.
 */
export async function runSubmissionForwardSweep(env: Env): Promise<void> {
  if (!env.REFLECT_INBOX_TOKEN) return

  const sevenDaysAgo = Math.floor(Date.now() / 1000) - 7 * 24 * 60 * 60

  const { results } = await env.DB
    .prepare(`
      SELECT s.id          AS series_id,
             s.name        AS series_name,
             v.name        AS venue_name,
             v.city        AS city,
             s.category    AS category,
             ss.rule_json  AS rule_json,
             CASE WHEN h.email IS NOT NULL THEN 1 ELSE 0 END AS has_host_email,
             CASE WHEN h.phone IS NOT NULL THEN 1 ELSE 0 END AS has_host_phone,
             s.created_at  AS created_at
      FROM series s
      JOIN host_claims hc ON hc.series_id = s.id
      JOIN hosts h        ON h.id = hc.host_id
      LEFT JOIN venues v  ON v.id = s.venue_id
      LEFT JOIN series_schedule ss ON ss.series_id = s.id
      WHERE s.status = 'pending'
        AND s.forwarded_at IS NULL
        AND s.created_at >= ?
      ORDER BY s.created_at ASC
      LIMIT 20
    `)
    .bind(sevenDaysAgo)
    .all<SubmissionSweepRow>()

  if (!results.length) return

  for (const row of results) {
    await forwardSubmissionToReflect(env, {
      series_id:     row.series_id,
      series_name:   row.series_name,
      venue_name:    row.venue_name ?? '',
      city:          row.city ?? '',
      category:      row.category,
      rule_json:     row.rule_json,
      details_text:  '',  // details not stored for retry; primary path sets it
      has_host_email: row.has_host_email as 0 | 1,
      has_host_phone: row.has_host_phone as 0 | 1,
      created_at:    row.created_at,
    })
  }

  console.log(
    JSON.stringify({
      event: 'submission_forward_sweep_done',
      attempted: results.length,
    }),
  )
}
