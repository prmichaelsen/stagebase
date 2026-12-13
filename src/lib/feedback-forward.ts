/**
 * Forward visitor feedback reports to reflect's external inbox.
 *
 * Two entry points:
 *   forwardFeedbackToReflect(env, row) — called once per new submission via
 *       ctx.waitUntil() so the visitor's response is never delayed.
 *   runFeedbackForwardSweep(env) — called by the 15-minute cron; retries any
 *       row from the last 7 days that still has forwarded_at IS NULL.
 *
 * Contract: reflect's endpoint at REFLECT_INBOX_URL accepts POST with Bearer
 * token, returns 200 on success (a repeated feedback_id is a safe no-op).
 * On any non-200 or network error we log a warning and leave forwarded_at
 * null so the sweep picks it up.
 *
 * Email is never included in the payload — only has_contact_email (bool).
 */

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
