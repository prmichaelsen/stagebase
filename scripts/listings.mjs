#!/usr/bin/env node
/**
 * Stagebase data script — write path for stagebase-scout and stagebase-validator.
 *
 * Subcommands:
 *   list                       List series (JSON output)
 *   list --needs-source        Series whose source_url is empty (need backfill)
 *   list --needs-note          Active series with no source_note (need backfill)
 *   propose                    Propose a new pending series from a JSON file.
 *                              Recurring: series.rrule. One-off (dated, no
 *                              recurrence): series.dates, see below.
 *   record-check               Record a validation verdict for a series
 *   series list                Alias: list
 *   series list --needs-source Alias: list --needs-source
 *   series list --needs-note   Alias: list --needs-note
 *   series update              Alias: record-check; also accepts --category,
 *                              --name, --description "<public text>" (500
 *                              chars, "" clears; warns when it names a day
 *                              the rrule does not run on, as --rrule and
 *                              --name do), --tags, --start-time, --duration-min,
 *                              --signup-time (rule_json.signupTime only; the
 *                              site shows it when it differs from start;
 *                              a weekly series with no series_schedule row
 *                              gets one. Refused with {"refused": true} and
 *                              nothing written for a series that cannot hold
 *                              one: monthly with no row, or no start time),
 *                              --hosts "A, B" (public host names, shown on
 *                              the event page; "" clears), --rrule
 *                              (field-only when no --status provided).
 *                              --rrule takes FREQ=WEEKLY[;INTERVAL=n];BYDAY=..,
 *                              rewrites series_schedule.rule_json, deletes (or
 *                              cancels, if referenced) future generator events
 *                              the new rule drops, and inserts the dates it
 *                              adds within 90 days. --start-time and
 *                              --duration-min also recompute events.end_time.
 *                              --seasonal-start "6,7,8,9=19:00" gives the
 *                              months listed their own start time (";"
 *                              between rules, "" clears); --start-time stays
 *                              the time for the other months. Refused for a
 *                              series with no rrule.
 *                              --dates 2027-01-10,2027-01-17 replaces the
 *                              date list of a one-off listing, so give every
 *                              date that should stay. Start and sign-up times
 *                              are kept. When the listing is active, added
 *                              dates within 90 days get event rows at the
 *                              status of the latest valid check. Future rows
 *                              for dropped dates are deleted (or cancelled,
 *                              if referenced); rows for past dates stay.
 *                              Refused with nothing written for a series
 *                              with an rrule or no stored date list, and for
 *                              a past date that is not already stored.
 *   series promote             Promote a verified series from pending → active
 *   series skip-date           Cancel ONE date of a recurring series (venue
 *                              closed that night): --id --date YYYY-MM-DD
 *                              --note "<public sentence>" [--source-url <u>
 *                              --browser-verified] [--checked-by <name>].
 *                              Writes an occurrence_exceptions 'skipped' row
 *                              with the note (the same row a host's skip
 *                              writes). The event is not cancelled: feeds
 *                              hide the date, the series page lists it as
 *                              "skipped · <note>", and the cron never
 *                              regenerates it. Reminder subscribers are
 *                              notified. The rest of the series is
 *                              untouched. Past dates are refused.
 *   series unskip-date         Undo a skip: --id --date.
 *   venue update               Set a venue's street address: --id <venue id>
 *                              --address "<street, City, AZ zip>". The
 *                              address is geocoded (skipped on --local); or
 *                              pass --lat and --lng. When there are no
 *                              coordinates for a changed address, the old
 *                              ones are cleared and the output warns.
 *                              `list` gives each series' venue_id.
 *   drift-check [--fix]        Find (and optionally fix) future events whose
 *                              copied fields disagree with their series;
 *                              also reports rrule vs series_schedule
 *                              mismatches and weekday-orphan events
 *                              (report only, never fixed)
 *   <file.json>                Shorthand for propose <file.json>
 *
 * Global flags: --local   use local D1 (also skips the 2xx URL fetch)
 *
 * Environment:
 *   NOTIFY_SECRET   required to notify reminder subscribers. record-check
 *     and series skip-date POST to /api/notify-change, which refuses a
 *     request without it. Pass it without printing it:
 *       reflect secret exec CLOUDFLARE_API_TOKEN=cloudflare.api_token \
 *         CLOUDFLARE_ACCOUNT_ID=cloudflare.account_id \
 *         NOTIFY_SECRET=stagebase-notify.secret -- node scripts/listings.mjs ...
 *     Without it the write still happens, nothing is sent, and the output's
 *     "notice" field says {"sent": false, "reason": "NOTIFY_SECRET is not set"}.
 *
 * When record-check notifies subscribers:
 *   Only when the verdict changes to cancelled or unverified, comparing the
 *   new verdict with the series' previous check (no check counts as
 *   unverified). unverified after unverified sends nothing. The message
 *   carries --source-note when one is given, and never --source-text.
 *   The output's "notice" field reports what happened.
 *
 * record-check / series update guards:
 *   · --source-url must be a primary source (venue site, Eventbrite, Facebook
 *     event) — aggregator domains (badslava.com, openmicfinder.com, etc.) are
 *     rejected.
 *   · --source-url must return HTTP 2xx (verified via curl). Skipped on --local,
 *     and skipped with --browser-verified: the checker loaded the page in a
 *     headless browser (Cloudflare-protected venue sites 403 curl). The check
 *     row stores browser_verified = 1.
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
 * propose, new venue: with no venue.id the venue is created and its address
 *   is geocoded (skipped on --local). The output's "venue_coords" holds the
 *   coordinates and "matched", the address they belong to: check it is the
 *   right place. With no address or no match, the listing is still saved and
 *   "warning" gives the `venue update` command that fixes it.
 *
 * propose, one-off form: for an event with no stated recurrence, leave out
 *   series.rrule and give series.dates, an array of YYYY-MM-DD dates
 *   (series.date, one string, also works), with series.start_time:
 *     { "venue": { "id": "v_0d618b37" },
 *       "series": { "name": "Poetry Open Mic", "category": "poetry_mic",
 *                   "dates": ["2027-01-14"], "start_time": "18:00",
 *                   "duration_min": 120, "source_url": "https://..." } }
 *   The series row has rrule NULL; the dates are stored in series_schedule
 *   as a 'oneoff' rule. Only those dates are ever generated. Past dates are
 *   refused, and so is a candidate with both rrule and dates, or neither.
 *   Another one-off at the venue on the same date within 30 minutes returns
 *   {duplicate: true, existing_id, existing_name}. A recurring series at the
 *   venue that also lands on the date is reported as a warning
 *   (overlaps_recurring), not refused. `list` shows a one-off's dates in
 *   "dates" (null for a recurring series). `series promote` inserts the
 *   one-off's event rows at once. To change the dates later, use
 *   `series update --dates`.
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
 *   node scripts/listings.mjs series update --id s_foo \
 *     --dates 2027-01-10,2027-01-17,2027-01-24
 *   node scripts/listings.mjs series promote --id s_81aa4270
 */

import { execSync } from 'node:child_process'
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { byDayOverlaps, parseByDayTokens } from './lib/byday.mjs'
import { scheduleMismatches, weekdayOrphans, todayPhoenix } from './lib/schedule-drift.mjs'
import { urlGuardApplies } from './lib/schedule-change.mjs'
import { seasonalStartSql } from '../src/lib/seasonal.mjs'
import {
  validateFields, fieldRefusal, applyFieldChanges as applyFieldChangesDb,
} from './lib/field-changes.mjs'
import { skipDate, unskipDate } from './lib/skip-date.mjs'
import { verdictNotice, sendNotifyChange } from './lib/notify.mjs'
import { validateDescription } from './lib/description.mjs'
import { geocodeAddress } from './lib/geocode.mjs'
import { newVenueCoords, parseVenueUpdate, updateVenue } from './lib/venue-update.mjs'
import { alignSeriesEvents, alignAllSeriesEvents } from './lib/series-status.mjs'
import {
  parseOneoffDates, oneoffRuleJson, oneoffDatesOf, checkOneoffAgainstVenue, insertOneoffEvents,
} from './lib/oneoff.mjs'

const NOTIFY_API = process.env.STAGEBASE_API_URL ?? 'https://stagebase.app'
const NOTIFY_SECRET = process.env.NOTIFY_SECRET ?? ''

/**
 * Tell the Worker that a series changed, so it emails or texts the
 * listing's reminder subscribers. `note` is public text: pass a
 * --source-note or a skip note, never the internal --source-text.
 * The endpoint requires NOTIFY_SECRET; without it nothing is sent and the
 * returned object says so. Never throws (see scripts/lib/notify.mjs).
 */
function notifyChange(seriesId, occurrenceDate, change, note = null) {
  return sendNotifyChange({
    apiUrl: NOTIFY_API,
    secret: NOTIFY_SECRET,
    local: isLocal(),
    payload: { series_id: seriesId, occurrence_date: occurrenceDate, change, note },
  })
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
/** --local makes no lookups, unless a test supplies a stub geocoder. */
function geocoder() {
  return isLocal() && !process.env.STAGEBASE_GEOCODER_URL ? null : geocodeAddress
}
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
      `curl -s -o /dev/null -w "%{http_code}" -L --max-time 10 ${JSON.stringify(url)}`,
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
           v.id AS venue_id, v.name AS venue_name, v.address, v.city,
           lc.source_url AS last_check_url,
           lc.source_text AS last_check_text,
           lc.checked_by AS last_check_by,
           lc.checked_at AS last_check_at,
           ss.rule_json AS schedule_rule_json
    FROM series s
    JOIN venues v ON v.id = s.venue_id
    LEFT JOIN series_schedule ss ON ss.series_id = s.id
    LEFT JOIN listing_checks lc
           ON lc.id = (
             SELECT id FROM listing_checks
             WHERE series_id = s.id
               AND (invalid_reason IS NULL OR invalid_reason = '')
             ORDER BY checked_at DESC, rowid DESC LIMIT 1
           )
    ${where}
    ORDER BY COALESCE(lc.new_status, 'unverified'), v.name, s.name
  `)

  // dates: a one-off's dates, from its schedule row; for a one-off entered
  // by hand (no rrule, no schedule row) the dates of its events. null for a
  // recurring series. The raw rule_json is not printed.
  const handMade = rows.filter(r => !r.rrule && !oneoffDatesOf(r.schedule_rule_json)).map(r => r.id)
  const eventDates = new Map()
  if (handMade.length) {
    for (const e of query(
      `SELECT series_id, date FROM events WHERE series_id IN (${handMade.map(esc).join(', ')}) ORDER BY date`
    )) eventDates.set(e.series_id, [...(eventDates.get(e.series_id) ?? []), e.date])
  }
  for (const r of rows) {
    r.dates = oneoffDatesOf(r.schedule_rule_json) ?? (r.rrule ? null : eventDates.get(r.id) ?? [])
    delete r.schedule_rule_json
  }

  if (needsSource) {
    console.error(`[needs-source] ${rows.length} series have no primary source URL`)
  }
  if (needsNote) {
    console.error(`[needs-note] ${rows.length} active series have no source_note`)
  }
  console.log(JSON.stringify(rows, null, 2))
}

// ── propose / <file.json> ─────────────────────────────────────────────────

async function cmdPropose(argv) {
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
  // A listing is recurring (series.rrule) or a one-off (series.dates), never both.
  const oneoff = parseOneoffDates(series, todayPhoenix())
  if (series.rrule && oneoff) {
    console.error(
      'Give series.rrule (a recurring listing) or series.dates (a one-off listing), not both.')
    process.exit(1)
  }
  if (!series.rrule && !oneoff) {
    console.error(
      'A listing needs a schedule. Give one of:\n' +
      '  series.rrule   for a recurring listing, e.g. "FREQ=WEEKLY;BYDAY=TU"\n' +
      '  series.dates   for a one-off listing, e.g. ["2027-01-14"] (with series.start_time)')
    process.exit(1)
  }
  if (oneoff?.error) { console.error(oneoff.error); process.exit(1) }

  const venueId = venue.id ?? `v_${nanoid8()}`

  // One-off duplicate check: same venue, same date, start within 30 min of
  // another one-off. A recurring series whose rule lands on the date is
  // reported as a warning, not refused: its rule may be an unevidenced guess.
  let overlaps = []
  if (oneoff) {
    const found = checkOneoffAgainstVenue(
      { query, esc }, { venueId, dates: oneoff.dates, startTime: series.start_time })
    if (found.duplicate) {
      console.log(JSON.stringify({ duplicate: true, ...found.duplicate }))
      return
    }
    overlaps = found.overlaps
  }

  // Near-duplicate check: same venue + overlapping BYDAY + start_time within 30 min.
  // Overlap understands monthly ordinals (2TH,4TH); see scripts/lib/byday.mjs.
  if (parseByDayTokens(series.rrule).length > 0) {
    const existing = query(
      `SELECT id, name, start_time, rrule FROM series WHERE venue_id = ${esc(venueId)} AND rrule IS NOT NULL`
    )
    const seriesMin = timeToMin(series.start_time)
    for (const r of existing) {
      if (!byDayOverlaps(series.rrule, r.rrule)) continue
      const diff = Math.abs((seriesMin ?? 0) - (timeToMin(r.start_time) ?? 0))
      if (diff < 30) {
        console.log(JSON.stringify({ duplicate: true, existing_id: r.id, existing_name: r.name }))
        return
      }
    }
  }

  const seriesId = series.id ?? `s_${nanoid8()}`
  const sql = []
  let coords = null
  let venueWarning = null

  if (!venue.id) {
    const city = venue.city ?? 'Phoenix'
    ;({ coords, warning: venueWarning } = await newVenueCoords(
      { geocode: geocoder() }, { id: venueId, address: venue.address, city }))
    sql.push(`INSERT OR IGNORE INTO venues (id, name, address, city, lat, lng, website, source_url, created_at, updated_at)
  VALUES (${esc(venueId)}, ${esc(venue.name)}, ${esc(venue.address ?? null)},
          ${esc(city)}, ${coords?.lat ?? 'NULL'}, ${coords?.lng ?? 'NULL'}, ${esc(venue.website ?? null)},
          ${esc(series.source_url)}, unixepoch(), unixepoch());`)
  }

  sql.push(`INSERT OR IGNORE INTO series
  (id, venue_id, name, category, tags, rrule, start_time, duration_min, status,
   source_url, source_note, created_at, updated_at)
  VALUES (${esc(seriesId)}, ${esc(venueId)}, ${esc(series.name)}, ${esc(series.category)},
          ${esc(series.tags ?? '[]')}, ${esc(series.rrule ?? null)}, ${esc(series.start_time ?? null)},
          ${series.duration_min != null ? series.duration_min : 'NULL'}, 'pending',
          ${esc(series.source_url)}, ${esc(series.source_note ?? null)},
          unixepoch(), unixepoch());`)

  if (oneoff) {
    // The dates live in series_schedule as a 'oneoff' ScheduleRule. Once the
    // series is active the nightly cron expands exactly these dates.
    sql.push(`INSERT OR IGNORE INTO series_schedule (series_id, rule_json)
  VALUES (${esc(seriesId)}, ${esc(oneoffRuleJson(oneoff.dates, series.start_time, series.signup_time ?? series.start_time))});`)
  }

  exec(sql.join('\n'))
  console.log(JSON.stringify({
    proposed: true, series_id: seriesId, venue_id: venueId,
    ...(coords && { venue_coords: coords }),
    ...(venueWarning && { warning: venueWarning }),
    ...(oneoff && { kind: 'oneoff', dates: oneoff.dates }),
    ...(overlaps.length && {
      warning: 'A recurring series at this venue also lands on a proposed date. ' +
        'If both become active the date is listed twice.',
      overlaps_recurring: overlaps,
    }),
  }))
}

// ── record-check / series update ─────────────────────────────────────────

async function cmdRecordCheck(argv) {
  const id = getArg(argv, '--id')
  const status = getArg(argv, '--status')
  const sourceUrl = getArg(argv, '--source-url')
  const sourceText = getArg(argv, '--source-text')
  const sourceNote = getArg(argv, '--source-note')
  const checkedAt = getArg(argv, '--checked-at')
  const checkedBy = getArg(argv, '--checked-by') ?? 'stagebase-validator'
  // --browser-verified: the checker loaded --source-url in a browser; skip
  // the curl 2xx guard (Cloudflare-protected venue sites 403 curl).
  const browserVerified = argv.includes('--browser-verified')
  // Field flags — usable without --status (field-only update path)
  const fields = {
    category: getArg(argv, '--category'),
    name: getArg(argv, '--name'),
    description: getArg(argv, '--description'),
    tags: getArg(argv, '--tags'),
    start_time: getArg(argv, '--start-time'),
    seasonal_start: getArg(argv, '--seasonal-start'),
    signup_time: getArg(argv, '--signup-time'),
    hosts: getArg(argv, '--hosts'),
    duration_min: getArg(argv, '--duration-min'),
    rrule: getArg(argv, '--rrule'),
    dates: getArg(argv, '--dates'),
  }
  const hasFieldChanges = Object.values(fields).some(v => v != null)

  if (!id) { console.error('--id is required'); process.exit(1) }
  const fieldErr = validateFields(fields)
    ?? validateDescription(fields.description, AGGREGATOR_BLOCKLIST)
  if (fieldErr) { console.error(fieldErr); process.exit(1) }
  // A flag this series cannot take is refused here, before any write.
  const refusal = hasFieldChanges ? fieldRefusal({ query, esc }, id, fields) : null
  if (refusal) {
    console.log(JSON.stringify({ refused: true, written: false, series_id: id, error: refusal }))
    console.error(refusal)
    process.exit(1)
  }

  // ── Field-only update path ─────────────────────────────────────────────
  // When field flags are given without --status, update series fields and
  // cascade to all future events. No listing_checks entry — this is a
  // factual correction, not a verdict.
  if (!status && hasFieldChanges) {
    const existing = query(`SELECT id FROM series WHERE id = ${esc(id)}`)
    if (!existing.length) { console.error(`Series not found: ${id}`); process.exit(1) }
    const result = applyFieldChanges(id, fields)
    console.log(JSON.stringify({ updated: true, series_id: id, fields, ...result }))
    return
  }

  // ── Status-recording path ──────────────────────────────────────────────
  if (!status || !VALID_CHECK_STATUSES.includes(status)) {
    console.error(`--status must be one of: ${VALID_CHECK_STATUSES.join(', ')}`)
    if (!hasFieldChanges) {
      console.error('Or provide --category/--name/--description/--tags/--start-time/--seasonal-start/--signup-time/--hosts/--duration-min/--rrule/--dates to update fields without recording a check.')
    }
    process.exit(1)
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
  // --browser-verified skips it: the checker loaded the page in a browser.
  if (urlGuardApplies(status, browserVerified) && !fetchUrl2xx(sourceUrl)) {
    console.error(
      `--source-url did not return HTTP 2xx: ${sourceUrl}\n` +
      `If the page loads in a browser (sites behind Cloudflare often 403 curl),\n` +
      `load it in a headless browser and re-run with --browser-verified.`
    )
    process.exit(1)
  }

  const existing = query(`SELECT id, status FROM series WHERE id = ${esc(id)}`)
  if (!existing.length) { console.error(`Series not found: ${id}`); process.exit(1) }
  // Two different vocabularies, kept in separately named variables:
  //   lifecycleStatus  series.status ('active' | 'pending' | 'cancelled' | 'paused')
  //   previousVerdict  the last valid check's new_status ('confirmed' |
  //                    'likely' | 'unverified' | 'cancelled'), or null
  // Read the previous verdict BEFORE this check is inserted.
  const lifecycleStatus = existing[0].status
  const oldStatus = lifecycleStatus  // listing_checks.old_status has always held this
  const lastCheck = query(
    `SELECT new_status FROM listing_checks WHERE series_id = ${esc(id)} ` +
    `AND (invalid_reason IS NULL OR invalid_reason = '') ` +
    `ORDER BY checked_at DESC, rowid DESC LIMIT 1`
  )
  const previousVerdict = lastCheck[0]?.new_status ?? null

  const checkedAtEpochSql = checkedAt
    ? String(Math.floor(new Date(checkedAt).getTime() / 1000))
    : 'unixepoch()'
  const checkId = `chk_${nanoid8()}`

  // For 'cancelled': set lifecycle status to 'cancelled' (stops event generation)
  // For 'likely'/'confirmed': update last_confirmed_at AND set series.source_url to
  //   the confirmed primary URL so the site can link to it.
  // For 'unverified': no lifecycle/confirmed change (events are lowered below).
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
  (id, series_id, old_status, new_status, source_url, source_text, fetched_at, checked_by, checked_at,
   browser_verified)
  VALUES (${esc(checkId)}, ${esc(id)}, ${esc(oldStatus)}, ${esc(status)},
          ${esc(sourceUrl)}, ${esc(sourceText)}, ${esc(checkedAt ?? null)},
          ${esc(checkedBy)}, ${checkedAtEpochSql}, ${browserVerified ? 1 : 0});`)
  if (seriesUpdate) {
    exec(seriesUpdate)
  }

  // Cascade event status to match the new series verdict.
  // cancelled → mark all future events cancelled.
  // anything else → future generator/crawler events take the status of the
  // latest valid check (lowered or raised). A likely/confirmed check also
  // raises unverified events from other sources; it never lowers those.
  const today = todayPhoenix()
  let eventsUpdated = 0
  if (status === 'cancelled') {
    const countRows = query(
      `SELECT COUNT(*) AS cnt FROM events WHERE series_id = ${esc(id)} AND date >= ${esc(today)}`
    )
    eventsUpdated = countRows[0]?.cnt ?? 0
    if (eventsUpdated > 0) {
      exec(
        `UPDATE events SET status = 'cancelled', updated_at = unixepoch() ` +
        `WHERE series_id = ${esc(id)} AND date >= ${esc(today)};`
      )
    }
  } else {
    const aligned = alignSeriesEvents({ query, exec, esc }, id, today)
    eventsUpdated = aligned.upgraded + aligned.downgraded
    if (aligned.status !== 'unverified') {
      const others =
        `series_id = ${esc(id)} AND status = 'unverified' AND date >= ${esc(today)} ` +
        `AND source NOT IN ('generator', 'crawler')`
      const count = query(`SELECT COUNT(*) AS cnt FROM events WHERE ${others}`)[0]?.cnt ?? 0
      if (count > 0) {
        exec(`UPDATE events SET status = ${esc(aligned.status)}, updated_at = unixepoch() WHERE ${others};`)
        eventsUpdated += count
      }
    }
  }

  // Field changes alongside a status check run after the status cascade,
  // so series, schedule and events end in sync.
  const fieldResult = hasFieldChanges ? applyFieldChanges(id, fields) : null

  // Notify reminder subscribers only when the verdict really changed to
  // cancelled or unverified (previous verdict against new verdict). A
  // re-record of the same verdict is an audit write and tells nobody.
  // The note is the public --source-note; --source-text is internal
  // evidence and is never sent.
  const notice = verdictNotice({ previousVerdict, newVerdict: status, sourceNote })
  const noticeResult = notice
    ? await notifyChange(id, null, notice.change, notice.note)
    : { sent: false, reason: 'verdict did not change to cancelled or unverified' }

  console.log(JSON.stringify({
    recorded: true, check_id: checkId, series_id: id,
    old_status: oldStatus, new_status: status,
    previous_verdict: previousVerdict ?? 'unverified',
    source_url_set: ['confirmed', 'likely'].includes(status) ? sourceUrl : null,
    browser_verified: browserVerified,
    events_updated: eventsUpdated,
    ...(fieldResult && { fields_updated: { ...fields, ...fieldResult } }),
    notice: noticeResult,
  }))
}

function applyFieldChanges(id, fields) {
  const result = applyFieldChangesDb({ query, exec, esc }, id, fields)
  for (const w of result.warnings ?? []) console.error(`warning: ${w}`)
  return result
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
     AND new_status IN ('likely', 'confirmed')
     AND (invalid_reason IS NULL OR invalid_reason = '') LIMIT 1`
  )
  if (!checks.length) {
    console.error(
      `Cannot promote ${id} (${name}): no verified check (likely or confirmed) on record.\n` +
      `Run the validator with record-check --status likely|confirmed first.`
    )
    process.exit(1)
  }

  exec(`UPDATE series SET status = 'active', updated_at = unixepoch() WHERE id = ${esc(id)};`)
  // A one-off gets its event rows now (only the dates in its schedule), so
  // the site shows it before the nightly cron runs. null for a recurring series.
  const oneoffInserted = insertOneoffEvents({ query, exec, esc }, id, todayPhoenix())
  console.log(JSON.stringify({
    promoted: true, series_id: id, name,
    old_status: currentStatus, new_status: 'active',
    verified_by: checks[0].new_status,
    ...(oneoffInserted && { kind: 'oneoff', events_inserted: oneoffInserted }),
  }))
}

// ── series skip-date / unskip-date ────────────────────────────────────────
// Cancel one date of a recurring series. See scripts/lib/skip-date.mjs.
// --source-url is optional; when given it is held to the same guards as
// record-check (primary source, HTTP 2xx unless --browser-verified).

async function cmdSkipDate(argv) {
  const id = getArg(argv, '--id')
  const date = getArg(argv, '--date')
  const note = getArg(argv, '--note')
  const sourceUrl = getArg(argv, '--source-url')
  const checkedBy = getArg(argv, '--checked-by') ?? 'stagebase-validator'
  if (!id) { console.error('--id is required'); process.exit(1) }
  if (sourceUrl) {
    if (isAggregatorUrl(sourceUrl)) {
      console.error(`--source-url must be a primary source, not an aggregator (${parseDomain(sourceUrl)}).`)
      process.exit(1)
    }
    if (urlGuardApplies('confirmed', argv.includes('--browser-verified')) && !fetchUrl2xx(sourceUrl)) {
      console.error(`--source-url did not return HTTP 2xx: ${sourceUrl}\nIf it loads in a browser, re-run with --browser-verified.`)
      process.exit(1)
    }
  }
  let result
  try {
    result = skipDate({ query, exec, esc }, { id, date, note, createdBy: checkedBy, today: todayPhoenix() })
  } catch (e) { console.error(e.message); process.exit(1) }
  if (sourceUrl) result.source_url = sourceUrl
  result.notice = await notifyChange(id, date, 'skipped', note)
  console.log(JSON.stringify(result))
}

function cmdUnskipDate(argv) {
  const id = getArg(argv, '--id')
  if (!id) { console.error('--id is required'); process.exit(1) }
  try {
    console.log(JSON.stringify(unskipDate({ query, exec, esc }, { id, date: getArg(argv, '--date') })))
  } catch (e) { console.error(e.message); process.exit(1) }
}

// ── drift-check ───────────────────────────────────────────────────────────
// Three report-only checks on future events, plus an optional field fix:
//   events              future events whose copied fields (name, category,
//                       tags, start_time) disagree with their series.
//   schedule_mismatches series whose series.rrule disagrees with
//                       series_schedule.rule_json (the cron uses rule_json).
//   weekday_orphans     future events whose date doesn't fit their series'
//                       BYDAY (wrong weekday, or not the nth weekday).
// "Future" means today in Phoenix time or later.
// --fix: update field-drifting events to match their series in one pass.
//        It never touches schedule mismatches or weekday orphans.
// --local: run against local D1 (same semantics as other subcommands).

function cmdDriftCheck(argv) {
  const fix = argv.includes('--fix')
  const today = todayPhoenix()

  const rows = query(`
    SELECT e.id      AS event_id,
           e.series_id,
           e.date,
           e.name       AS e_name,    s.name       AS s_name,
           e.category   AS e_cat,     s.category   AS s_cat,
           e.tags       AS e_tags,    s.tags       AS s_tags,
           COALESCE(e.start_time, '') AS e_start,
           COALESCE(${seasonalStartSql('e.date', 's')}, '') AS s_start
    FROM events e
    JOIN series s ON s.id = e.series_id
    WHERE e.date >= ${esc(today)}
      AND s.status != 'cancelled'
      AND (
            e.name     != s.name
         OR e.category != s.category
         OR e.tags     != s.tags
         OR COALESCE(e.start_time, '') != COALESCE(${seasonalStartSql('e.date', 's')}, '')
      )
    ORDER BY e.series_id, e.date
  `)

  const result = rows.map(r => {
    const fields = []
    if (r.e_name  !== r.s_name)  fields.push({ field: 'name',       event: r.e_name,  series: r.s_name  })
    if (r.e_cat   !== r.s_cat)   fields.push({ field: 'category',   event: r.e_cat,   series: r.s_cat   })
    if (r.e_tags  !== r.s_tags)  fields.push({ field: 'tags',       event: r.e_tags,  series: r.s_tags  })
    if (r.e_start !== r.s_start) fields.push({ field: 'start_time', event: r.e_start, series: r.s_start })
    return { event_id: r.event_id, series_id: r.series_id, date: r.date, drift: fields }
  })

  const mismatches = scheduleMismatches(query(`
    SELECT s.id AS series_id, s.rrule, ss.rule_json
    FROM series s
    JOIN series_schedule ss ON ss.series_id = s.id
    WHERE s.status != 'cancelled'
    ORDER BY s.id
  `))

  const orphans = weekdayOrphans(query(`
    SELECT e.id AS event_id, e.series_id, s.rrule, e.date, e.status, e.source
    FROM events e
    JOIN series s ON s.id = e.series_id
    WHERE e.date >= ${esc(today)}
      AND s.status != 'cancelled'
      AND s.rrule LIKE '%BYDAY=%'
    ORDER BY e.series_id, e.date
  `))

  console.log(JSON.stringify({
    drift: result.length > 0, count: result.length, events: result,
    schedule_mismatches: mismatches,
    weekday_orphans: orphans,
  }))

  if (fix && rows.length > 0) {
    const seriesIds = [...new Set(rows.map(r => r.series_id))]
    for (const sid of seriesIds) {
      exec(
        `UPDATE events ` +
        `SET name       = (SELECT name       FROM series WHERE id = ${esc(sid)}), ` +
        `    category   = (SELECT category   FROM series WHERE id = ${esc(sid)}), ` +
        `    tags       = (SELECT tags       FROM series WHERE id = ${esc(sid)}), ` +
        `    start_time = (SELECT ${seasonalStartSql('events.date', 's')} FROM series s WHERE s.id = ${esc(sid)}), ` +
        `    updated_at = unixepoch() ` +
        `WHERE series_id = ${esc(sid)} AND date >= ${esc(today)};`
      )
    }
    console.error(`[drift-check --fix] Fixed ${result.length} events across ${seriesIds.length} series`)
  }
}

// ── reapply-verdicts ──────────────────────────────────────────────────────
// Set every series' future generator/crawler events to the status of its
// latest valid check, lowered or raised: the same rule the nightly cron and
// record-check use (src/lib/verdict-rule.mjs). --force is accepted and does
// nothing.
//
// Output: { series_checked, events_upgraded, events_downgraded }

function cmdReapplyVerdicts() {
  console.log(JSON.stringify(alignAllSeriesEvents({ query, exec, esc }, todayPhoenix())))
}

// ── venue update ──────────────────────────────────────────────────────────

async function cmdVenueUpdate(argv) {
  const { fields, error } = parseVenueUpdate({
    id: getArg(argv, '--id'),
    address: getArg(argv, '--address'),
    lat: getArg(argv, '--lat'),
    lng: getArg(argv, '--lng'),
  })
  const out = error
    ? { error }
    : await updateVenue({ query, exec, esc, geocode: geocoder() }, fields)
  if (out.error) { console.error(out.error); process.exit(1) }
  console.log(JSON.stringify(out))
}

// ── main ──────────────────────────────────────────────────────────────────

const args = process.argv.slice(2).filter(a => a !== '--local')

const USAGE = [
  'Subcommands:',
  '  list [--needs-source] [--needs-note]',
  '  propose <file.json>          series.rrule (recurring) or series.dates ["YYYY-MM-DD"] (one-off)',
  '  record-check --id <id> --status <s> --source-url <u> --source-text <t> [--browser-verified]',
  '  series list [--needs-source] [--needs-note]',
  '  series update --id <id> --status <s> --source-url <u> --source-text <t>',
  '                [--category <cat>] [--name <n>] [--description <text>] [--tags <json>] [--start-time <HH:MM>]',
  '                [--signup-time <HH:MM>] [--hosts "Name, Name"]',
  '                [--seasonal-start "6,7,8,9=19:00"]',
  '                [--duration-min <n>] [--rrule FREQ=WEEKLY;BYDAY=SU] [--browser-verified]',
  '  series update --id <id> --category <cat>  # field-only, no status check required',
  '  series update --id <id> --dates 2027-01-10,2027-01-17',
  '                # one-off listing: replaces its date list, so give every date to keep',
  '  series promote --id <id>',
  '  series skip-date --id <id> --date YYYY-MM-DD --note "<public sentence>"',
  '                   [--source-url <u> [--browser-verified]] [--checked-by <name>]',
  '  series unskip-date --id <id> --date YYYY-MM-DD',
  '  venue update --id <venue id> --address "<street, City, AZ zip>" [--lat <n> --lng <n>]',
  '  drift-check [--fix]',
  '  reapply-verdicts [--force]',
].join('\n')

if (args.includes('--help')) {
  console.log(USAGE)
  process.exit(0)
}

if (args.length === 0) {
  console.error('Usage: node scripts/listings.mjs <subcommand> [...options]')
  console.error(USAGE)
  process.exit(1)
}

const sub = args[0]

if (sub === 'list') {
  cmdList(args.slice(1))
} else if (sub === 'propose') {
  await cmdPropose(args.slice(1))
} else if (sub === 'record-check') {
  await cmdRecordCheck(args.slice(1))
} else if (sub === 'drift-check') {
  cmdDriftCheck(args.slice(1))
} else if (sub === 'reapply-verdicts') {
  cmdReapplyVerdicts(args.slice(1))
} else if (sub === 'venue') {
  if (args[1] === 'update') await cmdVenueUpdate(args.slice(2))
  else { console.error(`Unknown venue subcommand: ${args[1]}`); process.exit(1) }
} else if (sub === 'series') {
  const sub2 = args[1]
  if (sub2 === 'list') cmdList(args.slice(2))
  else if (sub2 === 'update') await cmdRecordCheck(args.slice(2))
  else if (sub2 === 'promote') cmdSeriesPromote(args.slice(2))
  else if (sub2 === 'skip-date') await cmdSkipDate(args.slice(2))
  else if (sub2 === 'unskip-date') cmdUnskipDate(args.slice(2))
  else { console.error(`Unknown series subcommand: ${sub2}`); process.exit(1) }
} else if (sub.endsWith('.json') || sub.includes('/')) {
  // Shorthand: node scripts/listings.mjs <file.json> → propose
  await cmdPropose(args)
} else {
  console.error(`Unknown subcommand: ${sub}`)
  console.error(USAGE)
  process.exit(1)
}
