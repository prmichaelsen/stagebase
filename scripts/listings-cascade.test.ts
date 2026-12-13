/**
 * Integration tests for listings.mjs field-cascade and drift-check commands.
 * Runs against the local D1 database using --local mode.
 *
 * Tests verfy:
 *   - `series update --id <id> --category <cat>` updates the series and all
 *     future events, leaving past events unchanged.
 *   - `drift-check` finds series whose future events disagree on a copied field.
 *   - `drift-check --fix` brings events into line with their series.
 */

import { execSync } from 'node:child_process'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, it, expect } from 'vitest'

const ROOT = join(import.meta.dirname, '..')
const NODE = process.execPath
const WRANGLER = join(ROOT, 'node_modules/.bin/wrangler')

// ── D1 helpers ─────────────────────────────────────────────────────────────

function d1Query(sql: string): Record<string, unknown>[] {
  const raw = execSync(
    `${WRANGLER} d1 execute stagebase-db --local --command ${JSON.stringify(sql)} --json`,
    { encoding: 'utf8', cwd: ROOT, stdio: ['pipe', 'pipe', 'pipe'] },
  )
  const parsed = JSON.parse(raw.trim())
  return (parsed[0]?.results ?? []) as Record<string, unknown>[]
}

function d1Exec(sql: string): void {
  execSync(
    `${WRANGLER} d1 execute stagebase-db --local --command ${JSON.stringify(sql)}`,
    { encoding: 'utf8', cwd: ROOT, stdio: ['pipe', 'pipe', 'pipe'] },
  )
}

function runListings(args: string): string {
  return execSync(
    `${NODE} ${join(ROOT, 'scripts/listings.mjs')} --local ${args}`,
    { encoding: 'utf8', cwd: ROOT, stdio: ['pipe', 'pipe', 'pipe'] },
  )
}

// ── Test fixtures ──────────────────────────────────────────────────────────

// Use IDs unlikely to collide with real data
const TEST_VENUE = 'v_test_cascade_x9q'
const TEST_SERIES = 's_test_cascade_x9q'
const EVT_PAST = 'ev_tc_past_x9q'
const EVT_FUT1 = 'ev_tc_fut1_x9q'
const EVT_FUT2 = 'ev_tc_fut2_x9q'

function seedFixtures() {
  d1Exec(
    `INSERT OR REPLACE INTO venues (id, name, city, source_url) ` +
    `VALUES ('${TEST_VENUE}', 'Test Cascade Venue', 'Phoenix', 'https://example.com')`,
  )
  d1Exec(
    `INSERT OR REPLACE INTO series ` +
    `(id, venue_id, name, category, tags, rrule, start_time, source_url) ` +
    `VALUES ('${TEST_SERIES}', '${TEST_VENUE}', 'Test Music Mic', 'music_mic', '[]', ` +
    `'FREQ=WEEKLY;BYDAY=WE', '19:00', 'https://example.com/mic')`,
  )
  // Past event — must NOT be updated by field cascade
  d1Exec(
    `INSERT OR REPLACE INTO events ` +
    `(id, series_id, venue_id, name, category, tags, date, start_time, status, source_url) ` +
    `VALUES ('${EVT_PAST}', '${TEST_SERIES}', '${TEST_VENUE}', 'Test Music Mic', ` +
    `'music_mic', '[]', '2020-01-01', '19:00', 'unverified', 'https://example.com/mic')`,
  )
  // Future events — must be updated by field cascade
  d1Exec(
    `INSERT OR REPLACE INTO events ` +
    `(id, series_id, venue_id, name, category, tags, date, start_time, status, source_url) ` +
    `VALUES ('${EVT_FUT1}', '${TEST_SERIES}', '${TEST_VENUE}', 'Test Music Mic', ` +
    `'music_mic', '[]', '2099-01-07', '19:00', 'unverified', 'https://example.com/mic')`,
  )
  d1Exec(
    `INSERT OR REPLACE INTO events ` +
    `(id, series_id, venue_id, name, category, tags, date, start_time, status, source_url) ` +
    `VALUES ('${EVT_FUT2}', '${TEST_SERIES}', '${TEST_VENUE}', 'Test Music Mic', ` +
    `'music_mic', '[]', '2099-01-14', '19:00', 'unverified', 'https://example.com/mic')`,
  )
}

function cleanFixtures() {
  d1Exec(`DELETE FROM events WHERE id IN ('${EVT_PAST}', '${EVT_FUT1}', '${EVT_FUT2}')`)
  d1Exec(`DELETE FROM series  WHERE id = '${TEST_SERIES}'`)
  d1Exec(`DELETE FROM venues  WHERE id = '${TEST_VENUE}'`)
}

// ── Tests ──────────────────────────────────────────────────────────────────

describe('listings.mjs: series update field cascade', () => {
  beforeAll(seedFixtures)
  afterAll(cleanFixtures)

  it('category change via series update updates all future events', () => {
    const out = runListings(`series update --id ${TEST_SERIES} --category comedy_mic`)
    const result = JSON.parse(out)

    expect(result.updated).toBe(true)
    expect(result.series_id).toBe(TEST_SERIES)
    expect(result.fields.category).toBe('comedy_mic')
    expect(result.events_updated).toBe(2)

    // Future events changed
    const futRows = d1Query(
      `SELECT id, category FROM events WHERE id IN ('${EVT_FUT1}', '${EVT_FUT2}')`,
    )
    for (const row of futRows) {
      expect(row.category).toBe('comedy_mic')
    }
  })

  it('category change leaves past events unchanged', () => {
    const pastRows = d1Query(`SELECT id, category FROM events WHERE id = '${EVT_PAST}'`)
    // Past event was seeded with music_mic and must not have been updated
    expect(pastRows[0]?.category).toBe('music_mic')
  })
})

describe('listings.mjs: drift-check', () => {
  beforeAll(() => {
    seedFixtures()
    // Plant a mismatch: set series to comedy_mic but events still have music_mic
    d1Exec(`UPDATE series SET category = 'comedy_mic' WHERE id = '${TEST_SERIES}'`)
  })
  afterAll(cleanFixtures)

  it('drift-check finds planted category mismatch', () => {
    const out = runListings('drift-check')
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

  it('drift-check --fix clears the mismatch', () => {
    runListings('drift-check --fix')

    // After fix: drift-check should report no drift for this series
    const out = runListings('drift-check')
    const result = JSON.parse(out)
    const stillDrifting = result.drift
      ? result.events.filter((e: { series_id: string }) => e.series_id === TEST_SERIES)
      : []
    expect(stillDrifting.length).toBe(0)

    // Events should now have comedy_mic
    const rows = d1Query(
      `SELECT id, category FROM events ` +
      `WHERE series_id = '${TEST_SERIES}' AND date >= date('now')`,
    )
    for (const row of rows) {
      expect(row.category).toBe('comedy_mic')
    }
  })
})
