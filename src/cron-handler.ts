/**
 * Cloudflare Cron handler for Stagebase.
 *
 * Runs daily (see wrangler.jsonc crons trigger).
 * Two jobs:
 *   1. Event generator — expands active series → events for the next 60 days.
 *      Uses INSERT OR IGNORE so reruns are idempotent.
 *   2. Validator — marks stale events as 'unverified'.
 *      A series event that is recurring with no cancellation signal and
 *      was confirmed < 30d ago stays 'likely'; >= 30d becomes 'unverified'.
 *
 * Rules from design.valley-open-mic-list~3ec5f174, sections 2 and 3.
 */

import { expandSeries, todayPhoenix } from './utils/event-generator'
import { eventId } from './utils/nanoid'

/** Add n calendar days to a YYYY-MM-DD string. */
function addDays(dateStr: string, n: number): string {
  const [y, mo, d] = dateStr.split('-').map(Number)
  const dt = new Date(Date.UTC(y, mo - 1, d + n))
  return dt.toISOString().slice(0, 10)
}

type SeriesRow = {
  id: string
  venue_id: string
  name: string
  category: string
  tags: string
  rrule: string | null
  start_time: string | null
  duration_min: number | null
  source_url: string
  last_confirmed_at: number | null
}

export async function runCron(env: Env): Promise<void> {
  const today = todayPhoenix()
  const horizon = addDays(today, 60)

  console.log(JSON.stringify({ event: 'cron_start', today, horizon }))

  // ── 1. Event generation ───────────────────────────────────────────────────

  const { results: seriesList } = await env.DB
    .prepare(`SELECT id, venue_id, name, category, tags, rrule, start_time, duration_min,
                     source_url, last_confirmed_at
              FROM series WHERE status = 'active'`)
    .all<SeriesRow>()

  let generated = 0
  let skipped = 0

  // D1 batch insert — up to 100 statements per batch
  const inserts: D1PreparedStatement[] = []
  const BATCH_SIZE = 100
  const now = Math.floor(Date.now() / 1000)
  const thirtyDaysAgoSec = now - 30 * 24 * 60 * 60

  for (const series of seriesList) {
    // A series is "recently confirmed" if last_confirmed_at is within 30 days.
    // Only then do we generate events as 'likely'; otherwise 'unverified'.
    // Seeding time is not confirmation time — this guards against falsely
    // presenting unverified listings as likely.
    const recentlyConfirmed =
      series.last_confirmed_at !== null &&
      series.last_confirmed_at > thirtyDaysAgoSec
    const eventStatus = recentlyConfirmed ? 'likely' : 'unverified'

    const specs = expandSeries(series, today, horizon)
    for (const spec of specs) {
      const id = eventId(spec.series_id, spec.date)
      inserts.push(
        env.DB.prepare(`
          INSERT OR IGNORE INTO events
            (id, series_id, venue_id, name, category, tags,
             date, start_time, end_time,
             status, source, source_url, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'generator', ?, ?, ?)
        `).bind(
          id, spec.series_id, spec.venue_id, spec.name,
          spec.category, spec.tags,
          spec.date, spec.start_time, spec.end_time,
          eventStatus, series.source_url, now, now,
        ),
      )
      generated++
    }
  }

  // Execute in batches
  for (let i = 0; i < inserts.length; i += BATCH_SIZE) {
    const batch = inserts.slice(i, i + BATCH_SIZE)
    const results = await env.DB.batch(batch)
    skipped += results.filter(r => r.meta.changes === 0).length
  }

  console.log(JSON.stringify({
    event: 'cron_generate_done',
    generated,
    skipped,
    series_count: seriesList.length,
  }))

  // ── 2. Validator — mark stale events ─────────────────────────────────────
  //
  // Events that are:
  //   - status = 'likely'
  //   - date >= today (not past)
  //   - confirmed_at is null OR > 30 days ago
  //   - source = 'generator' (auto-generated, not hand-seeded or submitted)
  //
  // → set status = 'unverified'
  //
  // Events with series that have recent confirmation (< 30d) stay 'likely'.

  const thirtyDaysAgo = now - 30 * 24 * 60 * 60

  const staleResult = await env.DB.prepare(`
    UPDATE events
    SET status = 'unverified', updated_at = ?
    WHERE status = 'likely'
    AND date >= ?
    AND source IN ('generator', 'crawler')
    AND (confirmed_at IS NULL OR confirmed_at < ?)
  `).bind(now, today, thirtyDaysAgo).run()

  console.log(JSON.stringify({
    event: 'cron_validate_done',
    stale_marked: staleResult.meta.changes,
  }))

  // ── 3. Cleanup — remove cancelled/unverified events > 90 days stale ──────

  const ninetyDaysAgo = now - 90 * 24 * 60 * 60

  const cleanResult = await env.DB.prepare(`
    DELETE FROM events
    WHERE status = 'unverified'
    AND date < ?
    AND (confirmed_at IS NULL OR confirmed_at < ?)
  `).bind(today, ninetyDaysAgo).run()

  console.log(JSON.stringify({
    event: 'cron_cleanup_done',
    removed: cleanResult.meta.changes,
  }))

  console.log(JSON.stringify({ event: 'cron_complete', today }))
}
