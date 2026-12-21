/**
 * Cloudflare Cron handler for Stagebase.
 *
 * Runs daily (see wrangler.jsonc crons trigger).
 * Jobs:
 *   1. Event generator — expands active series → events for the next 90 days
 *      (3-month horizon). Prefers series_schedule.rule_json (new schedule
 *      engine); falls back to series.rrule (legacy FREQ=WEEKLY expander) for
 *      series without a row. Applies occurrence_exceptions (skipped/paused/
 *      ended) so those dates are not inserted as 'likely' events.
 *      Uses INSERT OR IGNORE so reruns are idempotent.
 *   2. Validator — marks stale events as 'unverified'.
 *   3. Bluesky daily post — 7am MST ("0 14 * * *" UTC), renders a
 *      "Tonight in the Valley" graphic and posts it to @stagebase.app.
 *
 * Rules from design.valley-open-mic-list~3ec5f174, sections 2 and 3.
 */

import puppeteer from '@cloudflare/puppeteer'
import { expandSeries, todayPhoenix } from './utils/event-generator'
import { expandRule, type ScheduleRule, type OccurrenceException } from './lib/schedule'
import { eventId } from './utils/nanoid'
import { runHostCheckinSweep } from './lib/host-checkins'
import { bskyCreateSession, bskyUploadBlob, bskyCreatePost, buildBskyPost } from './lib/bsky'
import { statusFromVerdict, DEFAULT_WINDOW_SEC } from './lib/verdict'
import { NOT_SKIPPED_SQL } from './lib/skipped'

export interface BskyDailyResult {
  postUris?: string[]
  skipped?: string
  error?: string
}

/** Add n calendar days to a YYYY-MM-DD string. */
function addDays(dateStr: string, n: number): string {
  const [y, mo, d] = dateStr.split('-').map(Number)
  const dt = new Date(Date.UTC(y, mo - 1, d + n))
  return dt.toISOString().slice(0, 10)
}

/** End-time from start + duration. Returns null if inputs are absent. */
function calcEndTime(startTime: string | null, durationMin: number | null): string | null {
  if (!startTime || !durationMin) return null
  const [hh, mm] = startTime.split(':').map(Number)
  const total = hh * 60 + mm + durationMin
  const eh = Math.floor(total / 60) % 24
  const em = total % 60
  return `${String(eh).padStart(2,'0')}:${String(em).padStart(2,'0')}`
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
  rule_json: string | null   // from series_schedule (LEFT JOIN)
}

export async function runCron(env: Env): Promise<void> {
  const today = todayPhoenix()
  const horizon = addDays(today, 90)  // 3-month generation cap

  console.log(JSON.stringify({ event: 'cron_start', today, horizon }))

  // ── 1. Event generation ───────────────────────────────────────────────────

  const { results: seriesList } = await env.DB
    .prepare(`SELECT s.id, s.venue_id, s.name, s.category, s.tags,
                     s.rrule, s.start_time, s.duration_min,
                     s.source_url, s.last_confirmed_at,
                     ss.rule_json
              FROM series s
              LEFT JOIN series_schedule ss ON ss.series_id = s.id
              WHERE s.status = 'active'`)
    .all<SeriesRow>()

  // Pre-fetch the latest scoring verdict per series from listing_checks.
  // 'confirmed' and 'likely' are the only scoring states.
  // We pick MAX(checked_at) per series so we always use the most recent check.
  const { results: verdictRows } = await env.DB
    .prepare(`
      SELECT lc.series_id, lc.new_status, lc.checked_at
      FROM listing_checks lc
      INNER JOIN (
        SELECT series_id, MAX(checked_at) AS latest_at
        FROM listing_checks
        WHERE new_status IN ('confirmed', 'likely')
        GROUP BY series_id
      ) latest ON lc.series_id = latest.series_id
                AND lc.checked_at = latest.latest_at
                AND lc.new_status IN ('confirmed', 'likely')
    `)
    .all<{ series_id: string; new_status: string; checked_at: number }>()

  const verdictMap = new Map<string, { status: string; at: number }>()
  for (const v of verdictRows) {
    verdictMap.set(v.series_id, { status: v.new_status, at: v.checked_at })
  }

  // Fetch all occurrence exceptions for active series in the window
  const { results: exceptionRows } = await env.DB
    .prepare(`SELECT series_id, date, status, note
              FROM occurrence_exceptions
              WHERE date >= ? AND date <= ?`)
    .bind(today, horizon)
    .all<{ series_id: string; date: string; status: string; note: string | null }>()

  // Build a map: series_id → Set<date> for dates that should not be generated
  const skippedDates = new Map<string, Set<string>>()
  for (const ex of exceptionRows) {
    if (ex.status === 'skipped' || ex.status === 'paused' || ex.status === 'ended') {
      if (!skippedDates.has(ex.series_id)) skippedDates.set(ex.series_id, new Set())
      skippedDates.get(ex.series_id)!.add(ex.date)
    }
  }

  let generated = 0
  let skipped = 0

  // D1 batch insert — up to 100 statements per batch
  const inserts: D1PreparedStatement[] = []
  const BATCH_SIZE = 100
  const now = Math.floor(Date.now() / 1000)

  for (const series of seriesList) {
    // Determine initial status from the series' latest validator verdict.
    // This uses the same statusFromVerdict rule as the stale step, so the
    // generator and the nightly demote pass can never disagree.
    const verdict = verdictMap.get(series.id)
    const eventStatus = statusFromVerdict(
      verdict?.status ?? null,
      verdict?.at ?? null,
      now,
      DEFAULT_WINDOW_SEC,
    )

    const exceptedDates = skippedDates.get(series.id) ?? new Set<string>()

    // Determine dates to generate
    let dates: string[]
    if (series.rule_json) {
      // New engine: rule_json from series_schedule
      let rule: ScheduleRule
      try { rule = JSON.parse(series.rule_json) as ScheduleRule }
      catch { dates = []; console.warn(JSON.stringify({ event: 'cron_bad_rule_json', series_id: series.id })); continue }
      dates = expandRule(rule, today, 90).filter(d => d <= horizon)
    } else {
      // Legacy: FREQ=WEEKLY rrule expander
      const specs = expandSeries(series, today, horizon)
      dates = specs.map(s => s.date)
    }

    for (const date of dates) {
      if (exceptedDates.has(date)) continue  // skip/pause/end exceptions

      const end_time = calcEndTime(series.start_time, series.duration_min)
      const id = eventId(series.id, date)
      inserts.push(
        env.DB.prepare(`
          INSERT OR IGNORE INTO events
            (id, series_id, venue_id, name, category, tags,
             date, start_time, end_time,
             status, source, source_url, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'generator', ?, ?, ?)
        `).bind(
          id, series.id, series.venue_id, series.name,
          series.category, series.tags,
          date, series.start_time, end_time,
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

  // ── 2. Validator — reapply series verdicts to future events ──────────────
  //
  // Uses the same statusFromVerdict rule as step 1. For each series:
  //   - If latest listing_checks verdict is fresh (≤ 30 days):
  //       leave events at that verdict status (or above)
  //   - If verdict is stale or absent:
  //       demote one step (confirmed → likely, likely → unverified)
  //
  // Two passes (D1 does not support JOINs in UPDATE):
  //   Pass A: 'confirmed' → 'likely'   for series lacking a fresh 'confirmed' check
  //   Pass B: 'likely'    → 'unverified' for series lacking any fresh scoring check
  //
  // Source guard: only auto-generated ('generator') and crawler ('crawler')
  // events are managed by this rule. Hand-seeded and submitted events are
  // unchanged.

  const thirtyDaysAgo = now - DEFAULT_WINDOW_SEC

  // Pass A: demote 'confirmed' → 'likely' for series with no fresh confirmed check
  const demoteConfirmedResult = await env.DB.prepare(`
    UPDATE events
    SET status = 'likely', updated_at = ?
    WHERE status = 'confirmed'
    AND date >= ?
    AND source IN ('generator', 'crawler')
    AND series_id NOT IN (
      SELECT series_id FROM listing_checks
      WHERE new_status = 'confirmed'
      AND checked_at > ?
    )
  `).bind(now, today, thirtyDaysAgo).run()

  // Pass B: demote 'likely' → 'unverified' for series with no fresh scoring check
  const demoteLikelyResult = await env.DB.prepare(`
    UPDATE events
    SET status = 'unverified', updated_at = ?
    WHERE status = 'likely'
    AND date >= ?
    AND source IN ('generator', 'crawler')
    AND series_id NOT IN (
      SELECT series_id FROM listing_checks
      WHERE new_status IN ('confirmed', 'likely')
      AND checked_at > ?
    )
  `).bind(now, today, thirtyDaysAgo).run()

  console.log(JSON.stringify({
    event: 'cron_validate_done',
    demoted_confirmed_to_likely: demoteConfirmedResult.meta.changes,
    demoted_likely_to_unverified: demoteLikelyResult.meta.changes,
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

  // ── 4. Host check-in sweep ───────────────────────────────────────────────
  //
  // Sends morning-after and week-before check-in emails to hosts.
  // Idempotent — host_checkin_sends guards against duplicate sends.

  try {
    await runHostCheckinSweep(env)
  } catch (e) {
    // Non-fatal: log and continue. Missing tables during migration are OK.
    console.error(JSON.stringify({ event: 'checkin_sweep_error', error: String(e) }))
  }

  console.log(JSON.stringify({ event: 'cron_complete', today }))
}

// ── Bluesky daily post ───────────────────────────────────────────────────────

const BSKY_RENDER_ORIGIN = 'https://stagebase.app'

const DAYS_BSKY = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']

function fmtBskyTime(t: string): string {
  const [h, m] = t.split(':').map(Number)
  const ap = h >= 12 ? 'pm' : 'am'
  const h12 = h % 12 || 12
  return `${h12}${m ? `:${String(m).padStart(2,'0')}` : ''}${ap}`
}

type BskyEventRow = {
  name:         string
  start_time:   string | null
  category:     string
  venue_name:   string
  venue_city:   string
  status:       string
  cost_kind:    string | null
  cover_amount: number | null
}

/**
 * Post today's "Tonight in the Valley" graphic to @stagebase.app on Bluesky.
 *
 * Schedule: "0 14 * * *" UTC = 7:00 am MST — well after the event-generator
 * cron (08:00 UTC = 1am MST) has expanded series → events.
 *
 * Guard: skip silently when no events exist for today (holiday, sparse week).
 * On error: log and return { error } — never throw; callers use waitUntil.
 *
 * @param forceDate  YYYY-MM-DD override for manual test posts (optional)
 */
export async function runBskyDailyPost(
  env: Env,
  forceDate?: string,
): Promise<BskyDailyResult> {
  if (!env.BSKY_APP_PASSWORD || !env.BSKY_HANDLE) {
    console.warn(JSON.stringify({ event: 'bsky_skip', reason: 'no credentials' }))
    return { skipped: 'no credentials' }
  }
  if (!env.BROWSER) {
    console.warn(JSON.stringify({ event: 'bsky_skip', reason: 'no BROWSER binding' }))
    return { skipped: 'no BROWSER binding' }
  }

  const today = forceDate ?? todayPhoenix()
  console.log(JSON.stringify({ event: 'bsky_start', date: today }))

  // 1. Query today's events from D1 (up to 8, confirmed/likely only).
  //    Unverified events are excluded: we only post events we can stand behind.
  //    Includes venue city, event status, and series cost info for the square card.
  //    ORDER BY start_time ASC so posts arrive on followers' TL in time order.
  let events: BskyEventRow[] = []
  try {
    const { results } = await env.DB
      .prepare(`
        SELECT e.name, e.start_time, e.category, e.status,
               v.name AS venue_name, v.city AS venue_city,
               s.cost_kind, s.cover_amount
        FROM events e
        JOIN venues v ON v.id = e.venue_id
        LEFT JOIN series s ON s.id = e.series_id
        WHERE e.date = ? AND e.status IN ('confirmed', 'likely') ${NOT_SKIPPED_SQL}
        ORDER BY e.start_time ASC NULLS LAST
        LIMIT 8
      `)
      .bind(today)
      .all<BskyEventRow>()
    events = results ?? []
  } catch (err) {
    const msg = String(err)
    console.error(JSON.stringify({ event: 'bsky_db_error', error: msg }))
    return { error: `db query failed: ${msg}` }
  }

  if (!events.length) {
    console.log(JSON.stringify({ event: 'bsky_no_events', date: today }))
    return { skipped: 'no events today' }
  }

  // 2. Render one square card per event via Browser Rendering (single browser session)
  const pngs: ArrayBuffer[] = []
  try {
    const browser = await puppeteer.launch(env.BROWSER)
    try {
      const page = await browser.newPage()
      await page.setViewport({ width: 1080, height: 1080 })
      for (let i = 0; i < events.length; i++) {
        const renderUrl = `${BSKY_RENDER_ORIGIN}/og-render/event-square?date=${today}&idx=${i}`
        await page.goto(renderUrl, { waitUntil: 'networkidle0', timeout: 20_000 })
        await page.waitForFunction(
          `document.documentElement.dataset.ready==='1'`,
          { timeout: 5_000 },
        ).catch(() => {})
        pngs.push(await page.screenshot({ type: 'png' }) as unknown as ArrayBuffer)
      }
    } finally {
      await browser.close()
    }
  } catch (err) {
    const msg = String(err)
    console.error(JSON.stringify({ event: 'bsky_render_failed', error: msg }))
    return { error: `render failed: ${msg}` }
  }

  // 3. Auth once, then upload + post one per event with a small inter-post delay
  try {
    const session = await bskyCreateSession(env.BSKY_HANDLE, env.BSKY_APP_PASSWORD)
    const dayName = DAYS_BSKY[new Date(today + 'T12:00:00Z').getUTCDay()]
    const postUris: string[] = []

    for (let i = 0; i < pngs.length; i++) {
      const e = events[i]
      const blobRef = await bskyUploadBlob(session.accessJwt, pngs[i])

      const time  = e.start_time ? fmtBskyTime(e.start_time) : ''
      const venue = [e.venue_name, e.venue_city].filter(Boolean).join(', ')
      const { text, facets } = buildBskyPost({
        dayName,
        name: e.name,
        venue,
        time,
        category: e.category,
      })
      const alt   = `${e.name} at ${venue}${time ? ' at ' + time : ''} — ${dayName} open mic. stagebase.app`

      const uri = await bskyCreatePost(session, text, blobRef, alt, facets)
      postUris.push(uri)
      console.log(JSON.stringify({ event: 'bsky_post_ok', postUri: uri, idx: i, name: e.name, date: today }))

      // 1-second pause between posts to avoid triggering rate-limit heuristics
      if (i < pngs.length - 1) await new Promise(r => setTimeout(r, 1_000))
    }

    return { postUris }
  } catch (err) {
    const msg = String(err)
    console.error(JSON.stringify({ event: 'bsky_post_failed', error: msg }))
    return { error: `post failed: ${msg}` }
  }
}
