#!/usr/bin/env node
/**
 * Stagebase data script — write path for stagebase-scout and stagebase-validator.
 *
 * Subcommands:
 *   list                       List series (JSON output)
 *   list --needs-source        Series whose source_url is empty (need backfill)
 *   list --needs-note          Active series with no source_note (need backfill)
 *   propose                    Propose a new pending series from a JSON file
 *   record-check               Record a validation verdict for a series
 *   series list                Alias: list
 *   series list --needs-source Alias: list --needs-source
 *   series list --needs-note   Alias: list --needs-note
 *   series update              Alias: record-check
 *   series promote             Promote a verified series from pending → active
 *   blocked-social-email       Email admin with blocked social links for manual check
 *   <file.json>                Shorthand for propose <file.json>
 *
 * Global flags: --local   use local D1 (also skips the 2xx URL fetch)
 *
 * record-check / series update guards:
 *   · --source-url must be a primary source (venue site, Eventbrite, Facebook
 *     event) — aggregator domains (badslava.com, openmicfinder.com, etc.) are
 *     rejected.
 *   · --source-url must return HTTP 2xx (verified via curl). Skipped on --local.
 *   · --source-text is always required.
 *   · On --status confirmed or likely, series.source_url is updated to the
 *     primary URL and last_confirmed_at is set.
 *   · --source-note (optional): one public sentence (1–200 chars) saying where
 *     this listing comes from and how it was checked. Must not name an aggregator
 *     domain. Stored in series.source_note and rendered on the detail page.
 *
 * propose: series.source_note (optional) may be included in the JSON file.
 *   Same validation: 1–200 chars, no aggregator domain names.
 *
 * Examples:
 *   node scripts/listings.mjs list --status unverified
 *   node scripts/listings.mjs list --needs-source
 *   node scripts/listings.mjs list --needs-note
 *   node scripts/listings.mjs list --due-within-days 7
 *   node scripts/listings.mjs propose candidate.json
 *   node scripts/listings.mjs record-check --id s_foo --status likely \
 *     --source-url https://rhythmroom.com/open-mic \
 *     --source-text "every Tuesday, 7pm — from venue website" \
 *     --source-note "Listed on the venue's events page, checked Dec 12." \
 *     --checked-at 2026-12-11T16:00:00Z
 *   node scripts/listings.mjs series list --needs-source
 *   node scripts/listings.mjs series list --needs-note
 *   node scripts/listings.mjs series update --id s_foo --status cancelled \
 *     --source-url https://venue.com/events --source-text "venue closed"
 *   node scripts/listings.mjs series promote --id s_81aa4270
 */

import { execSync } from 'node:child_process'
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

const NOTIFY_API = process.env.STAGEBASE_API_URL ?? 'https://stagebase.app'
const NOTIFY_SECRET = process.env.NOTIFY_SECRET ?? ''

/**
 * Fire-and-forget: tell the Worker that a series changed status/time.
 * Errors are logged but never fatal — reminder delivery is best-effort.
 */
async function notifyChange(seriesId, occurrenceDate, change, note = null) {
  if (isLocal()) return  // skip on --local runs
  try {
    const headers = { 'Content-Type': 'application/json' }
    if (NOTIFY_SECRET) headers['Authorization'] = `Bearer ${NOTIFY_SECRET}`
    const res = await fetch(`${NOTIFY_API}/api/notify-change`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ series_id: seriesId, occurrence_date: occurrenceDate, change, note }),
    })
    if (!res.ok) {
      console.error(`[notify-change] HTTP ${res.status}`)
    }
  } catch (e) {
    console.error(`[notify-change] fetch failed: ${e.message}`)
  }
}

const DB = 'stagebase-db'
const VALID_CHECK_STATUSES = ['confirmed', 'likely', 'unverified', 'cancelled']

/**
 * Aggregator domains that are leads, not primary evidence.
 * Keep in sync with AGGREGATOR_DOMAINS in src/lib/sources.ts.
 */
const AGGREGATOR_BLOCKLIST = new Set([
  'badslava.com',
  'openmicfinder.com',
  'openmikes.org',
])

// ── helpers ───────────────────────────────────────────────────────────────

function isLocal() { return process.argv.includes('--local') }
function dbFlag() { return isLocal() ? '--local' : '--remote' }

function getArg(argv, flag) {
  const i = argv.indexOf(flag)
  return i !== -1 && i + 1 < argv.length ? argv[i + 1] : null
}

function esc(v) {
  if (v == null) return 'NULL'
  return `'${String(v).replace(/'/g, "''")}'`
}

function nanoid8() {
  return randomUUID().replace(/-/g, '').slice(0, 8)
}

function byDay(rrule) {
  const m = (rrule ?? '').match(/BYDAY=([A-Z,]+)/)
  return m ? m[1] : ''
}

function timeToMin(t) {
  if (!t) return null
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

/** Extract bare domain (strips www./m.) from a URL string. Returns null on failure. */
function parseDomain(url) {
  if (!url) return null
  try {
    const { hostname } = new URL(url)
    return hostname.replace(/^(www\.|m\.)/, '').toLowerCase()
  } catch { return null }
}

/** Returns true if the URL's domain is in AGGREGATOR_BLOCKLIST. */
function isAggregatorUrl(url) {
  const d = parseDomain(url)
  return d != null && AGGREGATOR_BLOCKLIST.has(d)
}

/**
 * Validate a source_note string.
 * Rules: 1–200 characters; must not contain an aggregator domain name as a substring.
 * Returns null on success, or an error string on failure.
 * Logic lives in src/lib/source-note.ts (tested via vitest).
 * Duplicated here as a plain JS function to keep the CLI self-contained.
 */
function validateSourceNote(note) {
  if (note == null || note === '') return null  // empty/omitted is allowed
  const s = String(note).trim()
  if (s.length < 1) return 'source_note must not be empty if provided'
  if (s.length > 200) return `source_note exceeds 200 characters (${s.length})`
  for (const domain of AGGREGATOR_BLOCKLIST) {
    if (s.toLowerCase().includes(domain)) {
      return `source_note must not name aggregator domain "${domain}"`
    }
  }
  return null
}

/**
 * Fetch a URL and return true if the response status is 2xx.
 * Uses curl via execSync to stay synchronous.
 * Returns false on timeout, DNS failure, or non-2xx.
 * Skipped (always returns true) on --local runs.
 */
function fetchUrl2xx(url) {
  if (isLocal()) return true  // skip during --local test runs
  try {
    const code = execSync(
      `curl -s -o /dev/null -w "%{http_code}" -A "Mozilla/5.0 (compatible; stagebase-validator/1.0)" -L --max-time 10 ${JSON.stringify(url)}`,
      { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }
    ).trim()
    return String(code).startsWith('2')
  } catch {
    return false
  }
}

/** Run a SELECT query, return rows as array.
 *  Uses --command (single statement, inline) so wrangler outputs clean JSON. */
function query(sql) {
  // Collapse whitespace for the --command argument
  const oneLiner = sql.replace(/\s+/g, ' ').trim()
  try {
    const raw = execSync(
      `wrangler d1 execute ${DB} ${dbFlag()} --command ${JSON.stringify(oneLiner)} --json`,
      { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }
    )
    const parsed = JSON.parse(raw.trim())
    return parsed[0]?.results ?? []
  } catch (e) {
    throw new Error(`Query failed:\n${oneLiner.slice(0, 200)}\n${e.message}`)
  }
}

/** Run one or more SQL statements (no return value). */
function exec(sql) {
  const f = join(tmpdir(), `stagebase-w-${randomUUID()}.sql`)
  try {
    writeFileSync(f, sql)
    execSync(
      `wrangler d1 execute ${DB} ${dbFlag()} --file ${JSON.stringify(f)}`,
      { encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'] }
    )
  } finally {
    try { unlinkSync(f) } catch {}
  }
}

// ── list / series list ────────────────────────────────────────────────────
// series.status = lifecycle ('active'|'cancelled'|'pending'|'paused')
// validation_status = last listing_check.new_status, or 'unverified' if no check
// --status filters by validation_status

function cmdList(argv) {
  const statusFilter = getArg(argv, '--status')
  const checkedBefore = getArg(argv, '--checked-before')
  const dueWithinDays = getArg(argv, '--due-within-days')
  // --skip-hosted: exclude series managed by an approved host
  const skipHosted = argv.includes('--skip-hosted')
  // --needs-source: show series with source_url = '' or NULL; include lead_url column
  const needsSource = argv.includes('--needs-source')
  // --needs-note: show active series with source_note = '' or NULL
  const needsNote = argv.includes('--needs-note')

  const wheres = [`s.status != 'cancelled'`]  // hide lifecycle-cancelled by default
  if (skipHosted) {
    // Exclude series that have an approved host claim.
    // Guard with a subquery; if host_claims table doesn't exist this will error — apply only
    // after migration 0008 has been run on the target environment.
    wheres.push(`s.id NOT IN (SELECT series_id FROM host_claims WHERE status = 'approved')`)
  }
  if (needsSource) {
    // Include only series whose source_url is empty (aggregator was stripped)
    wheres.push(`(s.source_url IS NULL OR s.source_url = '')`)
  }
  if (needsNote) {
    // Include only active series with no source_note yet
    wheres.push(`s.status = 'active'`)
    wheres.push(`(s.source_note IS NULL OR s.source_note = '')`)
  }
  if (statusFilter) {
    if (statusFilter === 'unverified') {
      // 'unverified' = no check on record OR last check was 'unverified'
      wheres.push(`(lc.new_status IS NULL OR lc.new_status = 'unverified')`)
    } else {
      wheres.push(`lc.new_status = ${esc(statusFilter)}`)
    }
  }
  if (checkedBefore) {
    const ep = Math.floor(new Date(checkedBefore).getTime() / 1000)
    wheres.push(`(s.last_confirmed_at IS NULL OR s.last_confirmed_at < ${ep})`)
  }
  if (dueWithinDays) {
    const cutoff = Math.floor(Date.now() / 1000) - parseInt(dueWithinDays, 10) * 86400
    wheres.push(`(s.last_confirmed_at IS NULL OR s.last_confirmed_at < ${cutoff})`)
  }
  const where = `WHERE ${wheres.join(' AND ')}`

  const rows = query(`
    SELECT s.id, s.name, s.category, s.status AS lifecycle_status, s.rrule, s.start_time,
           s.source_url, s.lead_url, s.last_confirmed_at, s.source_note,
           COALESCE(lc.new_status, 'unverified') AS validation_status,
           v.name AS venue_name, v.address, v.city,
           lc.source_url AS last_check_url,
           lc.source_text AS last_check_text,
           lc.checked_by AS last_check_by,
           lc.checked_at AS last_check_at
    FROM series s
    JOIN venues v ON v.id = s.venue_id
    LEFT JOIN listing_checks lc
           ON lc.id = (
             SELECT id FROM listing_checks
             WHERE series_id = s.id
               AND (invalid_reason IS NULL OR invalid_reason = '')
             ORDER BY checked_at DESC LIMIT 1
           )
    ${where}
    ORDER BY COALESCE(lc.new_status, 'unverified'), v.name, s.name
  `)

  if (needsSource) {
    console.error(`[needs-source] ${rows.length} series have no primary source URL`)
  }
  if (needsNote) {
    console.error(`[needs-note] ${rows.length} active series have no source_note`)
  }
  console.log(JSON.stringify(rows, null, 2))
}

// ── propose / <file.json> ─────────────────────────────────────────────────

function cmdPropose(argv) {
  const fileArg = argv.find(a => !a.startsWith('-') && (a.endsWith('.json') || a.includes('/')))
  if (!fileArg) {
    console.error('propose requires a JSON file argument: node scripts/listings.mjs propose <file.json>')
    process.exit(1)
  }

  let input
  try { input = JSON.parse(readFileSync(fileArg, 'utf8')) } catch (e) {
    console.error(`Cannot parse ${fileArg}: ${e.message}`)
    process.exit(1)
  }

  const { venue, series } = input
  if (!venue || !series) { console.error('JSON must have "venue" and "series" keys'); process.exit(1) }
  if (!series.source_url) { console.error('series.source_url is required'); process.exit(1) }
  if (isAggregatorUrl(series.source_url)) {
    console.error(
      `series.source_url must be a primary source, not an aggregator.\n` +
      `Blocked domain: ${parseDomain(series.source_url)}\n` +
      `Use a venue website, Eventbrite page, or Facebook event URL instead.\n` +
      `Aggregators allowed only as lead_url (never submitted via propose).`
    )
    process.exit(1)
  }
  if (series.source_note != null) {
    const noteErr = validateSourceNote(series.source_note)
    if (noteErr) { console.error(`series.source_note: ${noteErr}`); process.exit(1) }
  }
  if (!series.rrule) { console.error('series.rrule is required'); process.exit(1) }

  const venueId = venue.id ?? `v_${nanoid8()}`

  // Near-duplicate check: same venue + overlapping BYDAY + start_time within 30 min
  const bd = byDay(series.rrule)
  if (bd) {
    const existing = query(
      `SELECT id, name, start_time FROM series WHERE venue_id = ${esc(venueId)} AND rrule LIKE ${esc(`%BYDAY=${bd}%`)}`
    )
    const seriesMin = timeToMin(series.start_time)
    for (const r of existing) {
      const diff = Math.abs((seriesMin ?? 0) - (timeToMin(r.start_time) ?? 0))
      if (diff < 30) {
        console.log(JSON.stringify({ duplicate: true, existing_id: r.id, existing_name: r.name }))
        return
      }
    }
  }

  const seriesId = series.id ?? `s_${nanoid8()}`
  const sql = []

  if (!venue.id) {
    sql.push(`INSERT OR IGNORE INTO venues (id, name, address, city, website, source_url, created_at, updated_at)
  VALUES (${esc(venueId)}, ${esc(venue.name)}, ${esc(venue.address ?? null)},
          ${esc(venue.city ?? 'Phoenix')}, ${esc(venue.website ?? null)},
          ${esc(series.source_url)}, unixepoch(), unixepoch());`)
  }

  sql.push(`INSERT OR IGNORE INTO series
  (id, venue_id, name, category, tags, rrule, start_time, duration_min, status,
   source_url, source_note, created_at, updated_at)
  VALUES (${esc(seriesId)}, ${esc(venueId)}, ${esc(series.name)}, ${esc(series.category)},
          ${esc(series.tags ?? '[]')}, ${esc(series.rrule)}, ${esc(series.start_time ?? null)},
          ${series.duration_min != null ? series.duration_min : 'NULL'}, 'pending',
          ${esc(series.source_url)}, ${esc(series.source_note ?? null)},
          unixepoch(), unixepoch());`)

  exec(sql.join('\n'))
  console.log(JSON.stringify({ proposed: true, series_id: seriesId, venue_id: venueId }))
}

// ── record-check / series update ─────────────────────────────────────────

function cmdRecordCheck(argv) {
  const id = getArg(argv, '--id')
  const status = getArg(argv, '--status')
  const sourceUrl = getArg(argv, '--source-url')
  const sourceText = getArg(argv, '--source-text')
  const sourceNote = getArg(argv, '--source-note')
  const checkedAt = getArg(argv, '--checked-at')
  const checkedBy = getArg(argv, '--checked-by') ?? 'stagebase-validator'

  if (!id) { console.error('--id is required'); process.exit(1) }
  if (!status || !VALID_CHECK_STATUSES.includes(status)) {
    console.error(`--status must be one of: ${VALID_CHECK_STATUSES.join(', ')}`); process.exit(1)
  }
  if (!sourceUrl) { console.error('--source-url is required'); process.exit(1) }
  if (!sourceText) { console.error('--source-text is required'); process.exit(1) }
  if (sourceNote != null) {
    const noteErr = validateSourceNote(sourceNote)
    if (noteErr) { console.error(`--source-note: ${noteErr}`); process.exit(1) }
  }

  // Guard: reject aggregator URLs — they are leads, not primary evidence.
  if (isAggregatorUrl(sourceUrl)) {
    console.error(
      `--source-url must be a primary source, not an aggregator.\n` +
      `Blocked domain: ${parseDomain(sourceUrl)}\n` +
      `Provide a venue website, Eventbrite page, or Facebook event URL.`
    )
    process.exit(1)
  }

  // Guard: source URL must be live (HTTP 2xx). Skip on --local.
  // Skip for 'unverified' and 'cancelled' — the URL documents where we looked,
  // not what proved it. An unreachable or parked domain is itself meaningful
  // evidence of non-existence or closure.
  if (status !== 'unverified' && status !== 'cancelled' && !fetchUrl2xx(sourceUrl)) {
    console.error(
      `--source-url did not return HTTP 2xx: ${sourceUrl}\n` +
      `Verify the URL loads in a browser before recording it as evidence.`
    )
    process.exit(1)
  }

  const existing = query(`SELECT id, status FROM series WHERE id = ${esc(id)}`)
  if (!existing.length) { console.error(`Series not found: ${id}`); process.exit(1) }
  const oldStatus = existing[0].status

  const checkedAtEpochSql = checkedAt
    ? String(Math.floor(new Date(checkedAt).getTime() / 1000))
    : 'unixepoch()'
  const checkId = `chk_${nanoid8()}`

  // For 'cancelled': set lifecycle status to 'cancelled' (stops event generation)
  // For 'likely'/'confirmed': update last_confirmed_at AND set series.source_url to
  //   the confirmed primary URL so the site can link to it.
  // For 'unverified': no lifecycle/confirmed change — just audit.
  // source_note: always updated when provided, regardless of status.
  const noteSet = sourceNote != null ? `, source_note = ${esc(sourceNote)}` : ''
  let seriesUpdate
  if (status === 'cancelled') {
    seriesUpdate =
      `UPDATE series SET status = 'cancelled'${noteSet}, updated_at = unixepoch() ` +
      `WHERE id = ${esc(id)};`
  } else if (['confirmed', 'likely'].includes(status)) {
    seriesUpdate =
      `UPDATE series SET last_confirmed_at = ${checkedAtEpochSql}, ` +
      `source_url = ${esc(sourceUrl)}${noteSet}, ` +
      `updated_at = unixepoch() WHERE id = ${esc(id)};`
  } else if (sourceNote != null) {
    // unverified with a note: update the note only
    seriesUpdate =
      `UPDATE series SET source_note = ${esc(sourceNote)}, updated_at = unixepoch() ` +
      `WHERE id = ${esc(id)};`
  } else {
    seriesUpdate = null  // unverified, no note: no series row change needed
  }

  // D1 via wrangler --file does not support explicit BEGIN/COMMIT transaction
  // syntax; each statement auto-commits. Run INSERT and optional UPDATE separately.
  exec(`INSERT INTO listing_checks
  (id, series_id, old_status, new_status, source_url, source_text, fetched_at, checked_by, checked_at)
  VALUES (${esc(checkId)}, ${esc(id)}, ${esc(oldStatus)}, ${esc(status)},
          ${esc(sourceUrl)}, ${esc(sourceText)}, ${esc(checkedAt ?? null)},
          ${esc(checkedBy)}, ${checkedAtEpochSql});`)
  if (seriesUpdate) {
    exec(seriesUpdate)
  }

  // Cascade event status to match the new series verdict.
  // cancelled  → mark all future events cancelled.
  // likely/confirmed → upgrade future unverified events to match (never downgrade).
  // unverified → no change (not a demotion signal for existing events).
  let eventsUpdated = 0
  if (status === 'cancelled') {
    const countRows = query(
      `SELECT COUNT(*) AS cnt FROM events WHERE series_id = ${esc(id)} AND date >= date('now')`
    )
    eventsUpdated = countRows[0]?.cnt ?? 0
    if (eventsUpdated > 0) {
      exec(
        `UPDATE events SET status = 'cancelled', updated_at = unixepoch() ` +
        `WHERE series_id = ${esc(id)} AND date >= date('now');`
      )
    }
  } else if (['confirmed', 'likely'].includes(status)) {
    const countRows = query(
      `SELECT COUNT(*) AS cnt FROM events ` +
      `WHERE series_id = ${esc(id)} AND status = 'unverified' AND date >= date('now')`
    )
    eventsUpdated = countRows[0]?.cnt ?? 0
    if (eventsUpdated > 0) {
      exec(
        `UPDATE events SET status = ${esc(status)}, updated_at = unixepoch() ` +
        `WHERE series_id = ${esc(id)} AND status = 'unverified' AND date >= date('now');`
      )
    }
  }

  console.log(JSON.stringify({
    recorded: true, check_id: checkId, series_id: id,
    old_status: oldStatus, new_status: status,
    source_url_set: ['confirmed', 'likely'].includes(status) ? sourceUrl : null,
    events_updated: eventsUpdated,
  }))

  // Notify reminder subscribers if the status changed to something worth surfacing
  if (status !== oldStatus && ['cancelled', 'unverified'].includes(status)) {
    const changeDesc = status === 'cancelled'
      ? 'This event has been cancelled'
      : 'This event status is now unverified — please check the source for the latest info'
    notifyChange(id, null, changeDesc, sourceText ?? null)
  }
}

// ── series promote ────────────────────────────────────────────────────────
// Promote a series from lifecycle 'pending' → 'active'.
// Guard: series must have at least one listing_check with
// new_status IN ('likely', 'confirmed') — prevents bypassing validation.

function cmdSeriesPromote(argv) {
  const id = getArg(argv, '--id')
  if (!id) { console.error('--id is required'); process.exit(1) }

  const existing = query(`SELECT id, name, status FROM series WHERE id = ${esc(id)}`)
  if (!existing.length) { console.error(`Series not found: ${id}`); process.exit(1) }
  const { name, status: currentStatus } = existing[0]

  if (currentStatus === 'active') {
    console.log(JSON.stringify({ promoted: false, reason: 'already active', series_id: id, name }))
    return
  }

  // Guard: at least one check with new_status IN ('likely', 'confirmed')
  const checks = query(
    `SELECT id, new_status FROM listing_checks WHERE series_id = ${esc(id)}
     AND new_status IN ('likely', 'confirmed') LIMIT 1`
  )
  if (!checks.length) {
    console.error(
      `Cannot promote ${id} (${name}): no verified check (likely or confirmed) on record.\n` +
      `Run the validator with record-check --status likely|confirmed first.`
    )
    process.exit(1)
  }

  exec(`UPDATE series SET status = 'active', updated_at = unixepoch() WHERE id = ${esc(id)};`)
  console.log(JSON.stringify({
    promoted: true, series_id: id, name,
    old_status: currentStatus, new_status: 'active',
    verified_by: checks[0].new_status,
  }))
}

// ── blocked-social-email ──────────────────────────────────────────────────

async function cmdBlockedSocialEmail(argv) {
  const inputPath = getArg(argv, '--input')
  if (!inputPath) {
    console.error('Usage: blocked-social-email --input findings.json')
    process.exit(1)
  }

  let listings
  try {
    listings = JSON.parse(readFileSync(inputPath, 'utf8'))
  } catch (e) {
    console.error(`Cannot read ${inputPath}: ${e.message}`)
    process.exit(1)
  }

  if (!Array.isArray(listings) || listings.length === 0) {
    console.log('No listings to send.')
    process.exit(0)
  }

  if (isLocal()) {
    console.log(`[dry-run] Would send email for ${listings.length} listing(s):`)
    listings.forEach(l => console.log(`  ${l.id} — ${l.name} (${l.day})`))
    process.exit(0)
  }

  const headers = { 'Content-Type': 'application/json' }
  if (NOTIFY_SECRET) headers['Authorization'] = `Bearer ${NOTIFY_SECRET}`

  let res
  try {
    res = await fetch(`${NOTIFY_API}/api/validator-email`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ listings }),
    })
  } catch (e) {
    console.error(`Request failed: ${e.message}`)
    process.exit(1)
  }

  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.ok) {
    console.error(`Error ${res.status}: ${data.error ?? 'unknown'}`)
    process.exit(1)
  }
  console.log(`OK — email sent to ${data.sentTo}`)
}

// ── main ──────────────────────────────────────────────────────────────────

const args = process.argv.slice(2).filter(a => a !== '--local')

const USAGE = 'Subcommands: list [--needs-source] [--needs-note], propose, record-check [--source-note], series list [--needs-source] [--needs-note], series update, series promote, blocked-social-email --input <file.json>'

if (args.length === 0) {
  console.error('Usage: node scripts/listings.mjs <subcommand> [...options]')
  console.error(USAGE)
  process.exit(1)
}

const sub = args[0]

if (sub === 'list') {
  cmdList(args.slice(1))
} else if (sub === 'propose') {
  cmdPropose(args.slice(1))
} else if (sub === 'record-check') {
  cmdRecordCheck(args.slice(1))
} else if (sub === 'blocked-social-email') {
  cmdBlockedSocialEmail(args.slice(1))
} else if (sub === 'series') {
  const sub2 = args[1]
  if (sub2 === 'list') cmdList(args.slice(2))
  else if (sub2 === 'update') cmdRecordCheck(args.slice(2))
  else if (sub2 === 'promote') cmdSeriesPromote(args.slice(2))
  else { console.error(`Unknown series subcommand: ${sub2}`); process.exit(1) }
} else if (sub.endsWith('.json') || sub.includes('/')) {
  // Shorthand: node scripts/listings.mjs <file.json> → propose
  cmdPropose(args)
} else {
  console.error(`Unknown subcommand: ${sub}`)
  console.error(USAGE)
  process.exit(1)
}
