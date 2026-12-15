#!/usr/bin/env node
/**
 * Stagebase venue geocoder — backfill lat/lng for venues that have an
 * address but no coordinates.
 *
 * Uses Nominatim (OpenStreetMap) with a 1 req/s rate limit per the
 * Nominatim Usage Policy: https://operations.osmfoundation.org/policies/nominatim/
 *
 * Usage:
 *   node scripts/geocode-venues.mjs            Dry run — print results only
 *   node scripts/geocode-venues.mjs --write    Write coordinates to D1 (remote)
 *   node scripts/geocode-venues.mjs --local    Use local D1 (--write also works)
 *   node scripts/geocode-venues.mjs --id v_foo  Only geocode specific venue
 *
 * Skips:
 *   - Venues with no address (address IS NULL or 'None')
 *   - Venues that already have lat/lng (use --force to re-geocode)
 *   - 'Test Venue' (id contains 'Test' or name contains 'Test Venue')
 *
 * Output: one line per venue — id, name, status (found/not_found/skip/error),
 * and lat/lng if found.
 */

import { execSync } from 'node:child_process'
import { tmpdir, homedir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { writeFileSync, unlinkSync, readFileSync, existsSync } from 'node:fs'

const args = process.argv.slice(2)
const DRY_RUN = !args.includes('--write')
const LOCAL = args.includes('--local')
const FORCE = args.includes('--force')
const ONLY_ID = args.find(a => a.startsWith('--id='))?.slice(5)
      ?? (args.indexOf('--id') >= 0 ? args[args.indexOf('--id') + 1] : null)

// ─── Auto-load Cloudflare credentials if not set ─────────────────────────────
// Follows lesson.wrangler-noninteractive-global-api-key~270792a8:
// In non-interactive sessions CLOUDFLARE_API_TOKEN must be set explicitly.
// Try agent/secrets/ first, then fall back to global API key.
function loadSecretFile(name) {
  const p = join(homedir(), '.acp/projects/reflection/agent/secrets', name)
  if (existsSync(p)) return readFileSync(p, 'utf8').trim()
  // also try via reflection symlink
  const p2 = '/mnt/ext/reflection/agent/secrets/' + name
  if (existsSync(p2)) return readFileSync(p2, 'utf8').trim()
  return null
}

if (!process.env.CLOUDFLARE_API_TOKEN && !LOCAL) {
  const token = loadSecretFile('cloudflare.api_token')
  const accountId = loadSecretFile('cloudflare.account_id')
  if (token) process.env.CLOUDFLARE_API_TOKEN = token
  if (accountId) process.env.CLOUDFLARE_ACCOUNT_ID = accountId
}

const NOMINATIM = 'https://nominatim.openstreetmap.org/search'
const UA = 'Stagebase/1.0 venue-geocoder (stagebase.app)'
const DELAY_MS = 1100 // slightly over 1s to stay under rate limit

// ─── D1 helpers ──────────────────────────────────────────────────────────────

const DB = 'stagebase-db'
const DB_FLAG = LOCAL ? '--local' : '--remote'

/** SELECT — returns array of row objects. */
function query(sql) {
  const oneLiner = sql.replace(/\s+/g, ' ').trim()
  try {
    const out = execSync(
      `wrangler d1 execute ${DB} ${DB_FLAG} --command ${JSON.stringify(oneLiner)} --json`,
      { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }
    )
    const parsed = JSON.parse(out.trim())
    return parsed[0]?.results ?? []
  } catch (err) {
    throw new Error(`D1 query failed: ${err.stderr || err.message}`)
  }
}

/** UPDATE/INSERT — no return value. Uses --file to avoid shell-escaping issues. */
function exec(sql) {
  const tmp = join(tmpdir(), `sb-geocode-${randomUUID()}.sql`)
  writeFileSync(tmp, sql)
  try {
    execSync(
      `wrangler d1 execute ${DB} ${DB_FLAG} --file ${JSON.stringify(tmp)}`,
      { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }
    )
  } finally {
    try { unlinkSync(tmp) } catch {}
  }
}

// ─── Nominatim geocoding ─────────────────────────────────────────────────────

/**
 * Strip suite/unit suffixes so Nominatim can find the base address.
 * Patterns: "Ste B-5", "#7", "Suite E-206", "UNIT 110", "Apt 3"
 */
function stripSuite(addr) {
  return addr
    .replace(/,?\s*(Ste|Suite|Unit|Apt|#)\s*[\w-]+/gi, '')
    .replace(/,?\s+$/, '')
    .trim()
}

async function nominatimSearch(q) {
  const url = new URL(NOMINATIM)
  url.searchParams.set('q', q)
  url.searchParams.set('format', 'json')
  url.searchParams.set('limit', '1')
  url.searchParams.set('countrycodes', 'us')
  url.searchParams.set('addressdetails', '0')

  const res = await fetch(url.toString(), {
    headers: { 'User-Agent': UA, 'Accept': 'application/json' },
  })
  if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`)
  const data = await res.json()
  if (!data.length) return null
  return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) }
}

async function geocode(venue) {
  // Build query: "address, city, AZ" — strip state/zip already embedded
  const rawAddr = venue.address.replace(/,?\s*(AZ|Arizona)\s*\d{0,5}/gi, '').trim()
  const city = venue.city?.trim() ?? 'Phoenix'

  // First attempt: full address
  const result = await nominatimSearch(`${rawAddr}, ${city}, AZ, USA`)
  if (result) return result

  // Second attempt: strip suite/unit number (Nominatim often ignores suites)
  const stripped = stripSuite(rawAddr)
  if (stripped !== rawAddr) {
    await sleep(DELAY_MS)  // respect rate limit between retries
    return nominatimSearch(`${stripped}, ${city}, AZ, USA`)
  }
  return null
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms))
}

// ─── Main ────────────────────────────────────────────────────────────────────

async function main() {
  if (DRY_RUN) {
    console.log('DRY RUN — pass --write to persist to D1\n')
  }

  // Fetch venues
  const whereClause = [
    "address IS NOT NULL",
    "address != 'None'",
    "name != 'Test Venue'",
    "id NOT LIKE '%RTest%'",
    FORCE ? null : "(lat IS NULL OR lng IS NULL)",
    ONLY_ID ? `id = '${ONLY_ID.replace(/'/g, "''")}'` : null,
  ].filter(Boolean).join(' AND ')

  const rows = query(
    `SELECT id, name, address, city FROM venues WHERE ${whereClause} ORDER BY city, name`
  )
  console.log(`Venues to geocode: ${rows.length}`)
  if (!rows.length) {
    console.log('Nothing to do.')
    return
  }

  const results = []
  let found = 0, notFound = 0, errors = 0

  for (let i = 0; i < rows.length; i++) {
    const v = rows[i]
    process.stdout.write(`[${i + 1}/${rows.length}] ${v.name} (${v.id}) ... `)

    try {
      const coords = await geocode(v)
      if (coords) {
        found++
        results.push({ ...v, ...coords, status: 'found' })
        console.log(`${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}`)

        if (!DRY_RUN) {
          exec(
            `UPDATE venues SET lat = ${coords.lat}, lng = ${coords.lng} WHERE id = '${v.id.replace(/'/g, "''")}'`
          )
        }
      } else {
        notFound++
        results.push({ ...v, lat: null, lng: null, status: 'not_found' })
        console.log('NOT FOUND')
      }
    } catch (err) {
      errors++
      results.push({ ...v, lat: null, lng: null, status: 'error', error: err.message })
      console.log(`ERROR: ${err.message}`)
    }

    // Respect Nominatim rate limit — 1 req/s
    if (i < rows.length - 1) await sleep(DELAY_MS)
  }

  console.log(`\nDone. Found: ${found}  Not found: ${notFound}  Errors: ${errors}`)
  if (DRY_RUN && found > 0) {
    console.log('\nRe-run with --write to persist coordinates.')
  }

  // Print not-found/error list for manual review
  const failed = results.filter(r => r.status !== 'found')
  if (failed.length) {
    console.log('\nNeeds manual review:')
    for (const r of failed) {
      console.log(`  ${r.status.toUpperCase()} ${r.id} — ${r.name} | ${r.address}, ${r.city}`)
    }
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
