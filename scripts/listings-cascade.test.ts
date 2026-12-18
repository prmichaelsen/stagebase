/**
 * Integration tests for listings.mjs field-cascade and drift-check commands.
 * Runs against the local D1 database using --local mode.
 *
 * Tests verify:
 *   - `series update --id <id> --category <cat>` updates the series and all
 *     future events, leaving past events unchanged.
 *   - `drift-check` finds series whose future events disagree on a copied field.
 *   - `drift-check --fix` brings events into line with their series.
 */

import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { afterAll, beforeAll, describe, it, expect } from 'vitest'

const ROOT = join(import.meta.dirname, '..')
const NODE = process.execPath
const WRANGLER = join(ROOT, 'node_modules/.bin/wrangler')
const DB = 'stagebase-db'

// Every child process is async. A synchronous wrangler call blocks the
// vitest worker for seconds and it misses its "onTaskUpdate" RPC to the
// main process (lesson.vitest-execsync-ontaskupdate-timeout~a5e8a501).
const run = promisify(execFile)
const ENV = {
  ...process.env,
  CI: 'true',
  PATH: `${join(ROOT, 'node_modules/.bin')}:${process.env.PATH ?? ''}`,
}

async function wrangler(args: string[]): Promise<string> {
  const { stdout } = await run(WRANGLER, args, { cwd: ROOT, env: ENV, maxBuffer: 16 << 20 })
  return stdout
}

// ── D1 helpers ─────────────────────────────────────────────────────────────

async function d1Query(sql: string): Promise<Record<string, unknown>[]> {
  const raw = await wrangler(['d1', 'execute', DB, '--local', '--command', sql, '--json'])
  const parsed = JSON.parse(raw.trim())
  return (parsed[0]?.results ?? []) as Record<string, unknown>[]
}

async function d1Exec(sql: string): Promise<void> {
  await wrangler(['d1', 'execute', DB, '--local', '--command', sql])
}

async function runListings(args: string): Promise<string> {
  const { stdout } = await run(
    NODE,
    [join(ROOT, 'scripts/listings.mjs'), '--local', ...args.split(' ')],
    { cwd: ROOT, env: ENV, maxBuffer: 16 << 20 },
  )
  return stdout
}

/**
 * Bring local D1 up to date with migrations/. A fresh worktree has an
 * empty local database. Some migrations are data fixes aimed at
 * production rows (0018 inserts events for prod venues) and fail on an
 * empty database with a foreign-key error, which stops `migrations apply`
 * and leaves later tables missing. Such a migration is recorded as
 * applied locally, with a warning, and the apply is retried.
 */
async function ensureLocalSchema(): Promise<void> {
  const skipped: string[] = []
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      await wrangler(['d1', 'migrations', 'apply', DB, '--local'])
      if (skipped.length) {
        console.warn(`local D1: skipped migrations that failed on an empty DB: ${skipped.join(', ')}`)
      }
      return
    } catch (e) {
      const err = e as { stdout?: string; stderr?: string }
      const out = `${err.stdout ?? ''}${err.stderr ?? ''}`.replace(/\x1b\[[0-9;]*m/g, '')
      const m = out.match(/Migrations to be applied:[\s\S]*?│\s*(\S+\.sql)/)
      if (!m || skipped.includes(m[1])) throw e
      skipped.push(m[1])
      await d1Exec(`INSERT INTO d1_migrations (name) VALUES ('${m[1]}')`)
    }
  }
  throw new Error('local D1: migrations did not converge after 20 attempts')
}

beforeAll(ensureLocalSchema, 300_000)

// ── Test fixtures ──────────────────────────────────────────────────────────

// Use IDs unlikely to collide with real data
const TEST_VENUE = 'v_test_cascade_x9q'
const TEST_SERIES = 's_test_cascade_x9q'
const EVT_PAST = 'ev_tc_past_x9q'
const EVT_FUT1 = 'ev_tc_fut1_x9q'
const EVT_FUT2 = 'ev_tc_fut2_x9q'

async function seedFixtures() {
  await d1Exec(
    `INSERT OR REPLACE INTO venues (id, name, city, source_url) ` +
    `VALUES ('${TEST_VENUE}', 'Test Cascade Venue', 'Phoenix', 'https://example.com')`,
  )
  await d1Exec(
    `INSERT OR REPLACE INTO series ` +
    `(id, venue_id, name, category, tags, rrule, start_time, source_url) ` +
    `VALUES ('${TEST_SERIES}', '${TEST_VENUE}', 'Test Music Mic', 'music_mic', '[]', ` +
    `'FREQ=WEEKLY;BYDAY=WE', '19:00', 'https://example.com/mic')`,
  )
  // Past event — must NOT be updated by field cascade
  await d1Exec(
    `INSERT OR REPLACE INTO events ` +
    `(id, series_id, venue_id, name, category, tags, date, start_time, status, source_url) ` +
    `VALUES ('${EVT_PAST}', '${TEST_SERIES}', '${TEST_VENUE}', 'Test Music Mic', ` +
    `'music_mic', '[]', '2020-01-01', '19:00', 'unverified', 'https://example.com/mic')`,
  )
  // Future events — must be updated by field cascade
  await d1Exec(
    `INSERT OR REPLACE INTO events ` +
    `(id, series_id, venue_id, name, category, tags, date, start_time, status, source_url) ` +
    `VALUES ('${EVT_FUT1}', '${TEST_SERIES}', '${TEST_VENUE}', 'Test Music Mic', ` +
    `'music_mic', '[]', '2099-01-07', '19:00', 'unverified', 'https://example.com/mic')`,
  )
  await d1Exec(
    `INSERT OR REPLACE INTO events ` +
    `(id, series_id, venue_id, name, category, tags, date, start_time, status, source_url) ` +
    `VALUES ('${EVT_FUT2}', '${TEST_SERIES}', '${TEST_VENUE}', 'Test Music Mic', ` +
    `'music_mic', '[]', '2099-01-14', '19:00', 'unverified', 'https://example.com/mic')`,
  )
}

async function cleanFixtures() {
  await d1Exec(`DELETE FROM events WHERE id IN ('${EVT_PAST}', '${EVT_FUT1}', '${EVT_FUT2}')`)
  await d1Exec(`DELETE FROM series  WHERE id = '${TEST_SERIES}'`)
  await d1Exec(`DELETE FROM venues  WHERE id = '${TEST_VENUE}'`)
}

// ── Tests ──────────────────────────────────────────────────────────────────

describe('listings.mjs: series update field cascade', () => {
  beforeAll(seedFixtures)
  afterAll(cleanFixtures)

  it('category change via series update updates all future events', async () => {
    const out = await runListings(`series update --id ${TEST_SERIES} --category comedy_mic`)
    const result = JSON.parse(out)

    expect(result.updated).toBe(true)
    expect(result.series_id).toBe(TEST_SERIES)
    expect(result.fields.category).toBe('comedy_mic')
    expect(result.events_updated).toBe(2)

    // Future events changed
    const futRows = await d1Query(
      `SELECT id, category FROM events WHERE id IN ('${EVT_FUT1}', '${EVT_FUT2}')`,
    )
    for (const row of futRows) {
      expect(row.category).toBe('comedy_mic')
    }
  })

  it('category change leaves past events unchanged', async () => {
    const pastRows = await d1Query(`SELECT id, category FROM events WHERE id = '${EVT_PAST}'`)
    // Past event was seeded with music_mic and must not have been updated
    expect(pastRows[0]?.category).toBe('music_mic')
  })
})

describe('listings.mjs: drift-check', () => {
  beforeAll(async () => {
    await seedFixtures()
    // Plant a mismatch: set series to comedy_mic but events still have music_mic
    await d1Exec(`UPDATE series SET category = 'comedy_mic' WHERE id = '${TEST_SERIES}'`)
  })
  afterAll(cleanFixtures)

  it('drift-check finds planted category mismatch', async () => {
    const out = await runListings('drift-check')
    const result = JSON.parse(out)

    expect(result.drift).toBe(true)
    expect(result.count).toBeGreaterThan(0)
    const drifting = result.events.filter(
      (e: { series_id: string }) => e.series_id === TEST_SERIES,
    )
    expect(drifting.length).toBe(2) // two future events seeded
    const categoryDrift = drifting[0].drift.find(
      (d: { field: string }) => d.field === 'category',
    )
    expect(categoryDrift).toBeTruthy()
    expect(categoryDrift.event).toBe('music_mic')
    expect(categoryDrift.series).toBe('comedy_mic')
  })

  it('drift-check --fix clears the mismatch', async () => {
    await runListings('drift-check --fix')

    // After fix: drift-check should report no drift for this series
    const out = await runListings('drift-check')
    const result = JSON.parse(out)
    const stillDrifting = result.drift
      ? result.events.filter((e: { series_id: string }) => e.series_id === TEST_SERIES)
      : []
    expect(stillDrifting.length).toBe(0)

    // Events should now have comedy_mic
    const rows = await d1Query(
      `SELECT id, category FROM events ` +
      `WHERE series_id = '${TEST_SERIES}' AND date >= date('now')`,
    )
    for (const row of rows) {
      expect(row.category).toBe('comedy_mic')
    }
  })
})
